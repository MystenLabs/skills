---
name: ptbs
description: >
  Builds, reviews, and debugs Sui Programmable Transaction Blocks (PTBs) with the
  TypeScript SDK `Transaction` class (`@mysten/sui/transactions`) or `sui client ptb`.
  Use when the user asks to transfer or split SUI, airdrop or batch-send to many
  recipients, chain moveCall results in one transaction, build sponsored or gasless
  transactions, pass shared objects, use tx.gas, tx.coin, tx.balance, address-balance
  gas or setGasPayment, calculate a gas budget, or fix PTB errors such as
  UnusedValueWithoutDrop, InsufficientGas, or "No valid gas coins".
---

# Sui PTBs

Every Sui transaction is a PTB. A PTB holds up to **1,024 commands**. The commands run in order and the whole block is atomic: if one fails, none take effect. Commands reference values through `Input(i)`, `GasCoin`, `Result(i)` or `NestedResult(cmd, idx)`. In the TS SDK these are the values a command returns, which you can destructure.

Load reference files only when needed:

| Task | File |
|------|------|
| Data model, borrow/move rules, hot-potato cliques, limits | `fundamentals.md` |
| Per-command signatures (`MoveCall`, `SplitCoins`, `MergeCoins`, `TransferObjects`, `MakeMoveVec`, `Publish`, `Upgrade`) | `commands.md` |
| TS `Transaction` API, sponsored flow, serialization | `building.md` |
| `sui client ptb` | `cli.md` |
| Error diagnosis | `troubleshooting.md` |

If you are unsure about an API, query the Sui docs MCP server (`https://sui.mcp.kapa.ai`) or https://docs.sui.io/concepts/transactions/prog-txn-blocks. Do not reason from Ethereum or Solana.

## Rules

1. **Gas coin.** `tx.gas` may be used by value only in `transferObjects` or `sui::coin::send_funds`; everywhere else it is used by reference. To get an owned `Coin<SUI>`, write `const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(n)])`. Do not fetch a separate coin over RPC for this. If `tx.gas` is passed by value, that command must come after every other use of `tx.gas`.
2. **Wallet-signed flows.** Do not call `setGasBudget`, `setGasPrice` or `setGasPayment`, and do not call `tx.build()`. Pass the `Transaction` instance to the wallet so the wallet can dry-run and select coins. If you must serialize, use `await tx.toJSON()`. Set gas yourself only in backend-signed flows.
3. **Sponsored flow.** Follow these steps in order:
   1. The app calls `tx.build({ client, onlyTransactionKind: true })`. A full build is wrong here.
   2. The sponsor calls `Transaction.fromKind(kindBytes)`. Do not use `Transaction.from`.
   3. The sponsor calls `setSender(user)`, `setGasOwner(sponsor)` and `setGasPayment(sponsorCoins)`, then builds the full bytes.
   4. The user and the sponsor both sign those same bytes. Both signatures cover the full TransactionData, including GasData.
   5. The user (or either party) submits directly to a full node, not back through the sponsor, so the sponsor cannot censor the transaction.
4. **Consume every non-`drop` value.** Capture returns with `const [x] = tx.moveCall(...)`. Then pass them to `tx.transferObjects([x], tx.pure.address(addr))`, another command, or a destructor. A value left unconsumed causes `UnusedValueWithoutDrop { result_idx, secondary_idx }`. `result_idx` is the **command** index (0-based), not an argument index. `secondary_idx` is the index of the return value. The first-line fix is to consume the value; do not suggest adding `drop` to the Move type.
5. **Chain results in one PTB.** Pass one command's result straight into the next command. Never fetch intermediate object IDs between commands. Multi-return calls give a vector: destructure it or index into it.
6. **Typed pure inputs.** Use `tx.pure.u64(n)`, `tx.pure.address(a)` and `tx.pure.string(s)`, or `tx.pure('u64', n)`. Do not pass raw numbers or untyped `tx.pure(v)`. Wrap object IDs in `tx.object(id)`.
7. **Shared objects** can end a PTB in only two ways: re-shared or **deleted**. Deleting a shared object, such as a pool, inside a PTB is allowed. Transferring or freezing one is not allowed; the transaction fails at commit, so never put a shared object in `transferObjects`. To consume or delete it, pass it as mutable (`mutable: true`, or let the SDK infer this from a by-value or `&mut` parameter); a read-only input cannot be consumed. Consuming a shared object by value permanently marks its hot-potato clique as hot. After that, no non-public `entry` function can be called on any value entangled in that clique. Shared objects are not immutable.
8. **Use `public_transfer` / `public_share_object` from a PTB**, not `transfer::transfer`. The former require `store`. For SUI payouts, use `tx.transferObjects`.
9. **Move functions that return `&T` cannot be called from a PTB.**
10. **Batch instead of looping.** Send N transfers as one PTB, staying under 1,024 commands. Example: `const coins = tx.splitCoins(tx.gas, amounts.map(a => tx.pure.u64(a)))`, then `tx.transferObjects([coins[i]], tx.pure.address(recipients[i]))` for each recipient.
11. **Check status.** A transaction can be accepted and still fail at the Move level (abort, out of gas). Check `result.$kind !== 'FailedTransaction'` (or `effects.status`) before reporting success. A digest alone proves nothing.
12. **Offline builds need `setSender`.** Without it the build fails.

## Gas budget and funding

- `setGasBudget(n)` sets the **total MIST** the transaction may spend. Do not multiply it by gas price. `setGasBudget(10_000_000)` is 0.01 SUI. With 20,000,000 MIST (0.02 SUI) of eligible gas coins, the budget is covered, so there is no reason to shrink it. Covering the budget is only a funding check; it does not prove the transaction will execute successfully.
- A transaction that exceeds its budget aborts and is still charged. In backend flows, prefer the SDK's dry-run auto-budget.

## Address-balance gas and `tx.balance`

- `tx.setGasPayment([])` (empty payment) pays gas from the gas owner's **addressBalance**. No `Coin<SUI>` has to be created. The addressBalance must cover the full budget **plus** any withdrawals the program makes from that same balance. For example, a 0.05 SUI budget and a 0.2 SUI withdrawal need 0.25 SUI, and 1 SUI is enough.
- coinBalance and total balance are **not** addressBalance. A wallet with 1 SUI only in coin objects and zero addressBalance cannot use `setGasPayment([])`, because the empty-payment form does not convert or draw from coins.
- An offline build of an address-paid transaction must supply chain, validity/expiration and nonce metadata. An online build with a client resolves these automatically.
- `tx.balance({ balance: 1_000_000n, type: '0x2::sui::SUI' })` produces a `Balance` to pass into a Move call; `type` defaults to SUI and can be omitted. Do not use `coinType`/`owner` arguments. It is neither a balance query (use `client.getBalance`) nor a gas selector (use `tx.setGasPayment([])`). Building a transaction offline does not prove that real funds are sufficient.
- For a plain SUI transfer, the supported forms are: split the gas coin and call `transferObjects` (the default), `tx.coin` plus `transferObjects`, or `tx.balance` plus `balance::send_funds` with `tx.pure.address(recipient)`.
