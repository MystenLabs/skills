---
name: deepbook-margin
description: >
  Explains and implements DeepBook Margin leveraged trading on Sui: MarginManager
  lifecycle, risk ratio and its four thresholds, liquidation, kinked interest
  rates, margin pool parameters, oracle (Pyth) requirements, and margin SDK
  calls. Use when the user asks about leverage, borrowing against collateral on
  DeepBook, opening/closing a leveraged long or short, risk ratios, liquidation,
  interest or supply rates, margin pools, risks of margin trading, or how margin
  differs from spot trading. For spot trading/SDK use `deepbook-sdk`; for
  architecture/addresses use `deepbook-overview`; for Move integration use
  `deepbook-move`.
---

# DeepBook Margin

## Quick start

- **Risk ratio = `total_assets / total_debt`.** It gates every operation.
- **Read thresholds on-chain** (`readRiskParams`, a helper in `trading-workflow.md` wrapping SDK getters such as `getMinWithdrawRiskRatio` / `getLiquidationRiskRatio`). Governance sets them; never hardcode them.
- **Reuse the MarginManager** for a pool (`findMarginManagerId`, a `trading-workflow.md` helper over the SDK's `getMarginManagerIdsForOwner`). Never create one per session.
- **Pass upgraded Pyth `PriceInfoObject`s** to every oracle-taking margin operation. Stale prices cause reverts.
- **Place orders via `pool_proxy_upgraded::place_limit_order_v2` / `place_market_order_v2`** (the SDK routes there). The legacy oracle-taking entries in `pool_proxy` and `margin_manager` (for example `deposit`, `withdraw`, `borrow_*`, `liquidate`, `place_*_v2`) abort with `EDeprecatedUseUpgradedPyth`; call the same-named function in `pool_proxy_upgraded` / `margin_manager_upgraded`. `clientOrderId` must be a numeric string (u64).

Source of truth: https://docs.sui.io/onchain-finance/deepbook/deepbook-margin and the deepbookv3 repo (`packages/deepbook_margin`). If available, verify with the Sui docs MCP server (`https://sui.mcp.kapa.ai`). Do not borrow assumptions from other leverage protocols.

## Task: explain risk ratio and thresholds

Risk ratio = `total_assets / total_debt`. It falls when prices move against the position or when interest accrues.

Thresholds are per pool, stored in the MarginRegistry and set by governance. Move enforces:

`liquidation < min_borrow < min_withdraw` and `liquidation < target_liquidation`

| Threshold | Effect |
|---|---|
| Min withdraw (typically 2.0) | Withdrawals are blocked below it |
| Min borrow | Borrowing is blocked below it; **defines maximum leverage** |
| Target liquidation | Liquidation restores the ratio to this level |
| Liquidation | Below it (strictly `<`), **anyone can liquidate, with no grace period**. Liquidator gets about 2% of collateral; the pool gets about 3% |

Leverage tables and liquidation detail are in `risk-model.md`.

## Task: explain interest rates

Kinked utilization model with optimal utilization of typically **80%**:
- **Below optimal**: borrow rate = base rate + utilization × normal slope (rises gently).
- **Above optimal**: borrow rate = rate at the kink + (utilization − optimal) × steep excess slope.
- Example for USDC: about **12% at 80% jumps to about 62% at 90%**.
- **Supply rate = borrowRate × utilization × (1 − protocolSpread).**
- Accrual is **event-driven** (on borrows, repays, liquidations and other pool state changes), not continuous. Debt still grows over time, so the ratio can drift toward liquidation even when prices are stable.

Per-pool parameters are in `risk-model.md`.

## Task: open a leveraged position (e.g., long SUI/USDC)

Copy this checklist:

```
- [ ] findMarginManagerId (trading-workflow.md helper) for the SUI/USDC pool; create a manager only if none exists (one manager per pool)
- [ ] readRiskParams (helper) → min_borrow, min_withdraw, liquidation thresholds
- [ ] readBorrowLiquidity (helper) → confirm the pool can lend the amount
- [ ] Deposit collateral
- [ ] Borrow, sized from the min borrow ratio (not trial and error)
- [ ] Place the order via pool_proxy_upgraded (_v2), numeric-string clientOrderId, fresh upgraded Pyth prices
- [ ] Monitor the risk ratio; to close: reduce-only order → repay → withdraw
```

Creating a new manager per run fragments collateral across orphaned shared objects. Full SDK code and troubleshooting are in `trading-workflow.md`.

## Task: compare spot vs margin

| | Spot | Margin |
|---|---|---|
| Account | BalanceManager | MarginManager **wrapping** a BalanceManager |
| Scope | One manager for all pools | **Isolated**: one manager per pool |
| Order entry | Direct to pool | Through a **pool proxy** with risk checks |
| Oracle | None | Pyth required for **all** operations |
| Costs | Trading fees | Trading fees **plus interest** |
| Liquidation | None | **Permissionless**, no grace period |

Addresses, pools and the full matrix are in `contract-info.md`.

## Task: explain risks and mitigation

- **Liquidation**: no grace period. Treat the band between min borrow and liquidation as a warning zone.
- **Leverage amplification**: 5x leverage with a 10% adverse move means a 50% equity loss.
- **Interest rate**: rates spike above the kink, and debt accrues over time.
- **Oracle**: stale prices (older than the pool's max age) revert operations, and wide confidence intervals affect valuation.
- **Mitigation**: lower leverage, continuous monitoring, stop-losses, reserve collateral.

Example status readout to show users:

```
Risk ratio: 1.42  (liquidation 1.10 · target 1.25 · min borrow 1.25 · min withdraw 2.00)
Status: CAUTION — withdrawals blocked (below 2.00); borrowing allowed while the post-borrow ratio stays ≥ 1.25; ~22% drop in the risk ratio to liquidation (1.42 → 1.10; equals the price drop for a SUI-collateral / USDC-debt long)
```

(The values above are illustrative. Read the real thresholds with `readRiskParams` or the SDK getters.)
