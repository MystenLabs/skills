---
name: sui-build
description: >
  Use this skill when the user needs to build Move code, or when when the user 
  asks about sui move build.
---

# Building Packages

> **MCP tool:** When available in your environment, also query the Sui documentation MCP server (`https://sui.mcp.kapa.ai`) for up-to-date answers. Use it for verification and for details not covered by these reference files.

> **Source constraint:** All information sourced exclusively from [docs.sui.io](https://docs.sui.io) and [move-book.com](https://move-book.com).

## Building

```bash
sui move build
```

This compiles all modules, validates types, enforces resource safety, and produces bytecode. Fix any errors before proceeding.

For the canonical hello-world repository, run build commands from `sui-stack-hello-world/move/hello-world`.

### `--build-env` flag

Use `--build-env` (`-e`) to build for a specific environment, either a built-in one (`testnet`, `mainnet`) or one declared in `[environments]`:

```bash
sui move build --build-env testnet
sui move build --build-env mainnet
```

This resolves dependencies and package addresses for the specified environment. Without `--build-env`, the build uses the environment whose chain ID matches the active CLI environment. If none matches (for example, the CLI points at localnet or devnet and `Move.toml` does not declare it), the build fails with "Could not determine the correct dependencies to use for `<env>`; pass one of `--build-env testnet` or `--build-env mainnet`". `testnet` and `mainnet` are built in and must not be redeclared in `[environments]`.

The `--build-env` flag also applies to `sui move test`:

```bash
sui move test --build-env testnet
```

## Testing

```bash
sui move test
```

### Key testing modules

- **`sui::test_scenario`** — Multi-transaction, multi-sender test scenarios. Simulates realistic transaction flows with `begin`, `next_tx`, and `end`.
- **`std::unit_test`** — Test helpers: the `assert_eq!` and `assert_ref_eq!` macros and `destroy` for cleanup. There is no `assert_ne!`; use `assert!(a != b)`.

### Code coverage

Track which lines your tests exercise:

```bash
sui move test --coverage
```

View coverage results for a specific module:

```bash
sui move coverage source --module <name>
```

### Move Analyzer

Install the **Move** extension by Mysten Labs (`mysten.move`) from the VS Code Marketplace (`code --install-extension mysten.move`). The extension installs its bundled `move-analyzer` binary into `~/.sui/bin`, so no separate install is needed. It provides code completion, go-to-definition, inline diagnostics, and hover documentation, and activates for `.move` files and `Move.toml` workspaces.

To use a standalone binary instead (for example from `suiup install move-analyzer`, which installs to `~/.local/bin`), set the `move.server.path` setting to its path. Install the `sui` CLI for the extension's build, test and trace commands.

### Debugging

- **Move Trace Debugger:** Step-through debugger for Move execution traces with variable inspection.
- **`sui replay`:** Locally re-execute any past onchain transaction and compare effects. Useful for diagnosing production issues.
- **`std::debug::print`:** Print values during test execution.
