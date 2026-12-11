---
name: deepbook-predict
description: >
  Guides DeepBook Predict integration on Sui: expiry-based prediction markets
  where every position is a strike range, queued mints and early sells,
  market lifecycle and settlement, record ID handling, and the PoolVault/PLP
  liquidity pool. Use when the user asks about DeepBook Predict, Sui prediction
  markets, binary, directional, or range positions, strikes and expiry, quoting,
  settlement or try_settle, market states, PLP shares, the predict vault,
  quoteCoinType, or code importing `@mysten/deepbook-v3/predict`. For spot
  trading use the `deepbook-sdk` skill; for margin, `deepbook-margin`; for
  architecture, `deepbook-overview`.
---

# DeepBook Predict

Expiry-based prediction markets on Sui. Each market covers one underlying and one expiry timestamp. Predict is not a perpetual market.

If an API or parameter is not shown here or in the reference files, check docs.sui.io and the `deepbookv3` repository rather than extrapolating from other prediction protocols.

## Quick start

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { predict, getConfig } from '@mysten/deepbook-v3/predict';

const client = new SuiGrpcClient({ network, baseUrl }).$extend(predict({ network }));

// Deployment IDs and coin types are per-network. Never hardcode a symbol.
const config = getConfig(network);           // 'testnet' | 'mainnet'
const collateral = config.quoteCoinType;

// `active` means live and NOT YET SETTLED — expired-but-unsettled markets are
// still returned here, and quoting against them aborts.
const markets = await client.predict.read.markets();
// Each entry: { id, expiryMs, tickSize, admissionTickSize, mintPaused, referencePrice }. There is no is_settled field.
const tradable = markets.filter(
  (m) => Number(m.expiryMs) > Date.now() + 30_000 && !m.mintPaused && m.referencePrice != null,
);
```

## Task: explain Predict and its position types

- **Every position is a range contract.** It pays a fixed amount if the settlement price lands inside the chosen strike range, and nothing otherwise.
- **A directional ("binary") position is a one-sided range.** Side `up` pays when settlement lands above the strike; side `down` pays when it lands at or below it.
- **Quantity is the maximum payout in USDC**, not a share count, and must be a whole lot of 0.01 USDC (10,000 base units at 6 decimals).
- **Liquidity providers** supply USDC to a shared pool, receive PLP shares, and take the other side of every trade.

Payoff detail and worked examples: `positions-and-oracles.md`.

## Task: mint a position in TypeScript

Both networks run delayed execution: a mint is a queued order that a keeper fills at Pyth's signed price about 800 ms after placement, within the order's limits, or refunds. The immediate `tx.mint` path aborts `EDelayedExecutionRequired`, so `decode.mint` has no receipt to read. `client.predict.read.executionMode()` returns `'delayed'`.

Checklist:

1. `predict({ network })` on a `SuiGrpcClient`; read the collateral type from `getConfig(network).quoteCoinType`.
2. `client.predict.read.markets()` → pick a market with time left (`expiryMs`), not `mintPaused`, with a non-null `referencePrice` (or use a numeric strike on `admissionTickSize`).
3. `client.predict.read.planMint(owner, desc, { amount, slippageCents })` → check `plan.accepting`.
4. `client.predict.tx.enqueuePlan(owner, desc, plan)` → sign and execute with events included.
5. `client.predict.decode.enqueue(result.Transaction).recordId` → persist it with its market.
6. `client.predict.read.waitForOutcome(desc, recordId)` → filled or refunded.

```ts
const desc = { underlying: 'BTC', expiryMs, strike: 'reference', side: 'up' } as const;
const plan = await client.predict.read.planMint(owner, desc, { amount: 10, slippageCents: 10 });
if (!plan.accepting) throw new Error(`refused: ${plan.refusal}`);

const { transaction } = await client.predict.tx.enqueuePlan(owner, desc, plan);
const result = await client.signAndExecuteTransaction({
  transaction,
  signer: keypair,
  include: { effects: true, events: true },
});
if (result.$kind === 'FailedTransaction') throw new Error('enqueue failed');

const { recordId } = client.predict.decode.enqueue(result.Transaction);
await store.save({ desc, recordId }); // record IDs restart in every market
const outcome = await client.predict.read.waitForOutcome(desc, recordId);
```

A filled mint stays in the market's queue as an Open record, not in the account, and the queue pays it automatically at settlement. Selling early is another queued order (`read.planSell` + `tx.enqueuePlan`); after a partial sell, follow the sell's record.

## Task: market states and settlement

- `active` means live and not yet settled. It does **not** mean "not expired".
- An expired market that nobody has settled is still returned by `read.markets()`, and quoting against it aborts.
- Read the lifecycle state from the market — `is_settled`, or `try_settlement_price` — instead of comparing the expiry timestamp to the clock.
- A market becomes settled when someone calls `try_settle` and it succeeds. The gap between expiry and settlement has no fixed duration.
- After settlement, the order-flow package's permissionless `settle_step` refunds orders still waiting and pays every Open record: its full quantity if settlement landed in range, zero otherwise. There is no claim step; a record whose payout was skipped (`OpenRecordPayoutSkipped`) is paid later with `tx.payOpen`.

```ts
const s = await client.predict.read.settlement(desc);
if (!s.settled) {
  // not settled yet, even if past expiry: nothing has been paid out
}
```

State machine detail: `positions-and-oracles.md`.

## Task: vault and PLP liquidity

- The Predict pool, **PoolVault**, is the counterparty to every trade.
- Liquidity providers deposit the pool's collateral coin (USDC) and receive **PLP** shares — a 6-decimal coin matching USDC's decimals.
- PLP is a proportional claim on pool value, so its value tracks pool profit and loss rather than paying a fixed yield.
- Read the exact collateral coin type from `getConfig(network).quoteCoinType`; do not assume a symbol.
- Supply and withdrawal are queued requests (`tx.supplyPlp` / `tx.withdrawPlp`, Move `request_supply` / `request_withdraw`) that a privileged periodic flush fills at one frozen pool NAV mark; each takes an optional floor (`minPlpOut` / `minUsdcOut`). Withdrawals are paid from the pool's idle cash: one that idle can't cover is paid in part and the rest stays queued.

Supply/withdraw calls: `workflow.md`.

## Task: common mistakes

| Mistake | Do instead |
|---|---|
| Assuming the collateral coin symbol | Read `getConfig(network).quoteCoinType` |
| Inferring settlement from the expiry timestamp | Read `is_settled` or `try_settlement_price` |
| Quoting an expired market from `read.markets()` | Filter out unsettled-but-expired markets; quoting them aborts |
| Hardcoding package or object IDs | Treat them as pinned to a deployment; read them for the target network |
| Calling the retired immediate path (`tx.mint`, `tx.mintAmount`, `tx.mintCost`, `tx.redeem`, `decode.mint`) | Both networks passed the delayed-execution cutover: those builders' transactions abort `EDelayedExecutionRequired`, so there is no mint receipt to decode. Plan with `read.planMint`, queue with `tx.enqueuePlan`, read `decode.enqueue(result.Transaction).recordId` |
| Storing only the record ID | Store it with its market (descriptor or market ID); record IDs are per market queue |
| Quantity that is not a whole 0.01 USDC lot | Round to whole lots; quantity is maximum payout |
| Treating positions as perpetual | Every position expires; the queue pays filled positions at settlement with no claim step |

Key point: nothing about a deployment is a constant. The collateral coin is whatever `getConfig(network).quoteCoinType` returns — never assume a symbol such as "USDC" or a coin type string from another chain or package. Package IDs and shared object IDs are pinned to one deployment: read them from the config for the network you are targeting (`testnet` or `mainnet`) instead of hardcoding or reusing values across networks.

## Reference files

- `positions-and-oracles.md` — payoffs, market lifecycle, settlement mechanics, vault/PLP model.
- `workflow.md` — the queued-order flow: account, market choice, planMint/enqueuePlan, early sell, settlement, LP supply and withdraw.
- `contract-info.md` — the two deployments, quote coin types, units, source packages, event types.
