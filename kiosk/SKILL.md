---
name: kiosk
description: >
  Explains Sui Kiosk Move APIs for NFT commerce: creating a Kiosk, placing, locking, listing and
  purchasing items, TransferPolicy and TransferRequest rules, asset states (PLACED,
  LOCKED, LISTED, LISTED EXCLUSIVELY), borrowing (borrow, borrow_mut, borrow_val), and
  building Kiosk Apps and permissioned extensions with kiosk_extension. Use when the
  user asks how to create a kiosk, list or sell an NFT, buy from a kiosk, borrow an item
  in a PTB, satisfy a TransferPolicy, set extension permissions, or write, review or
  debug Kiosk Move code.
---

# Sui Kiosk

The source is docs.sui.io/standards/kiosk. If the Sui docs MCP (`https://sui.mcp.kapa.ai`) is available, use it to verify details. Do not borrow patterns from other NFT standards.

Reference files:
- `core.md` covers creation, place/take/lock, list, purchase, TransferPolicy, states, borrowing and withdrawal.
- `apps.md` covers dynamic-field apps (`uid_mut_as_owner`) and `kiosk_extension` permissioned apps.

For a full integration or a code review, load both files.

## Create, list, purchase
- `kiosk::default` creates the Kiosk, shares it, and transfers the `KioskOwnerCap` to the creator. The cap is required for place, take, lock, list, borrow and withdraw.
- `kiosk::place` adds an item and requires the `KioskOwnerCap`. Items in the PLACED state can be withdrawn with `kiosk::take`.
- `kiosk::lock` requires an associated TransferPolicy. A locked item cannot be taken out; it can only leave the Kiosk by being sold.
- `kiosk::list` takes an item ID and a price in **MIST** (1 SUI = 10^9 MIST). A price of `1` means 1 MIST.
- Trading needs a **shared TransferPolicy for type `T`**. Without one, a purchase cannot complete, although the item can still be stored. Policy changes apply instantly and globally.
- `kiosk::purchase` returns the asset and a `TransferRequest` hot potato. The buyer must satisfy **every** TransferPolicy rule in the same transaction, or the transaction aborts.

## Asset states
| State | Withdraw (take) | Borrow | List |
|---|---|---|---|
| PLACED | yes | immutable + mutable | yes |
| LOCKED | no | immutable + mutable | yes |
| LISTED | yes (`take` delists it), unless also LOCKED | immutable only; no modification | already listed |
| LISTED EXCLUSIVELY | no | immutable only | no (already listed via `list_with_purchase_cap`; the `PurchaseCap` holder controls the sale) |

## Borrowing
- `kiosk::borrow` (immutable) and `kiosk::borrow_mut` (mutable) require a Move module.
- `kiosk::borrow_val` is the PTB-friendly mutable borrow. It returns the value plus a hot potato, and you must call `kiosk::return_val` in the same transaction or it aborts.
- Immutable borrows are always available for PLACED, LOCKED and LISTED items. `borrow_mut` and `borrow_val` fail on LISTED items.

## Permissioned extensions (`kiosk_extension`)
- Install with `kiosk_extension::add(witness, &mut Kiosk, &KioskOwnerCap, permissions, ctx)`.
- Permissions bitmap values:
  - `0` = no permissions
  - `1` = place
  - `2` = place and lock
  - `3` = place and lock
- Check permissions with `can_place` and `can_lock`.
- Lifecycle: the owner installs the app, can disable and re-enable it, and can remove it. **Removal requires the app's storage to be empty.**
- Each app gets isolated bag-type storage, which it accesses with its witness token.
