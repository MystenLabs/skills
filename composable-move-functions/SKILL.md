---
name: composable-move-functions
description: >
  Designs Sui Move function signatures for PTB composability: visibility (`public` vs
  `entry`, never `public entry`), returning objects instead of transferring them, and
  parameter order (object, capability, primitives, Clock, ctx). Use when writing or
  reviewing any Sui Move module or smart contract: AMMs/DEXes (create pool, add/remove
  liquidity, swap, LP tokens), NFTs and game profiles, coins/tokens (mint, burn,
  TreasuryCap), admin-cap functions, or when the user asks whether a function should
  transfer or return an object.
---

# composable-move-functions

If the Sui docs MCP server (`https://sui.mcp.kapa.ai`) is available, use it to verify details.

## Quick start

1. **Never `public entry`** (the default `public_entry` lint warns on it). Use `public fun` for composable logic and `entry fun` only for wrappers that transfer to the sender, or for functions that must not be composed (for example ones taking `&Random`).
2. **Public functions return objects** (coins, LP tokens, NFTs) instead of calling `transfer::*` to `ctx.sender()`.
3. **Parameter order:** primary object → capability → primitives → `Clock` → `ctx: &mut TxContext` (always last).
4. If a convenience endpoint is needed, add an `entry` wrapper:

```move
public fun mint(ctx: &mut TxContext): NFT { NFT { id: object::new(ctx) } }

entry fun mint_and_keep(ctx: &mut TxContext) {
    let nft = mint(ctx);
    transfer::transfer(nft, ctx.sender());
}
```

## AMM / DEX

Signatures only; the bodies are yours. Liquidity and swap functions return coins and do not transfer them.

```move
public fun create_pool<A, B>(coin_a: Coin<A>, coin_b: Coin<B>, ctx: &mut TxContext): Coin<LP<A, B>>
public fun add_liquidity<A, B>(pool: &mut Pool<A, B>, coin_a: Coin<A>, coin_b: Coin<B>, ctx: &mut TxContext): (Coin<LP<A, B>>, Coin<A>, Coin<B>)
public fun remove_liquidity<A, B>(pool: &mut Pool<A, B>, lp: Coin<LP<A, B>>, ctx: &mut TxContext): (Coin<A>, Coin<B>)
public fun swap_a_to_b<A, B>(pool: &mut Pool<A, B>, input: Coin<A>, min_out: u64, ctx: &mut TxContext): Coin<B>
public fun set_fee<A, B>(pool: &mut Pool<A, B>, cap: &AdminCap, fee_bps: u64)
```

`add_liquidity` returns the LP coin and any remainder coins. Share the pool with `transfer::share_object` inside the creation function. The rule against internal transfers is about value returned to the user.

## Game NFT / player profile

```move
public fun create_profile(username: String, ctx: &mut TxContext): PlayerProfile
public fun grant_xp(profile: &mut PlayerProfile, cap: &AdminCap, amount: u64)
public fun add_item<T: key + store>(profile: &mut PlayerProfile, name: String, item: T)
public fun remove_item<T: key + store>(profile: &mut PlayerProfile, name: String): T
```

The profile comes first, then `AdminCap`, then primitives, then `ctx`. Never put the cap before the object.

## Fungible token

```move
public fun mint(cap: &mut TreasuryCap<MY_TOKEN>, amount: u64, ctx: &mut TxContext): Coin<MY_TOKEN>
entry fun mint_to(cap: &mut TreasuryCap<MY_TOKEN>, amount: u64, recipient: address, ctx: &mut TxContext)
public fun burn(cap: &mut TreasuryCap<MY_TOKEN>, coin: Coin<MY_TOKEN>)
```

Here the `TreasuryCap` is the primary object being acted on. Primitives follow it, and `ctx` comes last.

## Clock

`Clock` is an object, but it goes just before `ctx`:

```move
public fun timed_action(app: &mut App, cap: &AppCap, value: u8, clock: &Clock, ctx: &mut TxContext)
```

## Calling from the CLI

`sui client call` fails with `UnusedValueWithoutDrop` on functions that return non-`drop` values. Use a PTB instead:

```bash
sui client ptb \
  --move-call @pkg::module::create_thing --assign thing \
  --transfer-objects "[thing]" @<your-address-or-alias>
```

If the function is called frequently from the CLI, provide an `entry` wrapper.

## Checklist before delivering code

- [ ] Search the output for `public entry`. There must be zero matches.
- [ ] Every `public fun` that creates or releases value returns it instead of transferring it.
- [ ] Every signature follows object → cap → primitives → Clock → ctx.
- [ ] `entry` functions are thin wrappers around `public` functions, except private `entry` functions that take `Random` (see the `onchain-randomness` skill).
