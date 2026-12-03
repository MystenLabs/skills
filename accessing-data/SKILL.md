---
name: accessing-data
description: >
  Explains how to read data from Sui and which surface to use (gRPC, GraphQL RPC,
  the Archival Store, a custom sui-indexer-alt pipeline, or Walrus). Use when the
  user asks how to fetch a balance, coins, owned objects, NFTs, transactions or
  events; build a backend, wallet UI or dashboard; react to on-chain activity in
  real time; read a historical or pruned object version; build a leaderboard,
  explorer or analytics pipeline; store an image, video or multi-MB file for an
  NFT; asks what the storage fund is; or needs to migrate code using SuiClient,
  getFullnodeUrl, JSON-RPC, getBalance, getOwnedObjects or getTransactionBlock.
  Also use when the request mentions SuiGrpcClient, SuiGraphQLClient,
  SuiJsonRpcClient, sui-indexer-alt, Archival Store or Walrus.
---

# Accessing Data on Sui

State these facts whenever an answer touches them:
- **JSON-RPC is disabled on Sui Foundation Mainnet full nodes.** The shutoff took effect the week of **July 27, 2026**, and full decommission (code removal) is planned for **mid-October 2026**. Use gRPC or GraphQL RPC. In `@mysten/sui` 3.x, `SuiJsonRpcClient` throws on construction, so never recommend it, not even as a stopgap.
- **gRPC, GraphQL RPC and the Archival Store are generally available (GA).** They are not beta.

Default client choice:
- Backend, indexer, or typed systems language: use **gRPC**.
- Frontend, wallet, dashboard, or dynamic language: use **GraphQL RPC**.
- Prefer gRPC for real-time streams.
- GraphQL offers the richest filtered queries over history; gRPC also serves filtered history through `streamEvents` / `streamTransactions` with a `start` checkpoint.

If `https://sui.mcp.kapa.ai` is available, use it to verify anything this skill does not cover.

## Backend reads (gRPC)

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
const client = new SuiGrpcClient({ network: 'mainnet', baseUrl: '<full node gRPC URL — see grpc.md>' }); // both required

await client.core.listBalances({ owner: address });
await client.core.listCoins({ owner: address, coinType });
await client.core.listOwnedObjects({ owner: address, include: { content: true } }); // NFTs
await client.core.getObject({ objectId, include: { content: true } });
await client.core.getTransaction({ digest, include: { effects: true } });
```

Use `client.core.*` or the same-named top-level methods (`client.getObject`, `client.getBalance`, `client.listCoins`, ...). Never emit `client.getOwnedObjects`, `client.getCoins` or `client.getTransactionBlock`. Those are v1 JSON-RPC names that do not exist in 3.x.

## Multi-panel wallet or dashboard (GraphQL RPC)

Use GraphQL RPC (GA). It reads from the General-Purpose Indexer, the full node and the Archival Store. One request returns balances, recent transactions with effects, and type-filtered NFTs. That is one round trip instead of three or more, and the query asks only for the fields the UI renders. Verify field names against `graphql.md`.

```graphql
query Dashboard($addr: SuiAddress!) {
  address(address: $addr) {
    balances { nodes { coinType { repr } totalBalance } }
    objects(filter: { type: "0xPKG::nft::NFT" }) { nodes { address contents { json } } }
    transactions(last: 10) { nodes { digest effects { status } } }
  }
}
```

No custom indexer is needed here, because the hosted APIs cover this case.

Read-after-write:
- On GraphQL, select fields inside `executeTransaction` or `simulateTransaction`.
- On gRPC, call `await client.waitForTransaction({ digest })` first.
- Reads from a different node right after a write are not guaranteed to see it; read from the node you wrote to.

## Real-time reactions (<1s)

Use the resumable streams on `SuiGrpcClient`: `client.streamEvents`, `client.streamTransactions` or `client.streamCheckpoints`. Each returns an async iterator that follows new checkpoints and reconnects on transient failures. Persist each frame's `resumeToken` with its work and pass `start: { resumeToken }` to resume.

```ts
for await (const frame of client.streamEvents({ filter: { eventType: '0xPKG::mod::Created' } })) {
  handle(frame.event);
}
```

Do not poll `getEvents` or `getTransactionBlocks` in a loop. Polling pays the full query cost on every tick and adds up to one poll interval of latency.

`SuiGraphQLClient` exposes the same stream methods, but live delivery needs a provider that serves GraphQL subscriptions (or pass `delivery: 'poll'`). Default to gRPC.

## Historical object versions

Full nodes **prune** old object versions, so gRPC returns only the current one. The **Archival Store** (GA) keeps pruned history.

- **GraphQL RPC** routes historical lookups to it transparently, but only when the operator has configured archival backing.
- **gRPC does not fall back.** Point the client at a separate **Archival Service endpoint**. It serves the standard `LedgerService` API. There is no separate archival API, so do not invent one.

```graphql
query ($id: SuiAddress!) { object(address: $id, version: 12345678) { version contents { json } } }
```

## Leaderboard, explorer, analytics

A query like "top 100 by SUM(volume) over 30 days" is app-specific aggregation with a time range. That is beyond gRPC point lookups and beyond the General-Purpose Indexer's fixed schema. Build a **custom `sui-indexer-alt` pipeline**:

1. Ingest checkpoints.
2. Decode your events in a handler.
3. Write your own Postgres tables, for example running totals per user per day.
4. Serve the leaderboard with `ORDER BY ... LIMIT 100`.

Setup details:
- **Backfill** from GCS checkpoint buckets, e.g. `gs://mysten-mainnet-checkpoints-use4`.
- **Steady state** reads from full node gRPC.
- Postgres is the default store. Other backends work through the `Store` and `Connection` traits.
- Configuration uses pipeline TOML.

State the cost: the user will operate a database and handle ingestion lag and failure recovery. Check GraphQL RPC first. Never solve this by polling JSON-RPC from app code.

## Images, video, large files

Max Move object size is **250 KB**, so a 2 MB image cannot go on-chain. Store the bytes on **Walrus**:
- Walrus erasure-codes the blob across off-chain storage nodes.
- Only an **availability certificate and metadata** are recorded on Sui.

Write the blob with the `@mysten/walrus` SDK (`client.$extend(walrus())`, then `client.walrus.writeBlob(...)` or `writeFiles(...)`), not raw HTTP calls to a publisher, then mint. The NFT Move object stores the **blob ID**, plus optional MIME type and size. Never store the bytes in the object or pass them as transaction inputs. Mention IPFS, S3 or Pinata only as lesser alternatives.

## Storage fund

The storage fund is a **tokenomics mechanism, not an API or a storage service**. Each transaction's storage fee goes into the fund. Validators earn yield on the fund's stake, which pays for storing objects over time. Fees are rebated when objects are deleted.

It does not hold application data, and it is unrelated to the Archival Store and to Walrus. To store data, use Move objects for small structured state and Walrus for large files.

## Migrate JSON-RPC code

Checklist:
1. Change `@mysten/sui/client` to `@mysten/sui/grpc`, and `SuiClient` to `SuiGrpcClient`.
2. Drop `getFullnodeUrl` and pass `baseUrl` directly. Add `network`.
3. Move every read to `client.core.*`. Keep `owner` as the address argument.
4. Replace `options: { show* }` with `include: { ... }`.
5. Say that JSON-RPC is disabled on Mainnet (since the week of July 27, 2026) and `SuiJsonRpcClient` throws in 3.x.
6. Confirm that no `getOwnedObjects`, `getCoins`, `getTransactionBlock`, `getFullnodeUrl` or `SuiClient` remains.

| v1 | v2 Core API |
|---|---|
| `new SuiClient({ url: getFullnodeUrl('mainnet') })` | `new SuiGrpcClient({ network, baseUrl })` |
| `client.getBalance` | `client.core.listBalances` |
| `client.getCoins` | `client.core.listCoins` |
| `client.getOwnedObjects` | `client.core.listOwnedObjects` |
| `client.getObject` | `client.core.getObject` |
| `client.getTransactionBlock` | `client.core.getTransaction` |
| `options: { showContent: true }` | `include: { content: true }` |
| `options: { showEffects: true }` | `include: { effects: true }` |

Before:

```ts
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
const client = new SuiClient({ url: getFullnodeUrl('mainnet') });
const balance = await client.getBalance({ owner: addr });
const objs = await client.getOwnedObjects({ owner: addr, options: { showContent: true } });
const tx = await client.getTransactionBlock({ digest, options: { showEffects: true } });
```

After:

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
const client = new SuiGrpcClient({ network: 'mainnet', baseUrl: '<full node gRPC URL>' });
const balances = await client.core.listBalances({ owner: addr });
const objs = await client.core.listOwnedObjects({ owner: addr, include: { content: true } });
const tx = await client.core.getTransaction({ digest, include: { effects: true } });
```

gRPC and GraphQL return different shapes, and their pagination differs. Do not assume one maps onto the other.

## References

Load the file for detail rather than guessing:
- `grpc.md`: endpoints, services, streaming.
- `graphql.md`: schema, pagination, execution reads.
- `indexers.md`: pipelines, TOML, concurrency.
- `archival.md`: retention and routing.
- `walrus.md`: blob lifecycle, erasure coding, availability certificates, and the `@mysten/walrus` client.
- `use-cases.md`: use case to API table.
