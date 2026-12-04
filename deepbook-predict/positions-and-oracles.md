# Positions, Market Lifecycle, Pricing, and the Pool

## Positions are range digitals

Every position pays its full quantity ($1 per contract) if the settlement price lands in `(lower, higher]`, and zero otherwise. Strikes are absolute integer ticks (`raw_strike = tick × tick_size`); tick `0` stands for −∞ and the maximum tick for +∞.

| Side | Range | Pays when |
|------|-------|-----------|
| `up` | `(strike, +∞]` | settlement > strike |
| `down` | `(−∞, strike]` | settlement ≤ strike |
| `range` | `(lower, upper]`, `lower < upper` | lower < settlement ≤ upper |

Quantity is the maximum payout, in $0.01 lots. Before settlement a position's mark value is quantity × the range's model probability.

A position's terms are packed into a u256 order ID (quantity, lower and higher tick, an expiry-local sequence). Order IDs are scoped to their market. Under queued orders, an app tracks the queue record ID instead.

## Markets

There is one `ExpiryMarket` per Propbook underlying and expiry, created on admin-configured cadences (built-in 1m, 5m, 1h, 1d, 1w and 30d; admins can add more). A new market opens with zero cash and accepts mints only after `plp::rebalance_expiry_cash` funds it and its `MarketQueue` exists. Trading stops in a short pre-expiry no-trade window (`no_trade_window_ms` on `ProtocolConfig`); read it rather than assuming a value.

## Lifecycle and settlement

- A market is live until settled. An expired market nobody has settled is still live, and live pricing past expiry aborts (`ELivePricingExpired`).
- `expiry_market::try_settle` is permissionless. It records the exact Pyth spot at expiry, or the exact Block Scholes minute-boundary spot when Pyth is unavailable at least 30 seconds after expiry, and returns false if neither is usable.
- Read the state with `expiry_market::is_settled` / `try_settlement_price`, or `client.predict.read.settlement(desc)`, never from the clock.
- The order-flow package's permissionless `settle_step` then refunds orders still waiting and pays each Open record. There is no claim step.

## Pricing and fees

Prices come from `propbook` feeds: Pyth Lazer spot plus Block Scholes spot, forward and SVI. The forward is `spot × basis` from a fresh Pyth spot, otherwise the Block Scholes forward. A contract's price per $1 is the range's risk-neutral probability (1e9 fixed point). Fees: a variance-based trading fee with an expiry ramp, an optional builder fee, an inventory-impact charge or rebate, and a flat order fee per queued order; queued fills pay no congestion surcharge. Each market snapshots its fee policy at creation; read it with `read.feePolicy`.

## PoolVault and PLP

`PoolVault` is the counterparty to every position. Liquidity providers queue USDC supply (`request_supply`) and PLP withdrawals (`request_withdraw`), each with an optional floor. A privileged periodic flush values the whole pool at one snapshot instant and fills queued requests at that mark: `shares = (amount − fee) × total_supply / pool_nav`. PLP is a 6-decimal coin whose value tracks pool profit and loss. Each expiry's cash must always cover its payout liability.
