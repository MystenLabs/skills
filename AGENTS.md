# AGENTS.md

Guidance for AI coding agents working in this repository. `README.md` covers
installing skills, the repo structure and the eval format.

## What this repository is

Agent skills for building on Sui. Each skill is a directory at the root with a
`SKILL.md`, supporting reference files and `evals/evals.json`. Two root
directories are not skills: `scripts/` (eval runners and the staleness check)
and `suievals/` (the public Sui Evals board).

## The one rule

Verify every fact in a skill or an eval against current source code, never
against another skill or a docs page:

| Topic | Source |
| --- | --- |
| Move framework, compiler lints, CLI | `MystenLabs/sui` (`crates/`, `external-crates/move/crates/move-compiler/src/sui_mode/`) |
| TypeScript SDK | `MystenLabs/ts-sdks` `packages/`, or the published `@mysten/*` package |
| suiup | `MystenLabs/suiup` |
| DeepBook | `MystenLabs/deepbookv3`, including `Published.toml` for package IDs |
| Walrus and Walrus Sites | `MystenLabs/walrus`, `MystenLabs/walrus-sites` (`site-builder/`) |

Run a CLI example before publishing it. Use a throwaway localnet with its own
`SUI_CONFIG_DIR` so you don't touch a real config.

## Commands

```bash
npm ci
npm test                 # gate, grader and README tests (README skill count included)
npm run eval:changed     # run evals for changed skills (needs model API keys)
npm run code-eval:changed
npm run staleness        # check eval sources for changes
```

## Evals train the skills

The Skill Lab bot rewrites skills to score better on their evals. If an
expectation is wrong, the rewrite states the error more firmly and the reported
lift comes from the error. So:

- Fix a wrong fact in the skill and in `evals/evals.json` in the same change.
  Otherwise the next run reintroduces it.
- Grep every skill for the same claim. Related skills drift together (for
  example, `onchain-randomness`, `move-security` and `composable-move-functions`
  all describe `Random`).
- Write expectations the judge can't misread. "Functions are either `public` or
  `entry` but not both" failed correct answers; "No function is declared `public
  entry`; `public` functions plus separate private `entry` wrappers are fine"
  didn't. When a line repeats across evals, change every copy.
- When an eval regresses, name the exact API in the skill, not just the package.
- Don't require an answer to name a third-party vendor or service.
- Judge a rewrite by what it drops (gotchas, examples, security checks) as well
  as by its lift.

## Checks before opening a PR

- `SKILL.md` frontmatter parses as YAML. A colon followed by a space inside an
  unquoted `description` breaks it, so use a folded block (`description: >`).
- `name:` matches the directory. Don't rename an existing skill's `name` in
  passing, because that changes its install name.
- `evals/evals.json` parses.
- Code fences are balanced in every changed Markdown file.
- No symlinks or `node_modules` are committed.
- A narrowed `description` still triggers for the skill's own evals.
- Reference files in the same skill don't contradict the change.

## CI

- **`eval`** caches model responses by model, skill text and prompt
  (`scripts/.eval-cache`). Re-running a failed job returns the same answers; to
  change the result, change the skill or the expectation.
- **`suievals`** validates the committed cards in `suievals/results/` against
  the current eval suite. Any `evals.json` change invalidates them, so it fails
  until the board is re-run. That isn't caused by the PR.
- Workflows on PRs from forks need a maintainer's approval before they run.

## Facts that are easy to get wrong

- `public_random` and `public_entry` are compiler lints; they warn and don't
  reject. Functions that take `Random` should be private `entry`.
- An upgrade publishes a new package at a new ID.
- `Published.toml` stores the cap as `upgrade-capability`, and the CLI reads it
  from there. Testnet and Mainnet are built-in environments. For localnet, use
  `test-publish` (it writes `Pub.<env>.toml`), not an `[environments]` entry.
- `--gas-budget` is optional. The localnet faucet is port 9123, route `/v2/gas`.
- PTB `@` takes only a numeric address. `@name::…` is read as an MVR name.
- suiup: `update` sets the default (from 0.0.14), `install` too (from 0.1.1),
  and `suiup default` exists.
- `@mysten/sui` 3.x: `SuiJsonRpcClient` throws. `SuiGrpcClient` needs
  `baseUrl`. List methods take `owner`, and `listOwnedObjects` filters with
  `type`. Use `simulateTransaction` and the `stream*` methods with `resumeToken`.
- DeepBook Mainnet is package v9. A crossing POST_ONLY order aborts with
  `EPOSTOrderCrossesOrderbook`. Without DEEP, fees cost a 25% premium from the
  input token.
- `kiosk::take` removes a plain listing and returns the item.
- Gasless stablecoin transfers cover allowlisted coins only, with a 0.01
  minimum, `send_funds`-style commands only, and a leftover balance of 0 or at
  least the minimum.
- Walrus storage is capped at 53 epochs ahead, and `--permanent` blobs still
  expire. site-builder header keys are glob patterns.

## Pull requests

Use conventional commit prefixes. Don't link internal dashboards or private
tools in PR descriptions; this repo is public.
