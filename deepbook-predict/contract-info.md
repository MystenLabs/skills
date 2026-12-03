# Deployments and Contract Information

Predict has two deployments, both recorded in `@mysten/deepbook-v3/predict`:

| Network | Deployment | Chain ID | Quote coin (`quoteCoinType`) |
|---------|------------|----------|------------------------------|
| mainnet | `deepbook-predict-mainnet` | `35834a8a` | Circle native USDC, `0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC` |
| testnet | `deepbook-predict-testnet` | `4c78adac` | mintable 6-decimal test coin shown as DUSDC, `0xc028557a1ed49e42ed091e115aedefd70a442b184c18fbec5c48d5b6c0b8c184::usdc::USDC` |

Both coins are `…::usdc::USDC`; only the package address tells them apart. Read the type from `getConfig(network).quoteCoinType`, never from a symbol.

## IDs are pinned to a deployment

Package and object IDs belong to these two deployments and change when a deployment moves, so do not hardcode them. `getConfig(network)` returns them (`getDeployment(network)` names the deployment, `getUnits(network)` gives its units), and `predict({ network })` uses them. Assert `getDeployment(network).deployment` at startup.

Mainnet runs Predict package version 5 and Testnet version 10 (`packages/predict/Published.toml` in deepbookv3). `packages.predict` is the current call target; `packages.predictV1` keeps the original ID used in type names, event types and dynamic-field keys.

## Units

- Quote amounts: 6 decimals.
- `quantity`: maximum payout, $1 per contract, in $0.01 lots.
- Strikes: ×1e9, on the market's `admissionTickSize` grid (the reference price is the one off-grid strike).
- PLP: a 6-decimal coin.

## TypeScript SDK

Predict ships as the `/predict` subpath of `@mysten/deepbook-v3` (`npm install @mysten/deepbook-v3 @mysten/sui`). The standalone `@mysten/deepbook-predict` npm package is deprecated in favor of this subpath. Reference: docs.sui.io `deepbook-predict-sdk` and the package's `PREDICT.md`.

## Source

Move packages on deepbookv3 `main`: `packages/predict` (markets, pricing, pool), `packages/predict_orders` (`deepbook_predict_orders`: `MarketQueue`, `OrderDesk`, queued orders), `packages/predict_math`, `packages/propbook` (Pyth and Block Scholes feeds), `packages/account`, `packages/sessions`.

## Events

The queued-order flow emits `OrderEnqueued`, `QueuedOrderFilled`, `QueuedOrderRefunded`, `OpenRecordSettled`, `OpenRecordPayoutSkipped` and `MarketPayoutsCompleted` from the order-flow package; Predict emits `MarketCreated`, `OrderMinted`, `LiveOrderRedeemed` and `MarketSettled`. The SDK decodes the queue events (`decode.enqueue`, `decode.queueEvents`, `decode.queuedFills`, `decode.queuedRefunds`, `decode.openRecordPayouts`, `decode.marketPayoutsCompleted`) and `OrderMinted` / `LiveOrderRedeemed` (`decode.mint`, `decode.redeem`); it has no decoder for `MarketCreated` or `MarketSettled`.
