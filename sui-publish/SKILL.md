---
name: sui-publish
description: >
  Publishes, upgrades, and deploys Sui Move packages with the sui CLI and runs a
  local Sui network. Use when the user asks to publish or deploy a Move package,
  find the package ID or objects created by init, upgrade a package (sui client
  upgrade, UpgradeCap, upgrade policies, make_immutable), publish to another
  network (Testnet, Devnet, Mainnet, Published.toml, faucet, "already published"
  error), serialize a transaction for multisig or external signing
  (--serialize-unsigned-transaction), start localnet (sui start), debug a failing
  dry run (--dry-run, simulateTransaction), estimate gas, prepare a Mainnet launch,
  or monitor and respond to incidents in production (rollback, compromised UpgradeCap).
---

# Publishing, Deploying & Local Network

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details that are not covered here.

## Publish

Before publishing, check three things:
1. `sui client active-env` shows the right network.
2. `sui client balance` shows enough SUI.
3. `sui move build` succeeds.

Then publish:

```bash
sui client publish
```

Publishing returns:
- A unique **package ID**. Use it for all future interactions.
- An **UpgradeCap** object, sent to the publisher's address. It controls future upgrades.
- The IDs of objects created by `init` functions. These appear in the transaction effects, in the created objects list.

`Published.toml` is created or updated automatically. It records the package address (`published-at`) and the `upgrade-capability` for each environment.

**Finding IDs afterwards:**
- The package ID is listed under **created objects** in the publish output, next to the UpgradeCap and the init-created objects.
- Inspect any created object with `sui client object <OBJECT_ID>`.
- Call a function with `sui client call --package <PACKAGE_ID> --module <MODULE> --function <FN>`.

**Ephemeral publish:** `sui client test-publish --build-env testnet` builds for the given environment but publishes a real copy on the **active** network (usually localnet or devnet), runs `init`, and pays gas. It records addresses in `Pub.<active-env>.toml`, named after the active CLI environment alias (for example `Pub.localnet.toml`), or in `--pubfile-path`, not in `Published.toml`. `--build-env` is required the first time, when the pubfile does not exist yet. Upgrade an ephemeral copy with `sui client test-upgrade`.

**Hello-world starter:** in `sui-stack-hello-world/move/hello-world`, run `sui move build && sui client publish`. Put the resulting package ID in `ui/src/constants.ts` as `TESTNET_HELLO_WORLD_PACKAGE_ID`. Do not publish a separate counter package, and do not create a second project directory.

## Publishing to another network

Each network gives the package a separate, independent package ID. To publish a fresh copy:

```bash
sui client switch --env mainnet
sui client publish
```

Packages define `testnet` and `mainnet` environments implicitly. For devnet, either add a `devnet` entry (chain ID from `sui client chain-identifier`) to `[environments]` in `Move.toml`, or use `sui client test-publish --build-env testnet`. For localnet, use `test-publish`.

`Published.toml` tracks published addresses for every environment, so do not delete it. If you see "Your package is already published", that environment already has an entry: use `sui client upgrade` to upgrade it, or, to publish a fresh copy on the same network, remove only that environment's `[published.<env>]` entry.

Fund the address on the target network first:
- **Devnet and Testnet:** `sui client faucet` (current CLIs solve the public faucet's proof-of-work challenge; older CLIs do not support Testnet), `faucet.sui.io`, or the SDK's `requestSuiFromFaucetV3()`.
- **Localnet:** `sui client faucet`, or POST to `127.0.0.1:9123/v2/gas`.
- **Mainnet:** there is no faucet. SUI has real value.

## Upgrading

Published packages are immutable. You upgrade by publishing a new version linked to the original. The `UpgradeCap` controls upgrade authority.

```bash
sui client upgrade --upgrade-capability <CAP_ID>
```

To find the cap ID, read `upgrade-capability` for the environment in `Published.toml`. Otherwise run `sui client objects` and look for an object of type `0x2::package::UpgradeCap`.

**Upgrade policies.** You can only narrow a policy, never widen it.
- **Compatible** (default): you can add functions and modules and change function bodies. You cannot remove or rename public functions or modules, change public signatures, or change struct fields, abilities or type parameters.
- **Additive:** you can only add new modules. Existing modules are frozen.
- **Dependency-only:** you can only change dependency versions.

You can restrict the UpgradeCap **in the same PTB as the publish**, atomically:

```bash
sui client ptb \
  --move-call sui::tx_context::sender --assign sender \
  --publish "." --assign upgrade_cap \
  --move-call sui::package::only_additive_upgrades upgrade_cap \
  --transfer-objects "[upgrade_cap]" sender
```

Use `only_dep_upgrades` the same way, or in the TypeScript SDK call `tx.publish(...)` and pass the returned cap to `tx.moveCall`. You can also transfer the cap to a multisig address. To make the package permanently immutable, call `sui::package::make_immutable` on the cap, which destroys it. This is irreversible.

`sui client upgrade` rejects incompatible changes at build time.

**Type anchoring:** struct types stay rooted in the **original** package ID forever.
- Query objects by type with the original ID.
- Call functions (`moveCall`) with the latest upgraded ID.
- Frontends should keep both IDs, `ORIGINAL_PACKAGE_ID` and `PACKAGE_ID`.

```ts
// Original publish → 0x1234..., after upgrade → 0x5678...
client.core.listOwnedObjects({ owner: addr, type: '0x1234...::module::MyObject' }); // original ID
tx.moveCall({ target: '0x5678...::module::my_function' }); // latest ID
```

## Serializing for external / multisig signing

`--serialize-unsigned-transaction` outputs base64 transaction bytes instead of executing (`--serialize-signed-transaction` outputs bytes signed by the sender's key in the keystore). A multisig publish or upgrade:

```bash
sui client publish --sender <MULTISIG_ADDRESS> --serialize-unsigned-transaction
sui keytool sign --address <SIGNER> --data <TX_BYTES> # each signer, offline
sui keytool multi-sig-combine-partial-sig --sigs <SIG1> <SIG2> --pks <PK1> <PK2> <PK3> --weights 1 1 1 --threshold 2
sui client execute-signed-tx --tx-bytes <TX_BYTES> --signatures <COMBINED_SIG>
```

## Localnet

```bash
sui start --with-faucet --force-regenesis
sui client switch --env localnet
```

- `--force-regenesis` resets all on-chain state on every restart.
- `--with-faucet` starts a local faucet at `127.0.0.1:9123` (POST `/v2/gas`). `sui client faucet` also works.
- Use `sui client test-publish --build-env testnet` on localnet. Do not add `localnet` to `[environments]`: its chain ID changes on every regenesis.
- Localnet suits offline development and rapid iteration on publish, upgrade and `init` flows.

## Debugging dry runs

A dry run simulates a transaction without submitting it. Use `--dry-run` (or `--dev-inspect`) on the CLI, or `client.core.simulateTransaction(...)` in the TypeScript SDK. Wallets dry-run automatically before asking for a signature.

When a dry run fails, check:
- All object IDs are correct and exist on the target network.
- Object versions are current.
- The sender has sufficient gas.
- Function arguments match the expected types.
- `sui client active-env` matches the network where the package is published.

## Mainnet launch

- [ ] `sui move test` passes. Add `--coverage` and `sui move coverage summary` if a coverage threshold applies.
- [ ] `Move.toml` has `edition = "2024"`, no legacy `[addresses]` or git Sui framework dependency, and MVR dependencies that resolve on Mainnet.
- [ ] `sui move build` succeeds with no warnings.
- [ ] Upgrade policy decided, with the restriction call or `make_immutable` included in the publish PTB.
- [ ] Gas estimated with `sui client publish --dry-run`. Total is `computationCost + storageCost - storageRebate`, plus a margin, and the balance covers it.
- [ ] Signer ready: either a single key, or a multisig using `--serialize-unsigned-transaction` with the UpgradeCap transferred to the multisig in the publish PTB.
- [ ] Frontend can switch package IDs without a redeploy (environment config, not hardcoded).
- [ ] Critical shared objects have capability-gated repair functions.
- [ ] Same code and publish flow verified on Testnet.
- [ ] `sui client active-env` returns `mainnet`.

## Production monitoring & incidents

**Monitor:**
- Failed transactions, gas use and events (`{packageId}::module::EventName`), via gRPC streaming (`client.subscriptionService.subscribeEvents`).
- Object creation and deletion rates.
- Admin and capability actions.
- Shared-object latency.

For history, run `sui-indexer-alt` (see the `accessing-data` skill, `indexers.md`). Emit events for every security-critical action.

**There is no rollback.** Recovery means a forward-fix upgrade:
1. Assess which functions are affected. Old objects remain valid.
2. Fix the code, test it, dry-run on Testnet, then run `sui client upgrade` on Mainnet.
3. Point frontend `PACKAGE_IDS` at the new ID. Type queries keep using `ORIGINAL_PACKAGE_IDS`.
4. Notify users.

**Compromised UpgradeCap:**
- If you still hold it, immediately apply `only_dep_upgrades` or `make_immutable`.
- If the attacker holds it, you cannot recover upgrade authority. Publish a new package and migrate users. This is why multisig custody of the UpgradeCap matters.

**Corrupted shared object:**
- If the package is upgradeable, upgrade with an `AdminCap`-gated repair function.
- If it is immutable, deploy a new package with a migration function.
