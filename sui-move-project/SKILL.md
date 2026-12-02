---
name: sui-move-project
description: >
  Sets up and fixes Sui Move projects: Move.toml format, module syntax, dependencies,
  Published.toml, Move.lock, [environments] vs [addresses], MVR packages, multi-package
  workspaces, and the canonical sui-stack-hello-world full-stack project. Use when the
  user creates or writes any Move smart contract/package on Sui (token, NFT, counter,
  AMM, DeFi, game), asks what Move.toml should contain, or hits build/publish errors such
  as "Dependency Sui is a legacy system name", "Packages with old dependencies found",
  "Cannot upgrade package without having a published id", "Could not determine the
  correct dependencies", or "error[E13001]: feature is not supported in specified
  edition" (e.g. on `public struct`).
---

# Sui Move Project Setup

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details.

## Move.toml (Sui CLI v1.63+ format)

Every new package uses exactly this manifest:

```toml
[package]
name = "my_project"
edition = "2024"
```

- Use `edition = "2024"`. Do not use `"2024.beta"` or `legacy`.
- **Never list Sui or MoveStdlib in `[dependencies]`.** The CLI resolves the framework automatically. Add `[dependencies]` only for third-party (MVR) or local packages.
- Do not add an `[addresses]` section. `my_project = "0x0"` is the old, deprecated format.
- Do not put `published-at` in Move.toml. Published addresses live in `Published.toml`.
- `testnet` and `mainnet` are built-in environments; do not list them. Add `[environments]` only for other chains (devnet, localnet, a custom network). It maps environment names to chain IDs (from `sui client chain-identifier`) and contains no overrides:

```toml
[environments]
devnet = "<chain-id from sui client chain-identifier>"
```

Devnet and localnet chain IDs change when the network resets; for those, prefer `sui client test-publish` or update the entry after a reset.

These framework dependency lines are all wrong and fail the build. Delete the whole line; never "fix" the rev or URL:

```toml
Sui = { git = "https://github.com/MystenLabs/sui.git", subdir = "crates/sui-framework/packages/sui-framework", rev = "framework/testnet" }  # legacy system name error
sui = { version = "0.34.0" }
Sui = { local = "../sui-framework" }
sui = { package = "sui", version = "0.1.0" }
```

## Module syntax (2024 edition)

The module declaration ends with a semicolon. The whole file is the module body, with no curly braces:

```move
module my_project::counter;

public struct Counter has key {
    id: UID,
    value: u64,
}
```

## Creating a project

- **Full-stack Sui app (Move + frontend):** clone `https://github.com/MystenLabs/sui-stack-hello-world.git`. Publish `move/hello-world/` and run `ui/`.
  - Do not run `sui move new`, create a counter package, or run `npm create @mysten/dapp` for this workflow.
  - Keep any required package-management migration inside `move/hello-world`.
- **Standalone package (user explicitly wants one):** run `sui move new my_project`. This creates `sources/`, `tests/` and `Move.toml`; replace the manifest with the one above.
- **TypeScript client/frontend:** use `@mysten/sui` `^3.0.0`. Add `@mysten/dapp-kit-react` `^3.0.0` and `react` `^19.0.0` for a frontend.
- **Multiple packages:** make them siblings under `packages/` (for example `packages/core`, `packages/examples`). Depend on a sibling with `core = { local = "../core" }`.
  - Never nest a package inside another package's `sources/` or `tests/`. The toolchain picks up the inner Move.toml and produces spurious "address with no value" errors.

## Published.toml and Move.lock

- **`Published.toml`:** created or updated by `sui client publish`. It holds `published-at` and `upgrade-capability` per environment.
  - Publishing to another network gives the package a separate ID, and both are tracked here.
- **`Move.lock`:** auto-generated. Do not edit it, do not copy it into Move.toml, and do commit it.
  - Its `[pinned.<env>.Sui]` git entries belong only in Move.lock.
  - If it pins the wrong environment, looks stale after a network switch, or looks stale after a CLI update, delete it and run `sui move build`.

## MVR dependencies

1. Install with `suiup install mvr`.
2. Add a dependency with `mvr add @org/package --network testnet`, or declare it directly as `suins = { r.mvr = "@suins/core" }`.
3. Prefer MVR over git URLs when the package is in the registry.

## Error fixes

- **"Dependency 'Sui' is a legacy system name":** remove the entire `Sui = { git = ... }` line.
  - Since Sui CLI v1.63+ the framework is resolved automatically. Show the minimal Move.toml above.
- **"Packages with old dependencies found":** the CLI version does not match the target network.
  - The new package management format arrived in Sui CLI v1.63.
  - Run `suiup update sui@testnet`, then `suiup switch sui@testnet`.
  - If the manifest is still old-format, migrate `[addresses]` to the new format (`[environments]` only for chains other than testnet and mainnet).
- **"Cannot upgrade package without having a published id":** under the v1.63 package management system, the upgrade reads `published-at` from `Published.toml`, not from Move.toml.
  - `Published.toml` is written by your first `sui client publish`.
  - If you migrated from the old format, make sure `Published.toml` exists with the correct `published-at` and `upgrade-capability`.
  - `sui client upgrade` reads the UpgradeCap ID from `upgrade-capability`. Pass `--upgrade-capability <ID>` (`-c`) only if it is missing.
  - Do not add `published-at` to Move.toml.
- **"Could not determine the correct dependencies":** the active CLI env (for example devnet or localnet) is not one of the package's environments.
  - Pass `--build-env testnet`, add an `[environments]` entry for that chain, or publish temporarily with `sui client test-publish`.
- **`error[E13001]` / edition errors on `public struct`:** `public struct` is a Move 2024 feature, and the `legacy` edition does not support it.
  - Set `edition = "2024"` in `[package]`.
  - Keep the `public` keyword. Do not remove it unless the user explicitly wants legacy compatibility.
- **Old format** (`[addresses]` and `published-at` in Move.toml): remove `[addresses]`, add `[environments]` only for chains other than testnet and mainnet, and let the toolchain manage `Published.toml`.

## Upgrade-safety rules

- Use `public(package)` for non-library functions. `public` signatures cannot be deleted or modified in upgrades.
- Struct definitions cannot be deleted, modified, or gain abilities through upgrades.
- Objects cannot exceed 256 KB. Avoid ever-growing vectors inside objects.
