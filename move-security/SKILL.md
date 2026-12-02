---
name: move-security
description: >
  Audits and hardens Sui Move smart contracts for access control, capability
  objects, randomness, upgrade governance, emergency controls, and key custody.
  Use when the user asks to review or audit Move code for security issues or
  vulnerabilities, asks whether a function is safe, or mentions AdminCap,
  MinterCap, UpgradeCap, capability revocation or rotation, leaked or stolen
  keys, tx_context::sender authorization, address allowlists, shared objects,
  onchain randomness, Random, RandomGenerator, lotteries, oracle validation,
  emergency pause, multisig custody, or frontend transaction signing.
---

# Move Smart Contract Security

Source of truth: docs.sui.io/develop/security/best-practices. Verify details with the Sui docs MCP server (`https://sui.mcp.kapa.ai`) when it is available.

## Quick start

| Request | Default answer | Section |
|---|---|---|
| "Review this module" | Run the audit checklist; report findings by severity, each with a fix | 1 |
| "Allowlist or capability?" | Capability object, placed as the second parameter | 2 |
| "Secure / leaked AdminCap" | Multisig custody plus a revocation mechanism designed before publishing | 3 |
| "Is this randomness code safe?" | Private `entry` function that creates `RandomGenerator` internally | 4 |

Reference files:
- `access-control.md`: capabilities, allowlists, revocation.
- `best-practices.md`: upgrades, dependencies, oracles, emergency controls, frontend signing, key management.

## 1. Audit a module

```
- [ ] Sender-only auth? ctx.sender()==stored address breaks composability → use a capability (AdminCap)
- [ ] Shared object? Anyone can submit txs referencing it → internal auth checks are essential
- [ ] Cap bound to object? store object ID in cap, assert it matches
- [ ] Events on every privileged action (withdraw, admin change, mint, config, pause) for offchain monitoring
- [ ] Revocation mechanism exists? Must be designed before publishing (package is immutable)
- [ ] Randomness → section 4
- [ ] Invariants asserted; oracle data checked for staleness/bounds/source; pause or rate limit on value paths
- [ ] Package/dependency IDs verified onchain (Move.toml names aren't unique; an upgrade publishes a new package at a new address)
```

Example output for a shared `Vault` that checks `ctx.sender() == vault.admin`:

> **High: sender-only authorization.** `withdraw` and `change_admin` compare `ctx.sender()` to a stored address. This ties them to a single signer and breaks composability, so no other contract can act for the admin. Replace the address with an `AdminCap` capability object.
> **High: shared object.** `Vault` is shared, so anyone can submit transactions referencing it. The internal check is the only barrier and must be correct in every function.
> **Medium: no events.** Neither `withdraw` nor `change_admin` emits an event, so these privileged actions are invisible to offchain monitoring.
> **Medium: no revocation.** A leaked admin key stays valid for the package's life. Design revocation before publishing.

```move
public struct AdminCap has key, store { id: UID, vault_id: ID }
public struct Withdrawn has copy, drop { vault: ID, amount: u64 }

public fun withdraw(vault: &mut Vault, cap: &AdminCap, amount: u64, ctx: &mut TxContext): Coin<SUI> {
    assert!(cap.vault_id == object::id(vault), ENotAuthorized);
    event::emit(Withdrawn { vault: object::id(vault), amount });
    coin::take(&mut vault.balance, amount, ctx)
}
```

## 2. Choose authorization (e.g. minting)

Answer in this order:
1. **Use the capability object (`MinterCap`) as the default.**
2. **Why it composes:** other protocols can hold the cap on behalf of users. Checking `tx_context::sender()` alone ties the function to single signers and breaks composability.
3. **Placement:** put the cap as the **second** parameter, after the object acted on, so method associativity is preserved.
4. **Allowlist escape hatch.** Use one only if the authorized set must be managed by a single admin action. Then:
   - store it in a well-defined object;
   - restrict who can update it;
   - emit an event on every change;
   - keep explicit auth checks inside each function, because the object is shared.
5. **Revocation:** design it before publishing, using an onchain registry of valid cap IDs or a version field (section 3).

## 3. Protect, revoke, rotate an admin capability

```
- [ ] Hold AdminCap/UpgradeCap in multisig, hardware wallet, or dedicated custody — not a single hot wallet
- [ ] Treat `UpgradeCap` as seriously as an admin capability: its holder can change package behavior.
- [ ] Warn: each transfer grants full privileges; never transfer casually
- [ ] Separate deploy, admin, and operations keys
- [ ] State: without revocation, a leaked cap stays valid for the life of the package
- [ ] Pick a revocation mechanism (table) before publishing
- [ ] Document rotation: mint replacement → move to new custody → invalidate old ID / bump version
```

| Mechanism | How | Holder cooperation? |
|---|---|---|
| Onchain registry of valid cap IDs | Functions check the cap ID; admins remove compromised IDs | No |
| Version/epoch field | Functions reject versions below current; bumping invalidates older caps | No |
| Destruction function | Holder calls a function that deletes the cap | Yes |

## 4. Audit randomness

```
- [ ] Private `entry`, not `public`. The compiler's `public_random` lint warns on `public` functions that take `Random` or `RandomGenerator`; treat the warning as a blocker.
- [ ] Private entry prevents other modules composing randomness calls into larger attacks (e.g. abort on bad draw)
- [ ] RandomGenerator never a parameter; create with r.new_generator(ctx), pass only to public(package)/private helpers
- [ ] Gas paths balanced: favorable outcome consumes equal or more gas than unfavorable
- [ ] High-stakes: consider commit-reveal
```

For example, `public fun draw_winner(lottery: &mut Lottery, rng: &mut RandomGenerator, ...)` fails twice: it is `public`, and it accepts the generator. The correct shape:

```move
entry fun draw_winner(_lottery: &mut Lottery, r: &Random, ctx: &mut TxContext) {
    let mut gen = r.new_generator(ctx);
    // use gen here, or pass to public(package)/private helpers
    let _winner = gen.generate_u64();
}
```

## Other checks

- **Upgrades:** restrict or burn `UpgradeCap` per the intended policy; verify dependency package IDs onchain, not by name.
- **Oracles/offchain data:** validate staleness, bounds, and source before acting on it.
- **Emergency controls:** pause flags and rate limits on value-moving paths, each emitting an event.
- **Frontend signing:** verify the package ID the transaction targets and show users what they are signing.

Details for all four are in `best-practices.md`.
