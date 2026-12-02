---
name: deepbook-overview
description: >
  Explains DeepBook V3 on Sui: its central limit order book (CLOB) design versus AMMs
  like Uniswap, Pool internals (Book, State, Vault, BigVector), the three integration
  models (Move package, TypeScript SDK & PTBs, read-only queries), the DEEP token's
  role in fees, staking and governance, and mainnet package and pool IDs. Use when the
  user asks what DeepBook is, how it compares to an AMM, how a Pool or order matching
  works, how to integrate with DeepBook, what DEEP is for, or needs a DeepBook mainnet
  package ID, pool ID, coin type, or fee tier.
---

# DeepBook V3 Overview

Related skills: `deepbook-sdk` (TypeScript trading), `deepbook-move` (Move integration).
Details: `design.md` (matching, governance arithmetic, order flow), `contract-info.md` (all pools, coin types, historical packages).

## DeepBook vs an AMM — state all five points

- A **central limit order book (CLOB)**, not an AMM. It has no bonding curve and no constant-product pricing.
- **Price-time priority** matching: best price first, then earliest order.
- Supports **limit orders** (rest as maker) and **market orders** (take immediately). Flash loans are also available within a PTB.
- Prices move in **tick size** increments and quantities in **lot size** increments, both set per pool. Misaligned orders are rejected.
- Ships **no end-user interface**. It is infrastructure for apps, bots, and protocols.

## Pool internals

A Pool is one market as a Sui shared object, built from three components:

- **Book**: holds **two `BigVector`s, one for bids and one for asks**. `BigVector` is a **B+ tree**, which keeps order storage, cancellation, and ordered traversal efficient.
- **State**: has three submodules, **Governance**, **History**, and **Account**.
- **Vault**: handles **asset settlement** and maintains **DeepPrice** conversion rates used to compute DEEP fees.

## Integration models

| Model | Use when | Dependency |
|-------|----------|------------|
| **Move package** | Protocols needing on-chain logic guarantees / composability | `deepbook = { mvr = "@deepbook/core" }` |
| **SDK & PTBs** (default) | Apps, bots, wallets in TypeScript | `npm install @mysten/deepbook-v3` |
| **Read-only data** | Price and order book queries only | None |

## DEEP token

- **Default fee token** on non-whitelisted pools. Fees can alternatively be paid in the **input token at a 25% premium**.
- **Staking** DEEP reduces taker fees, by up to half.
- **Governance:** stakers **propose and vote on pool parameters** (taker fee, maker fee, stake requirement) each epoch.
- **Whitelisted pools** DEEP/SUI and DEEP/USDC charge **0% fees**.

## Mainnet addresses

- Latest package (**v9**, `published-at` in `deepbookv3/packages/deepbook/Published.toml`, and the SDK's mainnet `DEEPBOOK_PACKAGE_ID`): `0xbca0cefe720330e7bb4f2283438b68de6a0e656688db4ac90d61e71fe6151fe8`. Move calls target this ID.
- Original package (v1, `original-id`): `0x2c8d603bc51326b8c13cef9dd07031a408a48dddb541963357661df5d3204809`. Types defined in v1 (`Pool`, `BalanceManager`, and the original events) use this ID; types added by later upgrades use the ID of the version that introduced them.
- The package upgrades often. Check `Published.toml` or the SDK constants (`@mysten/deepbook-v3` `utils/constants.ts`) before integrating; pool calls through a disabled version abort with `EPackageVersionDisabled`.
- SUI/USDC pool: `0xe05dafb5133bcffb8d59f4e12465dc0e9faeaa05e3e342a08fe135800e3e4407` (**1 bps taker, 0 bps maker**)

Give full IDs without truncating them. For any other address, load `contract-info.md`. Never guess an ID.

## Pitfalls

- On non-whitelisted pools, fees are paid in DEEP by default (`payWithDeep: true`): fund the BalanceManager with DEEP, or orders fail. Otherwise set `payWithDeep: false` to pay in the input token at a 25% premium.
- Fees are set by governance and can change each epoch. Read them onchain; don't hardcode them.
- Reference pools and coins by SDK pool/coin keys, not hardcoded IDs.
