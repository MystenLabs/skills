# Sui facilitators

A facilitator verifies signed payment payloads and settles them on-chain. It holds no custody of funds — the payment payload is the payer's own signed transaction, which the facilitator can only simulate (verify) or broadcast (settle).

## The hosted option — Tentacle Pay (mainnet + testnet)

Hosted, free facilitator at `https://facilitator.tentaclepay.com`, registering the `exact` scheme for `sui:mainnet` and `sui:testnet` (per its docs, docs.tentaclepay.com/x402/facilitator):

- `POST /verify` — checks a signed payment against the stated requirements without settling.
- `POST /settle` — submits to Sui and waits for finality; returns the transaction digest.
- `GET /supported` — schemes, networks, and tokens.
- Sellers never touch an RPC node; wire the standard x402 server middleware at it and use `HTTPFacilitatorClient` from `@x402/core/server`.
- Self-host the same stack via `@tentaclepay/sui-x402`: register `ExactSuiScheme` with a `FacilitatorSuiSigner` whose address sponsors gas.

## Gas sponsorship mechanics (how buyers avoid holding SUI)

- A Sui transaction names a sender and a gas owner separately. In a sponsored payment the buyer is the sender, the facilitator is the gas owner.
- Sui settles gasless transfers of allowlisted stablecoins (USDC among them) at or above the per-token minimum (`0.01` on mainnet), so those payments need no sponsorship — `gasPrice = 0`, empty gas payment. Gasless transactions may contain only `SplitCoins`, `MergeCoins`, and Move calls to a fixed set of `sui::balance` / `sui::coin` / funds-accumulator functions (such as `send_funds`, `redeem_funds`, `split`, `into_balance`, `put`) on allowlisted token types; `TransferObjects`, any other Move call, or a `Receiving` input disqualifies the transaction.
- Sub-cent stablecoin payments and non-stablecoin coins draw gas from the facilitator's address balance. The buyer signs first; the facilitator co-signs the same bytes — fully asynchronous, no pre-flight round trip, no fund redirection possible.
- Sponsors can rotate across an address pool to spread load.

## The community option — sui-facilitator (Sui Overflow 2026)

`https://sui-facilitator.onrender.com` (DrVelvetFog, Apache-2.0, repo: DrVelvetFog/sui-x402-facilitator):

- Spec-conformant x402 v2 facilitator. Its **hosted deployment serves `sui:testnet`** (per its own `GET /supported` — confirm before committing middleware); the author's forum launch post (2026-07-29) describes it as testnet-only. **Mainnet settlements dated 2026-06-12 are on-chain verifiable** — the digests in the repo's `PROOF.md` (`HenUMqpDgdiAo9CsYc4mcoPpZYFMxDH8YVgEnVtAr5B9`, `49z1am7SpkN16XGSGBowBdCAzzPQQK7ffeqekrwandQL`) resolve as real transactions on Sui mainnet (independently re-verified 2026-10-28 via `graphql.mainnet.sui.io`), though the author's PROOF.md does not show whether mainnet traffic flowed through the hosted endpoint or a self-hosted instance. Verify a fresh digest yourself before relying on mainnet readiness.
- Ships tooling around it: an x402 conformance MCP (`x402-pilot`) that recomputes any settlement from on-chain truth, and a runnable buyer/seller demo (`x402-sui-stack`).
- Notable extra: the same endpoint can offer a second "door" — a wallet holding a proof-of-real-personhood credential reads free while agents pay per call, using Sui object ownership as the discriminator.

## Confirm Sui coverage before you pick a facilitator

Not every x402 facilitator settles Sui's `exact` scheme; many target EVM, Solana, or other networks only. Call each candidate facilitator's `GET /supported` endpoint and confirm it lists the scheme, network (`sui:mainnet` and/or `sui:testnet`), and token you need. Also check the x402-foundation/x402 registry and spec PRs (Sui exact-scheme PRs incl. the settlement-receipt binding extension #2666) for current coverage before committing middleware to a facilitator.

## Choosing checklist

1. Networks you need: `sui:mainnet` and/or `sui:testnet`.
2. Fee schedule and gas sponsor (buyer-side effect on total cost).
3. Custody model: the facilitator must relay, never redirect — confirm the payload-is-the-signed-txn property.
4. Receipt ergonomics: digest returned per settle, re-computable on Suiscan.
