# Tests

Run from the repository root with Node (no Foundry needed). The Foundry globals the modules touch come from `tests/support/foundry-stub.mjs`. House rules for tests: docs/AGENTS.md.

## Commands

| Command | Does | Rewrites a snapshot |
|---|---|---|
| `npm test` | all `tests/**/*.test.mjs` (unit, schema, render, golden, lang, css readme, import cycles) | no |
| `npm run lint` | eslint over `module` and `tests` | no |
| `npm run check:cycles` | import cycle check of `module/` (also run by `npm test`) | no |
| `npm run golden` | compares every `tests/golden/*.json`, and `tests/golden/local/` when present | no |
| `npm run golden -- --capture <mechanic> [--local] [--force]` | writes `tests/golden/<mechanic>.json` | yes, golden fixture |
| `npm run render:capture` | writes `tests/render/snapshots/*.html` from the current templates | yes, render snapshots |
| `npm run schema:capture` | writes `tests/schema/schemas.json` from the data models | yes, schema snapshot |
| `npm run lang:sync` | reports `lang/cs.json` keys out of step with `lang/en.json`; `-- --write` adds the missing ones | `--write` edits cs.json |
| `node --import ./tests/support/foundry-stub.mjs --test tests/<name>.test.mjs` | one test file | no |

Never run a capture to make a failing comparison pass: a failing snapshot is information. Capture only for a deliberate, approved change (docs/AGENTS.md).

## Layout

| Path | What |
|---|---|
| `tests/*.test.mjs` | one file per topic, named after the mechanic (212 files, see below) |
| `tests/support/` | `foundry-stub.mjs` (Foundry globals), `fake-actors.mjs` (in-memory actors and items for coin and goods tests), `random.mjs` (seeded and scripted `Math.random`), `shop-world.mjs` (a shop, a customer, coins and chat messages for the shop flows), `combat-card-fakes.mjs` (actor, combat, card element and scripted dialogs for the combat card tests), `render.mjs` (Handlebars renderer for the templates), `lang-checks.mjs` and `lang-rules.mjs` (the localization checks and rules shared with the tools) |
| `tests/config/`, `tests/fixtures/` | `config/scarmark.snapshot.json` (compared by `config.test.mjs`); `fixtures/lang-guard/` (sample macros and templates for `lang-guard.test.mjs`) |
| `tests/render/` | fixtures (`fixtures.mjs` actor sheets, `items.mjs` item sheets, `extras.mjs` shop, trap and effect sheet), `snapshots.mjs` (renders all), `snapshots/` (the committed HTML, compared by `render.test.mjs`) |
| `tests/schema/` | `schemas.json`: the schema of every data model, compared by `schema.test.mjs` |
| `tests/golden/` | golden-master fixtures, their inputs and adapters; details in tests/golden/README.md |
| `tests/tools/` | the tools below |

## Test files by topic

- Rules and numbers: rules, rules-safety, rules-gaps, helper-rules, derived-rules, derived-combat-pieces, config, config-contract, money, names, measured, tags, sky, history, calendar-events.
- Combat: combat-chat-wiring, combat-round, combat-forced-tests, combat-gm-update, combat-clash, maneuver-answer, combat-rules, combat-helper, combat-update, attack-card, catch-blow, block-with-armor, bodkin, translated-shields, maneuvers, maneuver-cards, injury-action, wounds-healing, poison, forced-outcome, roll-mods, modifier-prompt, stake-math.
- Armor and wear: armor-condition, armor-durability, armor-layers, armor-wear, armor-worn, weapon-ready, location-sides, mannequin.
- Items, inventory, containers: inventory, inventory-drop, inventory-sort, table-sort, inventory-transfer, container-actions, container-capacity, container-nesting, carrying-group, carrying-rules, consume, item-mods, item-search, item-tooltip, item-uses, stack-removal, light-drop, loot, piles, giving-rules, giving-targets, gm-relay, embedded.
- Actions and effects: action-card-api, action-cards, action-entries, action-kinds, action-library, action-runs, action-sets, action-targets, actions-panel, alter-action, remove-action, macro-action, macro-compat, table-action, table-attachments, pipeline, effect-expiry, effect-forms, effect-key-label, effect-library, effect-sheet, effect-targets, effect-unique, rewrite-and-picks, statuses, region-behaviors, regions, trap-actors, drop-hooks, artifact-use, save-to-compendium, save-item-to-compendium, load-from-compendium, undo-delete, library-sync, library-helpers, packs.
- Games, shops, crafting, groups: shop-bargain, shop-barter, shop-open, shop-cards, shop-trade-failure, challenges, challenge-settle, shop-rules, shop-trade, shop-convert, crafting-rules, parts-rules, group, forms-engine, forms-rules, gender-forms, sejmi-elfa, sejmi-elfa-imports, sejmi-elfa-macro.
- Sheets and views: actor-context, sheet-actions, sheet-helpers, sheet-layout, list-columns, row-clicks, view-mode, view-models, condition-bar, add-menu, dialogs, dialog-fields, dialog-keyboard, tooltip-position, state-icon, chat-cards, chat-actor-names, test-title, escape, activity-log, partials-loaded, skill-categories, skill-list, skill-migration.
- Guards: smoke (modules import), scripts (shipped macros), schema, render, golden, lang, lang-guard, css-readme, check-cycles.

## Tools (`tests/tools/`)

| Tool | Use |
|---|---|
| `check-cycles.mjs` | import cycle check (`npm run check:cycles`) |
| `render-snapshot.mjs` | captures the render snapshots (`npm run render:capture`) |
| `schema-snapshot.mjs` | captures the schema snapshot (`npm run schema:capture`) |
| `lang-sync.mjs` | keeps `lang/cs.json` in step with `lang/en.json` (`npm run lang:sync`) |
| `lang-scan.mjs` | lists the hard-coded texts the lang test finds, per file (`--shared`, `--dynamic`, or a path filter) |
| `import-compendium-fixtures.mjs <export>/compendiums` | maintainer tool: imports a Foundry compendium export into `tests/golden/local/data/` |
| `select-compendium-sample.mjs [--dry-run]` | maintainer tool: builds the committed `compendium-*-sample.json` from the local full set |

The two maintainer tools need the git-ignored `tests/golden/local/` (the full real-data set from a Foundry export; never commit it).
