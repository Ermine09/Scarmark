# Release

How to ship a version. Working rules: [AGENTS](AGENTS.md). Release history: `CHANGELOG.md`.

## Release checklist

1. **Blocker: the manifest URLs.** `system.json` `download` is the branch zip of `czech-version`, not a release zip: it changes with every push and its nested top-level folder is not accepted by Foundry's installer, so the system cannot be installed from the manifest. Publish a release zip of the tagged version with `system.json` at its root, and point `download` at it and `manifest` at the matching `system.json`, before a version is announced as installable. Until then install through a symlink or a manual copy. The repo has no CI workflow.
2. Pick the version `X.Y.Z` (`X.Y.Z-beta` while it is a pre-release; drop `-beta` only when the owner says the version is stable) and set it in every place of the table below.
3. In `CHANGELOG.md` rename `## Unreleased` to `## X.Y.Z-beta - YYYY-MM-DD` (hyphen only) and start a new empty `## Unreleased` above it.
4. Run `npm test`, `npm run lint`, `npm run check:cycles` (commands: [AGENTS](AGENTS.md#tests-and-commands)).
5. Check the compendiums: every pack declared in `system.json` has its files; no `LOCK`, `LOG`, `LOG.old` or `lost/` goes into the zip; the packs were saved with the world closed (see [Packs](#packs)).
6. Walk [SMOKE_TEST](SMOKE_TEST.md) in Foundry for what changed; anything not tried stays marked untried.
7. Review [OPEN-FINDINGS](OPEN-FINDINGS.md): nothing listed as blocking.

### Version places

| File | Field |
|---|---|
| `system.json` | `version` (`X.Y.Z-beta` while pre-release) |
| `package.json` | `version` (`X.Y.Z`, no suffix) |
| `package-lock.json` | both `version` fields at the top (`X.Y.Z`, no suffix) |
| `CHANGELOG.md` | the section heading |

`docs/SMOKE_TEST.md` carries no version to change. Foundry compatibility is `system.json` `compatibility`: minimum 14, verified 14.369.

### Manifest and URLs

| Field | Value |
|---|---|
| `id` | `scarmark` (never changes: every flag, pack id and template path derives from it) |
| `url` | `https://github.com/Ermine09/Scarmark` |
| `manifest` | `https://raw.githubusercontent.com/Ermine09/Scarmark/czech-version/system.json` |
| `download` | branch zip of `czech-version` (see the blocker above) |

## Files kept out of the repository

`.gitignore`: `node_modules/`, `.DS_Store`, `packs/**/LOCK`, `packs/**/LOG`, `packs/**/LOG.old`, `packs/**/lost/`, `tests/golden/local/` (the full real-data export of the maintainer tools).

## Packs

`packs/` holds LevelDB compendiums, stored byte-for-byte (the data files are binary: never edit them as text, read them with a LevelDB reader or a Foundry compendium export; [tests/golden/README](../tests/golden/README.md) describes the export used for local fixtures).

Edit a pack in Foundry: unlock the compendium, change the documents, lock it again, then close the world so Foundry writes the files, and commit the changed files of `packs/<name>/` (the `.log`, `.ldb`, `CURRENT` and `MANIFEST-*` files hold the data and stay tracked).

A world compendium of the same name as a system one (actions, effects, weapon-effects, armor-effects, tables, ...) adds to it at runtime and exists only in that world. To make what is in it part of the system, drag a document from the world one onto the unlocked system one in the Compendiums sidebar, one at a time, or run `scripts/macros/push-world-compendium.js` to copy everything not already there by name; either way close the world afterward, then commit `packs/<name>/*`.

The pack ids are declared in `system.json` as `scarmark.<name>`. `tools` and `hocus-pocus` ship empty and `armor-effects` and `weapon-effects` hold the alterations (none shipped); they are filled in Foundry ([LIBRARY_CONTENT](LIBRARY_CONTENT.md)).

| Pack (`packs/<dir>`) | Type | Content |
|---|---|---|
| `actions` | Item (action) | the action library entries ([CONTRACT](CONTRACT.md#behavior-others-rely-on)) |
| `weapons`, `armor`, `armor-locations`, `gear`, `food`, `bags`, `valuables`, `currencies`, `alchemy`, `parts`, `services`, `fish` | Item | equipment, coins, ingredients and parts, service goods |
| `formulas` | Item (formula) | starter crafting formulas |
| `traps` | Item (gear) | the library traps: gear items with Trap ticked |
| `invocations` | Item | invocations |
| `race-sheets` | Actor | base Character and NPC sheets of the playable races, in the folders Postavy and NPC |
| `otravy`, `choroby` | Item (injury) | the poisonings (kind poison; 21: the poisons and the animal venoms, in the folder "Zvířecí jedy") and the diseases (kind disease; 15, each with its Nákaza text and its effects) to put on a character; a weapon poison links to an injury of `otravy` (`flags.scarmark.onHitEffect`, [POTIONS](POTIONS.md#poisonings-are-injuries)). Made 2026-12-11 from the injuries of `alchemy` and the effects of `diseases` |
| `character-effects` (also the combat poisonings, and where gear and wound effects go), `weapon-effects`, `armor-effects` (also the alterations the alter action offers) | ActiveEffect | the effect library by target kind (where a saved effect goes first) |
| `effects`, `alcohol-hangover` (drunkenness and hangover), `potion-sickness` | ActiveEffect | further effect compendiums; an effect name is unique across all of them and the world |
| `tables` | RollTable | tables a roll-table action can roll |
| `macros`, `journal`, `scenes` | Macro, JournalEntry, Scene | shipped macros, journals, scenes |

The folder `packs/skills` exists on disk but is not declared in `system.json`, so it does not load and is not shipped by the manifest. The skills are the hardcoded list in `module/config/skills.mjs`.

## Translations

- `lang/en.json` is the source; `lang/cs.json` is the Czech interface with the same keys, except the texts stored in a document (see [LOCALIZATION-STYLE](LOCALIZATION-STYLE.md#what-stays-english)). `tests/lang.test.mjs` enforces that list (`ENGLISH_ONLY`, `tests/support/lang-rules.mjs`).
- A key whose Czech is not written yet carries the English text. `npm run lang:sync` reports what is out of step; `-- --write` adds the missing keys with the English source. Add every new text to `en.json` first, then to `cs.json`; do not translate it unasked.
- Item names in the repository are data and are never translated. A world turned Czech keeps the originals in `flags.world.smCsOriginal`; never delete them (they are the base of an English version). Never look an item up by its name: use `keyOf`, `refersTo`, `isArmorPiercing` or `isPolearm` (`module/rules/names.mjs`).
