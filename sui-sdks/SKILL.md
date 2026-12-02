---
name: sui-sdks
description: >
  Chooses and wires up Sui SDKs: official TypeScript (@mysten/sui) and Rust
  (sui-rust-sdk crates), plus community SDKs for Python (pysui), Go
  (block-vision/sui-go-sdk), Dart, Kotlin, Swift and Vue. Covers TS v1→v2
  migration (@mysten/sui.js, SuiClient → SuiGrpcClient), porting PTB code
  between TypeScript and Rust, bundled llms-index.md docs, and how @mysten/sui
  relates to dApp Kit. Use when the user asks "which SDK should I use", names a
  language ("my team uses Go", "is there a Python SDK"), starts a new Sui
  project, migrates legacy Sui TS code, ports between SDKs, or asks
  whether to use @mysten/sui or @mysten/dapp-kit-react.
---

# Sui SDKs

## Quick start

- **Official SDKs, both maintained by Mysten Labs:**
  - TypeScript: `@mysten/sui`.
  - Rust: the `sui-rust-sdk` crates.
- **No official Python or Go SDK exists.** Everything else is community-maintained. Always say so, and never call a community SDK "the Go SDK" or "the Python SDK" as if it were official.
- **The user's stated language wins.** Recommend that language's community SDK plus Rust-via-FFI. Never suggest switching to TypeScript.
- **TypeScript defaults:**
  - package `@mysten/sui` (never `@mysten/sui.js`, which is frozen at v1);
  - client `SuiGrpcClient`;
  - JSON-RPC is disabled on Sui Foundation Mainnet full nodes and removed from `@mysten/sui` 3.x.
- **Before writing TS code,** read `node_modules/@mysten/sui/docs/llms-index.md`.
- **Never port one SDK's API into another.** If unsure, check the reference files or the Sui docs MCP server (`https://sui.mcp.kapa.ai`).

## Task: "Which SDK for language X?"

| Language | SDK (community unless marked) |
|---|---|
| TypeScript | `@mysten/sui` (official) |
| Rust | `sui-sdk-types`, `sui-crypto`, `sui-rpc`, `sui-graphql`, `sui-transaction-builder` (official) |
| Go | `block-vision/sui-go-sdk` |
| Python | `pysui` by FrankC01: `pip install pysui`; supports PTBs and transaction execution |
| Dart | `mofalabs/sui` |
| Kotlin | `mcxross/ksui` |
| Swift | `opendive/suikit` |
| Vue | `SuiFansCN/suiue` |

Every community recommendation must carry the risk caveat:
- it is community-maintained, not official;
- it may lag protocol updates, and feature coverage varies;
- the user should check the repo's last commit and its supported Sui version.

Offer `sui-rust-sdk` via FFI as the performance-maximizing alternative.

Example answer for "high-throughput indexer, my team uses Go":
> There's no official Go SDK. Mysten Labs maintains only TypeScript and Rust. Use the community SDK `block-vision/sui-go-sdk`, which is the one listed on docs.sui.io. Being community-maintained, it can lag protocol updates, so check its last commit and supported Sui version first. For maximum throughput on hot paths, you can call the official Rust SDK (`sui-rust-sdk`) from Go via FFI.

## Task: New TypeScript backend

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';

const client = new SuiGrpcClient({
  network: 'mainnet',
  baseUrl: 'https://fullnode.mainnet.sui.io:443',
});
```

- Always pass both `network` and `baseUrl`.
- `SuiJsonRpcClient` (from `@mysten/sui/jsonRpc`) throws on construction in 3.x; JSON-RPC is disabled on Sui Foundation Mainnet full nodes since the week of July 27, 2026. Migrate to `SuiGrpcClient`/`SuiGraphQLClient`.
- `SuiGraphQLClient` is for relational queries.
- Never use `SuiClient` or `getFullnodeUrl`; both are v1 and removed.
- Extensions attach via `client.$extend(suins(), deepbook({ address }))`. Do not instantiate `SuinsClient` or `DeepBookClient` directly.

## Task: Version-matched TS docs

1. Open `node_modules/@mysten/sui/docs/llms-index.md`. Every `@mysten/<pkg>/docs/` follows the same convention.
2. Follow the index to the targeted page.
3. These docs match the installed version; web docs may be newer or older.
4. Suggest adding "read `node_modules/@mysten/*/docs/llms-index.md` first" to `AGENTS.md`, `CLAUDE.md` or `.cursorrules`.

There is no separate CLI command or npm package for these docs. Details are in `llm-docs.md`.

## Task: Migrate v1 TS code to v2

Migrate the whole file; a half-migrated file is a bug.

Checklist:
- [ ] Change every import to `@mysten/sui/...` (`/grpc`, `/transactions`). No `@mysten/sui.js` may remain.
- [ ] Replace `SuiClient({ url: getFullnodeUrl(...) })` with `new SuiGrpcClient({ network: 'mainnet', baseUrl: 'https://fullnode.mainnet.sui.io:443' })`.
- [ ] Rename `TransactionBlock`/`txb` to `Transaction`/`tx` everywhere.
- [ ] Change `txb.pure(1_000_000)` to `tx.pure.u64(1_000_000n)`.
- [ ] Change `txb.pure('0x..')` to `tx.pure.address('0x..')`.
- [ ] Change `signAndExecuteTransactionBlock({ transactionBlock })` to `signAndExecuteTransaction({ transaction })`.
- [ ] Change `options: { showEffects: true }` to `include: { effects: true }`.
- [ ] Change `result.effects?.status?.status === 'success'` to `result.$kind !== 'FailedTransaction'`.
- [ ] Change `waitForTransactionBlock` to `waitForTransaction`.
- [ ] Re-scan the output for any leftover v1 identifier.

The full mapping table is in `typescript.md`.

These steps also apply to 3.x; on 3.x also follow the sui-3.0 migration notes (`sdk.mystenlabs.com/sui/migrations/sui-3.0`; `SuiJsonRpcClient` removed).

## Task: Rust PTB build (offline) and porting from TS

- Use `sui_sdk_types` and `sui_transaction_builder`.
- Never use the legacy monorepo `sui-sdk` crate or `SuiClientBuilder`.

Required calls, in order:
```
let mut tx = TransactionBuilder::new();
let amount = tx.pure(&1_000_000_000u64);  // generic BCS pure, typed u64
let gas = tx.gas();                       // method, not field
let coins = tx.split_coins(gas, vec![amount]);
let recipient = tx.pure(&recipient_address);
tx.transfer_objects(coins, recipient);
tx.set_sender(sender);
tx.set_gas_budget(budget);
tx.set_gas_price(price);
tx.add_gas_objects([ObjectInput::owned(gas_id, version, digest)]);
let transaction = tx.try_build()?;        // offline build
```
Exact imports, argument types and return shapes are in `rust.md`. The cross-SDK table is in `mapping.md`.

When porting from TS, state the differences explicitly:

| TypeScript | Rust |
|---|---|
| `splitCoins`, `transferObjects` (camelCase) | `split_coins`, `transfer_objects` (snake_case) |
| `tx.pure.u64(...)` | generic `tx.pure(&value)`, with a typed value such as `1_000_000u64` |
| `tx.gas` (field) | `tx.gas()` (method) |
| `[amount]` | `vec![amount]` |

## Task: React frontend (wallet + transaction)

Use both packages. They are complementary, not alternatives:
- `@mysten/sui` builds the `Transaction` and provides the client.
- `@mysten/dapp-kit-react` provides wallet connection and the React hooks for signing and client access. It wraps submission; it does not replace `@mysten/sui`'s `Transaction`.

Other rules:
- `@mysten/dapp-kit-core` covers Vue, vanilla, Svelte and Web Components.
- Never recommend the bare `@mysten/dapp-kit`; it is the deprecated JSON-RPC-only predecessor.
- Backend and CLI code uses only `@mysten/sui`.
- Do not write hook-level code here. Say: "For React hook details, see the `frontend-apps` skill."

## Pointers

- `typescript.md`: clients, the Core API, PTBs, execution, sponsored transactions, the v1→v2 table, `$extend`.
- `rust.md`: the crates, `TransactionBuilder`, `sui-crypto` signing, the `sui-rpc` client, the intents feature.
- `community.md`: per-SDK repo, maintainer, install, gaps, and the FFI advice.
- `mapping.md`: TS↔Rust operation tables.
- `llm-docs.md`: the bundled-docs convention.
- Other skills: `frontend-apps` (React and wallet), `ptbs` (PTB semantics), `accessing-data` (gRPC vs GraphQL vs indexer).
- Cite when unsure:
  - `sdk.mystenlabs.com` for the TS SDK;
  - `docs.sui.io/references/sui-sdks` for the SDK inventory;
  - `docs.rs` or `mystenlabs.github.io/sui-rust-sdk/<crate_name>/` for the Rust crates.
- Don't pin SDK versions. Install the latest version and read its bundled docs.
