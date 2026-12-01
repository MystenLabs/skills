---
name: sui-build
description: >
  Builds, tests, and debugs Sui Move packages with the sui CLI: sui move build,
  sui move test, --build-env, code coverage, Move Analyzer for VS Code, and
  debugging tools. Use when the user asks how to build or compile Move code,
  write or run Move tests, use test_scenario or unit_test assertions, measure
  coverage, install or set up Move Analyzer, or debug/replay Sui transactions.
---

# Building and Testing Sui Move Packages

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details. Sources: docs.sui.io and move-book.com.

## Build

```bash
sui move build
```

This compiles the package and checks it. Fix any errors before proceeding. For the hello-world repo, run the command from `sui-stack-hello-world/move/hello-world`.

If `Move.toml` has an `[environments]` section with several networks, pass `--build-env`. This also works with `sui move test`:

```bash
sui move build --build-env testnet
sui move test --build-env testnet
```

Without `--build-env`, the build may fail with "Could not determine the correct dependencies" when multiple environments are defined and none is set as the default.

## Test

Mark test functions with `#[test]`, then run:

```bash
sui move test
```

- **`sui::test_scenario`** handles multi-transaction, multi-sender test scenarios using `begin`, `next_tx`, and `end`.
- **`std::unit_test`** provides assertion macros (`assert_eq!`, `assert_ne!`).

Coverage:

```bash
sui move test --coverage
sui move coverage source --module <name>
```

## Move Analyzer (VS Code)

```bash
suiup install move-analyzer
```

Then install the **Move Analyzer** extension in VS Code. It provides code completion, go-to-definition, inline diagnostics, and hover documentation. It activates automatically for `.move` files, with no extra configuration.

## Debugging

- **Move Trace Debugger** steps through execution traces and lets you inspect variables.
- **`sui replay`** re-executes a past onchain transaction locally and compares its effects.
- **`std::debug::print`** prints values during tests.
