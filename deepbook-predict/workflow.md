# Integration Workflow (TypeScript)

All flows use `@mysten/deepbook-v3/predict`. Every `client.predict.tx.*` builder returns an unsigned `Transaction`; every `client.predict.read.*` runs through simulation and object reads, so no indexer is needed.

## Setup

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { predict, getDeployment } from '@mysten/deepbook-v3/predict';

const network = 'testnet'; // or 'mainnet'
const client = new SuiGrpcClient({
  network,
  baseUrl: 'https://fullnode.testnet.sui.io:443',
}).$extend(predict({ network }));

if (getDeployment(network).deployment !== `deepbook-predict-${network}`) throw new Error('unexpected deployment');
```

## 1. Create and fund the account

Each owner has one shared account wrapper at an address derived from the owner (`client.predict.wrapperIdFor(owner)`).

```ts
const createTx = client.predict.tx.createManager();
const depositTx = client.predict.tx.deposit(owner, 250); // $250 of quoteCoinType
// First run in one PTB: client.predict.tx.deposit(owner, 250, { create: true })
```

`deposit(..., { create: true })` aborts if the account already exists, and `owner` must be the signer.

## 2. Pick a market

```ts
const markets = await client.predict.read.markets();
const tradeable = markets.filter(
  (m) => Number(m.expiryMs) > Date.now() + 30_000 && !m.mintPaused && m.referencePrice != null,
);
```

`read.markets()` lists live, not-yet-settled markets, including expired ones nobody has settled; quoting those aborts. Numeric strikes must sit on `admissionTickSize`; `strike: 'reference'` uses the market's reference price.

## 3. Plan and queue a mint

```ts
const desc = { underlying: 'BTC', expiryMs: tradeable[0].expiryMs, strike: 'reference', side: 'up' } as const;
const plan = await client.predict.read.planMint(owner, desc, { amount: 10, slippageCents: 10 });
const { transaction } = await client.predict.tx.enqueuePlan(owner, desc, plan);
const result = await client.signAndExecuteTransaction({ transaction, signer: keypair, include: { effects: true, events: true } });
if (result.$kind === 'FailedTransaction') throw new Error('enqueue failed');
const { recordId } = client.predict.decode.enqueue(result.Transaction); // persist with the market
const outcome = await client.predict.read.waitForOutcome(desc, recordId);
```

A keeper, or anyone running the open filler, fills the order at Pyth's signed price for its τ (about 800 ms after placement) within the plan's limits, or refunds it with a reason code. Slippage is cents per contract, never a percentage. Each queued order pays a flat order fee; with `amount` it comes out of the amount by default (`orderFee: 'exclusive'` adds it on top), and `plan.totalDebit` is the whole debit. A filled mint is an Open record in the market's `MarketQueue`, not a position in the account. Range positions use `{ underlying, expiryMs, side: 'range', lower, upper }` and pay $1 per contract when settlement lands in `(lower, upper]`.

`tx.mint`, `tx.mintAmount`, `tx.mintCost` and `tx.redeem` are the retired immediate path: their transactions abort `EDelayedExecutionRequired` on both networks, so `decode.mint` has no trader receipt to read.

## 4. Sell early (optional)

```ts
const sellPlan = await client.predict.read.planSell(owner, desc, { recordId, quantity: 50, slippageCents: 10 });
const sell = await client.predict.tx.enqueuePlan(owner, desc, sellPlan);
```

The sell moves the position into its own record; after a partial fill, that record holds the remainder.

## 5. Settlement

After expiry anyone can call `expiry_market::try_settle`, which records the exact Pyth spot at expiry (or the exact Block Scholes minute-boundary spot if Pyth is unavailable at least 30 seconds after expiry). The order-flow package's permissionless `settle_step` then pays every Open record to the account: full quantity if in range, zero otherwise. There is no claim step. Read the result with `read.settlement(desc)` and compute a record's payout with `cost.settledPayout`. A skipped payout (`OpenRecordPayoutSkipped`) is paid later with `tx.payOpen`.

## 6. LP supply and withdraw

```ts
const supplyTx = client.predict.tx.supplyPlp(owner, 1000, { minPlpOut });
const withdrawTx = client.predict.tx.withdrawPlp(owner, shares, { minUsdcOut });
```

Both are queued requests that fill at the next pool flush, at one frozen NAV mark. Cancel with `tx.cancelSupplyPlp` / `tx.cancelWithdrawPlp` using `decode.plpRequest(result.Transaction).index` (not during an in-flight flush). A flush whose mark misses the floor cancels and refunds the request.
