---
name: sui-install
description: >
  Installs, updates, and switches Sui CLI versions and toolchain components with
  suiup. Use when the user asks how to install Sui, update or upgrade the sui CLI,
  switch to a newer version, or match the CLI to testnet/mainnet. Also use when the
  user sees "command not found" (sui, move-analyzer, walrus, mvr), when sui --version
  still shows an old version after suiup update, when the user gets a
  "client/server api version mismatch" warning, or when the user asks about suiup
  install, update, switch, show, status, default, which, doctor, Homebrew/Chocolatey
  installs, Walrus, MVR, or Move Analyzer.
---

# Sui Setup with suiup

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details not covered here.

## Install

suiup is the recommended installer and version manager:

```bash
curl -sSfL https://raw.githubusercontent.com/MystenLabs/suiup/main/install.sh | sh
suiup install sui@testnet    # or sui@mainnet: the CLI must match the target network
sui --version                # verify (suiup 0.1.1+ sets the new version as the default)
```

**Windows:** `curl | sh` needs a Unix shell. Run it in WSL, or use Chocolatey instead.

**Alternatives:** `brew install sui` (macOS/Linux) and `choco install sui` (Windows). They cannot install the other Sui Stack components (Walrus, MVR), and they may take several minutes if prerequisites are missing.

## Update

The CLI version must match the target network. Each network runs a specific protocol version, and a mismatched CLI causes build failures, publish/transaction errors, or unexpected behavior.

`suiup update sui@testnet` (or `sui@mainnet`) downloads the latest release and makes it the default (suiup 0.0.14 and later). Verify with `sui --version`.

If `sui --version` still shows the old version, suiup itself is probably older than 0.0.14, or another `sui` comes earlier on `PATH` (check `which sui` or `suiup doctor`). For an old suiup:

```bash
suiup self update            # update suiup itself
suiup switch sui@testnet     # make the latest installed testnet version the default
suiup show                   # confirm installed versions and the default
sui --version
```

`switch` takes a single `binary@network` argument (`sui@testnet`, `walrus@testnet`, `move-analyzer@testnet`). It does not accept positional arguments: `suiup switch sui testnet v1.70.2` is wrong.

To pin an exact version, use `suiup default set sui@testnet-1.40.0` (`suiup default get` shows the current defaults). `suiup use` and `suiup set` do not exist. Do not suggest reinstalling.

## "client/server api version mismatch"

This warning means the local CLI is older than the network. **Never tell the user to ignore it.** A version mismatch causes build failures and unexpected behavior. Fix it with `suiup update sui@testnet` (or `sui@mainnet`), then check with `sui --version`. Use `sui client active-env` to confirm which network is targeted.

## "command not found"

`suiup install` sets the installed version as the default (suiup 0.1.1 and later; on older suiup run `suiup self update`, then `suiup switch <binary>@testnet`), so the usual cause is that suiup's default binary directory is not on `PATH`. Run `suiup show` to confirm the binary is installed and `suiup which` to see where default binaries live (`~/.local/bin` on macOS/Linux). Add that directory to `PATH` as the installer instructs (`export PATH="$HOME/.local/bin:$PATH"` in `~/.zshrc` or `~/.bashrc`, then restart the shell). It must come before any other directory holding an older copy. `suiup doctor` checks both. Do not suggest reinstalling.

## Optional tools (install only when asked)

```bash
suiup install move-analyzer   # Move Language Server
suiup install mvr             # Move Registry CLI
suiup install walrus          # Walrus CLI
suiup install site-builder    # Walrus site builder
```

## Command reference

| Command | What it does |
|---|---|
| `suiup install sui@testnet` | Download and install a binary for a network |
| `suiup update sui@testnet` | Download the latest version and set it as default |
| `suiup switch sui@testnet` | Set the latest installed version for that network as default |
| `suiup default set sui@testnet-1.40.0` | Pin an exact installed version as default |
| `suiup show` | List installed binaries, versions, and defaults |
| `suiup which` | Show the directory holding the default binaries |
| `suiup doctor` | Check the environment, including `PATH` |
| `suiup status` | Show which binaries have updates and the command to update them |
| `suiup self update` | Update suiup itself |
