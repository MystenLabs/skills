---
name: sui-bridge
description: >
  Answers questions about Sui Bridge, the native validator-operated bridge between
  Sui and Ethereum. Covers supported assets, daily transfer limits and the global
  limiter, governance and validator voting thresholds, finality requirements,
  package ID, bridge object ID, Ethereum contract address, minimum transfer amount
  and decimal precision. Use when the user asks about bridging tokens between Sui
  and Ethereum, what can be bridged, bridge limits, bridge contract addresses or
  IDs, how long a bridge transfer takes, or how the bridge is secured or governed.
---

# Sui Bridge

Facts come only from https://docs.sui.io/onchain-finance/fungible-tokens/sui-bridging. If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details. `overview.md` has more detail: coin types, the WETH address on Ethereum, security architecture and audits.

## Facts

- **What it is:** The native bridge for Sui, built into its core architecture. Users bridge tokens at bridge.sui.io.
- **Governance:** Sui validators operate and govern the bridge. Transfers and governance actions require validator signatures that reach a threshold of voting power.
- **Supported assets:** WBTC, LBTC, ETH, WETH, USDT. No other tokens can be bridged through Sui Bridge.
- **Global limiter:** Caps the total asset value leaving the bridge within 24 hours.
  - Ethereum → Sui: $25 million per day.
  - Sui → Ethereum: $20 million per day.
  - ETH is priced at $3,300 for limit calculations. The committee can change limits and prices by vote.
  - The limit is global per direction: it sums the USD value of every transfer by every user, across all supported tokens. It is not a per-user, per-transfer or per-token cap. A transfer that would exceed it can be claimed once the rolling 24-hour window has room.
- **Finality:**
  - Ethereum → Sui: the bridge waits until the Ethereum deposit is in a finalized Ethereum block before the committee signs and tokens are minted on Sui.
  - Sui → Ethereum: the bridge waits for Sui transaction finality before releasing tokens.
- **IDs and addresses:**
  - Sui Bridge package ID: `0xb`
  - Sui Bridge object ID: `0x9`
  - Ethereum contract address: `0xda3bD1fE1973470312db04551B65f401Bc8a92fD`
  - ETH coin type on Sui: `0xd0e89b2af5e4910726fbcd8b8dd37bb79b29e5f83f7491bca830e94f7f226d29::eth::ETH`
- **Transfer parameters:** There is no minimum transfer requirement. The minimal value is 0.00000001 ETH/WETH because ETH/WETH use 8-decimal precision on the bridge.
- **Audits:** The code is open source. OtterSec and Zellic audited it.

## Answer rules

1. When stating limits, always give both directions.
2. When discussing transfers, always state the finality requirement for each direction.
3. Always say that users should not be credited until the transfer is fully confirmed on the destination chain.

   4. When the global limiter comes up, say in plain terms that it limits the total value of assets that can leave the bridge within 24 hours, then give the per-direction dollar caps ($25M Ethereum → Sui, $20M Sui → Ethereum) and note that ETH is valued at $3,300 for this calculation.
   5. Never describe the limiter as a per-user, per-transfer or per-token cap; it aggregates all users and all supported tokens for a direction.
