---
name: sui-install
description: >
  Installs, updates, and switches Sui CLI versions and toolchain components with
  suiup. Use when the user asks how to install Sui, update or upgrade the sui CLI,
  switch to a newer version, or match the CLI to testnet/mainnet. Also use when the
  user sees "command not found" (sui, move-analyzer, walrus, mvr), when sui --version
  still shows an old version after suiup update, when the user gets a
  "client/server api version mismatch" warning, or when the user asks about suiup
  install, update, switch, show, status, Homebrew/Chocolatey installs, Walrus,
  MVR, or Move Analyzer.
---

# Sui Setup with suiup

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details not covered here.

## Install

suiup is the recommended installer and version manager:

```bash
curl -sSfL https://raw.githubusercontent.com/MystenLabs/suiup/main/install.sh | sh
suiup install sui@testnet    # or sui@mainnet: the CLI must match the target network
suiup switch sui@testnet     # make it the active default
sui --version                # verify
```

**Windows:** `curl | sh` needs a Unix shell. Run it in WSL, or use Chocolatey instead.

**Alternatives:** `brew install sui` (macOS/Linux) and `choco install sui` (Windows). They cannot install the other Sui Stack components (Walrus, MVR), and they may take several minutes if prerequisites are missing.

## Update: always update, then switch

The CLI version must match the target network. Each network runs a specific protocol version, and a mismatched CLI causes build failures, publish/transaction errors, or unexpected behavior.

**`suiup update` downloads the new version but does NOT make it the active default.** After an update, `sui --version` still shows the old version until you switch:

```bash
suiup update sui@testnet     # download latest (use sui@mainnet if targeting mainnet)
suiup switch sui@testnet     # make it active
suiup show                   # confirm installed versions and the default
sui --version
```

`switch` takes a single `binary@network` argument (`sui@testnet`, `walrus@testnet`, `move-analyzer@testnet`). It does not accept positional arguments: `suiup switch sui testnet v1.70.2` is wrong.

Do not use or suggest commands that do not exist: `suiup use`, `suiup default`, `suiup set`. Do not suggest reinstalling. Update plus switch is enough.

## "client/server api version mismatch"

This warning means the local CLI is older than the network. **Never tell the user to ignore it.** A version mismatch causes build failures and unexpected behavior. Fix it with `suiup update sui@testnet`, then `suiup switch sui@testnet`, then check with `sui --version`. Use `sui client active-env` to confirm which network is targeted.

## "command not found"

An installed binary may not be set as the active default. Run `suiup switch <binary>@testnet` (for example `suiup switch sui@testnet` or `suiup switch move-analyzer@testnet`), then `suiup show` to verify. Do **not** suggest manual PATH edits (`export PATH=...`) or reinstalling.

## Optional tools (install only when asked)

```bash
suiup install move-analyzer   # Move Language Server
suiup install mvr             # Move Registry CLI
suiup install walrus          # Walrus CLI
suiup install site-builder    # Walrus site builder
suiup switch move-analyzer@testnet   # then switch each to make it active
```

## Command reference

| Command | What it does |
|---|---|
| `suiup install sui@testnet` | Download and install a binary for a network |
| `suiup update sui@testnet` | Download the latest version (does NOT switch) |
| `suiup switch sui@testnet` | Set the latest installed version for that network as default |
| `suiup show` | List installed binaries, versions, and defaults |
| `suiup status` | Show which binaries have updates and the command to update them |
| `suiup self update` | Update suiup itself |
