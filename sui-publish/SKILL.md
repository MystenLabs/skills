---
name: sui-publish
description: >
  Publishes, upgrades, and deploys Sui Move packages with the sui CLI and runs a
  local Sui network. Use when the user asks to publish or deploy a Move package,
  find the package ID or objects created by init, upgrade a package (sui client
  upgrade, UpgradeCap, upgrade policies, make_immutable), publish to another
  network (Testnet, Devnet, Mainnet, Published.toml, faucet, "already published"
  error), serialize a transaction for multisig or external signing
  (--serialize-output), start localnet (sui start), debug a failing dry run
  (--dry-run, devInspectTransactionBlock), estimate gas, prepare a Mainnet launch,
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

**Testing without a real publish:** `sui client test-publish` (optionally with `--build-env testnet`) publishes to an ephemeral environment. It runs `init` and gives the same output, but nothing persists.

**Hello-world starter:** in `sui-stack-hello-world/move/hello-world`, run `sui move build && sui client publish`. Put the resulting package ID in `ui/src/constants.ts` as `TESTNET_HELLO_WORLD_PACKAGE_ID`. Do not publish a separate counter package, and do not create a second project directory.

## Publishing to another network

Each network gives the package a separate, independent package ID. To publish a fresh copy:

```bash
sui client switch --env devnet
sui client publish
```

`Published.toml` tracks published addresses per environment. **Do not delete or edit it to force a fresh publish.** If you see "Your package is already published", that environment already has an entry. Either switch environments, or use `sui client upgrade` to upgrade on the same network.

Fund the address on the target network first:
- **Devnet:** `sui client faucet`, `faucet.sui.io`, or Discord `#devnet-faucet` (`!faucet <ADDRESS>`).
- **Testnet:** `faucet.sui.io`, Discord `#testnet-faucet`, or the SDK's `requestSuiFromFaucetV2()`. `sui client faucet` does **not** work on Testnet.
- **Localnet:** `sui client faucet`, or `127.0.0.1:5003/gas` / `127.0.0.1:9123/gas`.
- **Mainnet:** there is no faucet. SUI has real value.

## Upgrading

Published packages are immutable. You upgrade by publishing a new version linked to the original. The `UpgradeCap` controls upgrade authority.

```bash
sui client upgrade --upgrade-capability <CAP_ID>
```

To find the cap ID, look in `Published.toml` under `upgrade-capability`, or run `sui client objects --type 0x2::package::UpgradeCap`.

**Upgrade policies.** You can only narrow a policy, never widen it.
- **Compatible** (default): you can add functions and modules and change function bodies. You cannot remove or rename public functions or modules, change public signatures, or change struct fields, abilities or type parameters.
- **Additive:** you can only add new modules. Existing modules are frozen.
- **Dependency-only:** you can only change dependency versions.

You can restrict the UpgradeCap **in the same PTB as the publish command**, for example by calling `sui::package::only_additive_upgrades` or `only_dep_upgrades` right after publishing, atomically. You can also transfer the cap to a multisig address. To make the package permanently immutable, call `sui::package::make_immutable`, which destroys the UpgradeCap. This is irreversible.

`sui client upgrade` rejects incompatible changes at build time.

**Type anchoring:** struct types stay rooted in the **original** package ID forever.
- Query objects by type with the original ID.
- Call functions (`moveCall`) with the latest upgraded ID.
- Frontends should keep both IDs, `ORIGINAL_PACKAGE_ID` and `PACKAGE_ID`.

## Serializing for external / multisig signing

```bash
sui client publish --serialize-output
```

This outputs base64 transaction bytes instead of executing the transaction. Send the bytes to the other signers, who sign offline. Then combine the signatures and execute. This is the standard approach for multisig workflows, including multisig publishes and upgrades.

## Localnet

```bash
sui start --with-faucet --force-regenesis
sui client switch --env localnet
```

- `--force-regenesis` resets all on-chain state on every restart.
- `--with-faucet` starts a local faucet at `127.0.0.1:5003/gas` or `127.0.0.1:9123/gas`. `sui client faucet` also works.
- Localnet suits offline development and rapid iteration on publish, upgrade and `init` flows.

## Debugging dry runs

A dry run simulates a transaction without submitting it. Use `--dry-run` on the CLI, or `devInspectTransactionBlock` in the TypeScript SDK. Wallets dry-run automatically before asking for a signature.

When a dry run fails, check:
- All object IDs are correct and exist on the target network.
- Object versions are current.
- The sender has sufficient gas.
- Function arguments match the expected types.
- `sui client active-env` matches the network where the package is published.

## Mainnet launch

- [ ] `sui move test` passes. Add `--coverage` and `sui move coverage summary` if a coverage threshold applies.
- [ ] `Move.toml` has `edition = "2024"`, no legacy `[addresses]` or git Sui framework dependency, an `[environments]` entry for `mainnet`, and MVR dependencies that resolve on Mainnet.
- [ ] `sui move build` succeeds with no warnings.
- [ ] Upgrade policy decided, with the restriction call or `make_immutable` included in the publish PTB.
- [ ] Gas estimated with `sui client publish --dry-run`. Total is `computationCost + storageCost - storageRebate`, plus a margin, and the balance covers it.
- [ ] Signer ready: either a single key, or a multisig using `--serialize-output` with the UpgradeCap transferred to the multisig in the publish PTB.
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
- If the attacker holds it, you cannot recover upgrade authority. Publish a new package and migrate users.

**Corrupted shared object:**
- If the package is upgradeable, upgrade with an `AdminCap`-gated repair function.
- If it is immutable, deploy a new package with a migration function.
