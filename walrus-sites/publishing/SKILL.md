---
name: walrus-sites-publishing
description: >
  Deploys, updates, and manages static websites on Walrus Sites with the
  site-builder CLI. Use when the user wants to deploy or publish a built
  frontend (React, Vite, dist/) to Walrus Sites on testnet or mainnet, update a
  site after code changes, asks the difference between site-builder publish
  and update, chooses --epochs (e.g. "is --epochs 5 enough?"), sees a 404 on a
  Walrus Site (expired blobs or SPA routes like /dashboard), configures
  ws-resources.json routes or headers, checks expiry with site-builder sitemap,
  or destroys a site. For running a local portal to view testnet sites, see
  the `walrus-sites/portal` skill.
---

# Walrus Sites publishing

## Setup
- Install: `suiup install site-builder` and `suiup install walrus`. The first install creates `~/.config/walrus/sites-config.yaml`.
- You need the Sui CLI on the target network (`sui client active-env`), SUI for gas, and WAL for storage. Testnet has a faucet.

## Publish (first time)
```bash
npm run build                          # always build first
site-builder publish --epochs 30 dist/ # point at the build output, never src/
```
- The output gives the site object ID and a base36 subdomain.
- Publishing auto-generates `ws-resources.json` in the directory, holding `object_id`. Commit this file.

Epoch choice:
- Testnet: `--epochs 30` or higher. Use 100 for staging.
- Mainnet: `--epochs 200` or higher, or `--permanent`. A permanent site never expires and its storage cannot be reclaimed.
- Never use `--epochs 5` or lower. The blobs expire within days and the site silently returns 404.

Viewing the site: the public portal at `wal.app` serves **mainnet only**. Testnet sites need a self-hosted local portal; see the `walrus-sites/portal` skill.

## Update (later deploys)
```bash
npm run build
site-builder update --epochs 30 dist/
```
- `update` modifies the existing site in place. It finds the site through the object ID in `ws-resources.json`.
- It re-uploads only changed resources, adds new ones and removes deleted ones.
- A longer `--epochs` value extends blob storage.
- `publish` always creates a **new** site object, which means a new object ID and a new URL. If `ws-resources.json` is missing, every publish creates a new site.
- To update individual files only: `site-builder update-resources --epochs 30 dist/new-file.html`.

## 404 troubleshooting

**Whole site 404s and nothing changed:** the blobs probably expired. Do not suggest code changes. Check expiry:
```bash
site-builder sitemap 0x<site-object-id>
```
This lists every resource with its blob ID and earliest expiration date. If the dates are in the past, re-publish with a higher `--epochs` value.

**Homepage works but `/dashboard` (direct navigation) 404s:** this is SPA routing, not a deployment bug. The portal looks up the exact path as a resource, and `/dashboard` is not a file. Add a fallback to `ws-resources.json`, then run `site-builder update`:
```json
{
  "site_name": "My App",
  "object_id": "0x...",
  "routes": { "/*": "/index.html" }
}
```

## Other
- Custom headers in `ws-resources.json`: `"headers": { "/assets/*": { "Cache-Control": "public, max-age=31536000, immutable" } }`.
- Destroy a site: `site-builder destroy 0x<site-object-id>`. This removes the Sui object. Blobs may persist until they expire, but the site stops resolving.
