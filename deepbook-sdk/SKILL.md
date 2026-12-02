---
name: deepbook-sdk
description: >
  Builds DeepBook V3 trading code in TypeScript with the @mysten/deepbook-v3 SDK:
  client setup, BalanceManager creation and reuse, deposits, limit and market orders,
  order types, swaps, order book and open-order queries, cancelling orders, and DEEP fees.
  Use when the user asks how to set up a DeepBook client, create a BalanceManager,
  place or cancel an order, swap tokens on DeepBook, query open orders, or pay or stake DEEP fees.
  Also use when they ask why a DeepBook order fails or is silently rejected, or when they are
  writing a DeepBook trading bot or script. For architecture and contract addresses, use
  deepbook-overview. For Move integration, use deepbook-move.
---

# DeepBook V3 SDK

Only use facts from docs.sui.io (DeepBook V3 pages), the deepbook-sandbox examples, and the deepbookv3 repo. If an API detail is not covered here or in the reference files, fetch it or query the Sui docs MCP (`https://sui.mcp.kapa.ai`). Do not extrapolate from other SDKs.

## Routing

| Task | Load |
|------|------|
| Client setup, BalanceManager, deposits/withdrawals | `client-setup.md` |
| Limit/market orders, swaps, order book, open orders, cancel | `trading.md` |
| Fees, DEEP funding, staking, referrals | `fees.md` |
| Full bot or full spot workflow | all three |

## Setup

```bash
npm install @mysten/deepbook-v3 @mysten/sui
```

- Import `SuiGrpcClient` from `@mysten/sui/grpc` and `deepbook` from `@mysten/deepbook-v3`. Build the client with `suiClient.$extend(deepbook({...}))`. Do **not** use `new DeepBookClient()`.
- Calls are curried and take a `Transaction`. Trading calls use `client.deepbook.deepBook.method({...})(tx)`. Balance calls use `client.deepbook.balanceManager.method({...})(tx)`.
- Create a BalanceManager **once** with `client.deepbook.balanceManager.createAndShareBalanceManager()(tx)`. Read the new object ID from `result.Transaction?.effects?.changedObjects` and persist it. Pass it in the client config on later runs.
- Never create a new BalanceManager per run or per transaction. Doing so wastes gas and leaves orphaned shared objects. Reuse the saved ID, or look up existing managers through the indexer.

## Orders

```ts
import { OrderType } from '@mysten/deepbook-v3';

client.deepbook.deepBook.placeLimitOrder({
  poolKey: 'DEEP_SUI',
  balanceManagerKey: 'MANAGER_1',
  clientOrderId: '1',          // numeric string (u64); "order-1" fails
  price: 0.05,
  quantity: 10,
  isBid: true,
  orderType: OrderType.POST_ONLY, // enum, not the string "POST_ONLY"
})(tx);
```

Order types:
- `NO_RESTRICTION`: fills what it can and rests the remainder.
- `IMMEDIATE_OR_CANCEL`: fills what it can and cancels the rest.
- `FILL_OR_KILL`: the entire order is rejected unless it fills completely.
- `POST_ONLY`: must rest on the book. If it would cross, the transaction aborts with `EPOSTOrderCrossesOrderbook` and no order is placed.

Price must respect the pool's tick size and quantity must respect its lot size. Orders draw from BalanceManager balances, so deposit first.

## Swaps

- Swaps use wallet `Coin`s and do **not** need a BalanceManager. Orders do.
- Use `client.deepbook.deepBook.swapExactBaseForQuote(...)` or `swapExactQuoteForBase(...)`.
- Supply `deepAmount` (the Move `deep_in`) for fees. Overestimating is safe because unused DEEP is returned. Whitelisted pools (DEEP/SUI, DEEP/USDC) have 0% fees, so `deepAmount` can be 0.
- Always transfer the returned coins, or they are destroyed: `tx.transferObjects([baseCoin, quoteCoin, deepCoin], address)`.

## Querying and cancelling

- `accountOpenOrders` returns an array of order IDs.
- `getAccountOrderDetails` returns `order_id`, `client_order_id`, `quantity`, `filled_quantity`, `status`, and `fee_is_deep`.
- `cancelOrder` cancels a single order by ID. `cancelAllOrders` cancels everything in bulk. Cancelled orders return locked funds to settled balances.

## Rules and common mistakes

1. Use SDK keys (`"DEEP_SUI"`, `"SUI"`) for pools and coins. Never hardcode on-chain IDs.
2. `clientOrderId` must be a numeric string.
3. Reuse one BalanceManager. Never create one per run.
4. Size deposits to the wallet balance. The SDK checks at build time and throws `Insufficient balance` before the transaction is submitted.
5. Do not use `POST_ONLY` for taker orders, because a crossing `POST_ONLY` order aborts with `EPOSTOrderCrossesOrderbook`.
6. On non-whitelisted pools, when paying with DEEP (the default), the BalanceManager must hold DEEP for fees, or trades fail.
7. Self-matching: `selfMatchingOption` defaults to `SelfMatchingOptions.SELF_MATCHING_ALLOWED`, which lets your taker orders fill against your own resting orders. Set `SelfMatchingOptions.CANCEL_TAKER` or `SelfMatchingOptions.CANCEL_MAKER` to prevent this.
8. On localnet/sandbox, the market maker rebalances about every 15 seconds and liquidity briefly disappears. Wrap market orders and swaps in retry helpers.
