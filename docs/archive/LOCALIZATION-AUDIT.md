# Localization audit

Where every text a player or a GM reads comes from, and for the ones that are still English, why. Kept short on purpose: a later increment that adds or changes a user-facing text updates the counts and the one finding it touches, in the same change.

## How localization works here

- `lang/en.json` is the canonical source of every key and of the English text. **2264 keys.**
- `lang/cs.json` is the Czech interface. **2222 keys**: the same keys as `en.json` except the 42 **stored texts** it must never translate (F-E1). A key whose Czech is not written yet carries the English text, so a player always reads a sentence, and "not translated yet" can be told from "English on purpose".
- `module/helpers/i18n.mjs` is the only localization helper: `localizer(prefix)` plus `collator()` and `normalize()`. Toasts go through `module/helpers/notify.mjs`, chat through `module/helpers/chat.mjs`. There is no second mechanism and none should be added.
- `npm run lang:sync` reports whether the two files hold the same keys; `--write` adds the missing Czech keys with the English source. Run it after adding a key.
- `node tests/tools/lang-scan.mjs` prints any text that is written in the code instead of a lang key.

The Czech Profile and Skills tab labels are Nátura and Vlohy & Um. Animal Handling is shown as Krocení zvěře. The fixed Literacy skill has a name and description in both languages (Čtení a psaní in Czech).

## What changed in the two localization increments

**1.1.14-beta.** `lang/cs.json` was leaving untranslated keys out and relying on Foundry's fallback, which made "pending" and "English on purpose" indistinguishable. The two files now hold the same keys, with the English text as the temporary Czech value. 150 missing Czech keys were added. No existing Czech value was changed. The 11 world macros a player or GM runs during play took their text from the lang files (86 keys).

**1.1.15-beta.** The 6 GM utility macros that were previously waved through as "GM-only, therefore not user-facing" were localized too (32 keys): the GM is a user.

- The text check was rewritten to parse the source instead of searching it, so it can judge a string by where it sits and catch a one-word label such as "Apply".
- Every world macro that uses a lang key now refuses to run on a system too old to have it, instead of showing a raw key.

## Summary

| | |
|---|---|
| English keys | 1663 |
| Czech keys | 1623 |
| Stored texts with no Czech key, on purpose (F-E1) | 40 |
| Czech values still showing the English text | 41: placeholders and symbols, abbreviations (ASL, DSL, SL, ESL, FP, OK) and the names of gods |
| - waiting for a Czech translation | 0 (1.4.3-beta) |

| Area | State |
|---|---|
| `templates/` (90 `.hbs`) | **clean.** No shown text and no `placeholder` / `title` / `aria-label` / `alt` / `data-tooltip` / submit `value` outside a handlebars expression. |
| `module/` (366 `.mjs`) | **clean.** Every text a user reads comes from a lang key. What remains in English is console messages, one thrown developer `Error`, CSS class names, and the English source values in `module/config/` that lang keys fall back to (F-C1). |
| `scripts/macros/` world macros | **21 of 35 localized**: the 11 played with (1.1.14), the 6 GM utilities (1.1.15) and the 3 GM macros of the lean line (1.2.0). The 14 demo macros and demo tools stay English (F-E2). |
| `scripts/imports/` (22 current + 46 in `legacy/`) | **English on purpose** (F-E3). |

## Findings

### Resolved

| ID | What | Where | Action | Status |
|---|---|---|---|---|
| F-K1 | 150 English keys had no Czech entry at all, so nothing recorded that they were pending | `lang/cs.json` | add key | **Resolved** 1.1.14: added with the English source as the value |
| F-M1 | The 11 world macros played with wrote all their own text: dialog titles, button labels, chat lines, toasts | `rest`, `recharge`, `artifact-rune-use`, `awareness`, `passive-awareness`, `stun-check`, `light-picker`, `drop-a-candle/lantern/torch`, `request-roll` | replace hard-coded text | **Resolved** 1.1.14, 86 keys. Translation pending |
| F-M2 | The 6 GM utility macros wrote all their own text. "GM-only" is not the same as "not user-facing" | `create-alterations`, `create-freshly-shaved`, `fix-armor-durability-everywhere`, `sync-armor-durability`, `toggle-hidden-description`, `update-from-library` | replace hard-coded text | **Resolved** 1.1.15, 32 keys. Translation pending |
| F-M3 | Three macros each carried their own copy of the four outcome words, so a change to the system's wording did not reach them | `awareness`, `passive-awareness`, `request-roll` | reuse | **Resolved**: all three read `SCARMARK.CombatAuto.level.*`, the key the system itself uses |
| F-M4 | `request-roll.js` kept a second copy of its English text as a `loc(key, fallback)` fallback | `scripts/macros/request-roll.js` | replace | **Resolved**: now `T(key, data)`, so `en.json` is the only copy. The attribute label keeps its `key.toUpperCase()` fallback, which is for an unknown attribute key, not a missing translation |
| F-K2 | Nothing stopped a later change from writing a sentence into a sheet, a dialog or a toast again | `tests/lang.test.mjs` | add check | **Resolved**: see "The check" below |
| F-K3 | A `format` call could pass `{ who }` to a text that asks for `{name}`; the user would read a literal `{name}` | `tests/lang.test.mjs` | add check | **Resolved** |
| F-X1 | A macro pasted into a world older than its lang keys showed `SCARMARK.something` instead of a sentence | every localized macro | add guard | **Resolved** 1.1.15: see "The compatibility contract" below |
| F-K4 | Looked for English keys nothing uses, and for Czech keys `en.json` does not have. None of either | `lang/` | retain | **Resolved**: both proved on every test run |

### English on purpose

| ID | What | Why | Status |
|---|---|---|---|
| F-E1 | `TYPES.*` (19), `SCARMARK.Status.*` (5), `SCARMARK.<type>.new` (12), `SCARMARK.Gear.newRune`, `SCARMARK.Trait.newPhysical`, `SCARMARK.Trait.newPsyche` | These texts are **written into a document**: the name a new document is created with, a status id, Foundry's own type labels. A Czech value would put Czech into the data, where the rules then look for it. `cs.json` has no key for them and `tests/lang.test.mjs` fails if one appears | Intentionally excluded |
| F-R1 | 28 keys: DUR, ASL, DSL, A/D, HR, IL, Spec, SL, ESL, FP, AP, Class, Presence, and the maneuver and tactic names (Grapple, Trip, Push, Ram, Pin, Entangle, Feint, Cover, Aimed attack ...) | `docs/AGENTS.md` records that the table says these in English. They do have a Czech key; its value is the English word on purpose, so the Czech translation increment leaves them alone | Intentionally excluded |
| F-F1 | 22 keys that are placeholders, punctuation and symbols only: `{verb}. {result}`, `{value} / {max}`, `{n}+`, `-`, `OK`, `{kg} / {capacity} kg ({pct} %)` | There is no word to translate. They keep a key so a translator can still reorder the parts if Czech needs it | Intentionally excluded |
| F-E2 | Every `demo-*.js` macro and the demo tools install-demo-macros, delete-all-demos and diagnose-double-click (14 files) of `scripts/macros/` | A developer tool: each builds a character full of example items, effects and tables so a feature can be tried by hand, then removes them again. Their text talks about the code ("the chain is a tree, the When column says which outcome each action waits for") and is not read while playing. Named in `DEMO_MACROS` in `tests/support/lang-checks.mjs`, the only files inside what is scanned that are left out | Intentionally excluded |
| F-E3 | All of `scripts/imports/`: 22 current top-level `.js`, 46 in `legacy/`, plus one `.py` generator | One-shot migrations and content imports a GM runs by hand once after a system update, with the detailed report in the console; not part of normal play. Most of their text is game data, not interface: the four largest files in `legacy/` are NPC, alchemy and spell data. `legacy/` is finished history - `docs/AGENTS.md` and `MERGE-1.0.58-1.0.53.md` record it as unmaintained, `tests/scripts.test.mjs` does not scan it, nothing in the repository references it, and the maintenance macros in it migrate fields that no longer exist (`system.usedUp`, armor `system.locations`, the 13-attribute profile). 14 of its 33 files are byte-identical copies of current top-level scripts. The `.py` file is a build-time generator that never runs in Foundry | Intentionally excluded |
| F-C1 | `SCARMARK.LocationName.*`, `SCARMARK.InjuryName.*`, `SCARMARK.InjuryNote.*` and their English literals in `module/config/actors.mjs`, `wounds.mjs`, `combat.mjs`, `vocab.mjs` | Not hard-coded interface text: the data a lang key falls back to. `module/helpers/actor-setup.mjs` names a new location item from `SCARMARK.LocationName.<slug>` and uses the literal only when the lang file has no entry; `module/helpers/combat/strike.mjs` does the same with `SCARMARK.InjuryName`. `BASE_SKILLS` and `COMBAT_SKILL_NAMES` are compendium lookup names and are never translated | Confirmed, correct as it is |
| F-X2 | One sentence per localized macro: "This macro needs Scarmark {version} or later. Update the system and reload the world (F5)." | It is what says the lang file is too old, so it cannot itself be a lang key. Identical in all 21 macros. The only exact-string exemption in `ALLOWED` in `tests/support/lang-checks.mjs` besides units and the system's own name | Intentionally excluded |

### Czech wording to review in the translation increment

Recorded, not changed. No existing Czech value was touched.

| ID | English | Czech now | Where | Note |
|---|---|---|---|---|
| F-W1 | Value | Cena / Hodnota | `SCARMARK.Value`, `SCARMARK.Container.colValue` | The same column has two words |
| F-W2 | Broken, Usable, General, Recharge | Zničeno / Zničená, Použitelné / Použitelný, Obecné / Obecně, Dobití / Dobít | several | Gender and part of speech differ between a label and a line; check each against where it is shown |
| F-W3 | Range and impact | Dostřel a Impact | `SCARMARK.Section.range` | A Czech phrase with an English word in it, because "Impact" is not decided |
| F-W4 | Armor; Attack / Range Attack; Close; High / Low | Zbroj / Zbroje; Udeřiti / Útok / Útok na dálku; Uzavříti / Zblízka; Horní / Nahoru, Dolní / Dolů | several | Each pair is probably right by context (a heading against a category, a verb against a noun, an aim zone against a sort direction). Listed so nobody unifies them by mistake |
| F-W6 | - | `&mdash;` against `—`, `&minus;` against `−` | `lang/en.json` | The file writes the same symbol both as an entity and as the character. Both render the same; worth settling on one |

1.4.3-beta translated the last 61 waiting texts and fixed the distances of Push and Ram (F-W5). That Czech is new and has had no proofreading by a person.

The world and compendium contents are turned Czech by scripts/imports/translate-descriptions-cs.js (names of items, actors, tables, folders, scenes, actions, effects and diseases, and their texts); scripts/imports/refresh-system-macros.js replaces old English copies of the system macros. Still English on purpose or pending: proper names, spells and the Arcane compendium (to be replaced by free magic), coins, status names, compendium labels of system.json, macro names.

## Time panel (1.4.8-beta)

New keys SCARMARK.Time.* (panel, set dialog, weekdays, seasons, moon phases) in en.json and cs.json, both written; the month names reuse SCARMARK.History.MonthOf.*. The Czech moon and season words are a proposal for the owner to confirm.

## Calendar (1.4.9-beta)

New keys SCARMARK.Calendar.* (window, event dialog, month names in the nominative, short weekdays) in en.json and cs.json, both written. The journal folder name "Calendar" is stored in the world and stays English, like the other folder names.

## Equipping weapons (1.4.10-beta)

`SCARMARK.Combat.equip` ("Vyzbrojiti") and `SCARMARK.Combat.unequip` ("Odzbrojiti"), the owner's words.

## Inventory categories (1.4.12-beta)

`SCARMARK.Gear.categoryConsumables` ("Ku spotřebě", the owner's words).

## Container capacity (1.4.13-beta)

`SCARMARK.Container.full` ("Tohle se tam už nevleze, ty hrabivý chamtivče!", the owner's words).

## Polearms in containers (1.4.14-beta)

`SCARMARK.Container.polearm` ("Tohle se tam nevleze. Co uděláš s tím ratištěm? Poskládáš ho?", the owner's words).

## The check

`tests/lang.test.mjs` is the gate. Nine checks: every used key exists, no key is left over, no Czech-only key, Czech key parity, stored texts absent from Czech, placeholder parity, HTML parity, no user-facing text written in the code, and every `format` call filling in exactly the placeholders of its key.

- The last two parse the source rather than searching it - `espree` for JavaScript (eslint's own parser) and `handlebars` for the templates, both already devDependencies.
- Parsing is what lets a one-word label be caught: the decision is made by **where** a string sits (a dialog button, an attribute a screen reader reads, a toast) and not by how many words it has.
- `tests/support/lang-checks.mjs` says which surfaces it reads and what it leaves alone on purpose: console messages and thrown errors, comments, document data (the name or description a script writes into a document, a name the rules look an item up by), and the areas of F-E2 and F-E3.

`tests/lang-guard.test.mjs` proves it still works, against fixtures in `tests/fixtures/lang-guard/` written the wrong way round on purpose. It must catch a one-word button label, a dialog title, a multiline dialog body, a toast, a chat card title and line, a template text node, and `placeholder` / `alt` / `title` / `aria-label` / submit `value`. It must not flag comments, identifiers, CSS class names, compendium lookup names, imported NPC descriptions in a data constant, or console diagnostics.

## The compatibility contract

A world macro is pasted into a world, so it can end up on a system older than the lang keys it uses - and then `game.i18n` hands back the key and the user reads `SCARMARK.something`. Every localized macro therefore starts with

```js
const NEEDS = "1.1.15-beta";
if (!game.i18n.has("SCARMARK.<one of its own keys>")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);
```

`tests/macro-compat.test.mjs` proves it twice: no macro that uses a lang key may lack the guard, and every guarded macro is actually **run** with a lang file that answers "no" and must say so in words, naming the version, with no raw key, and do nothing else.

Not verified in Foundry: `game.i18n.has()`. The repository already used it in `request-roll.js` before this work, and Foundry's `Localization#has(key, fallback = true)` also consults the English fallback, which an older system would not have either - so the guard should hold. Try it in a world (`docs/SMOKE_TEST.md` section 5).

## Male and female forms (1.3.1-beta)

New keys, English and Czech: `SCARMARK.Gender.label`, `.female`, `.male` ("Pohlaví", "holka krev a mlíko", "kluk jak buk"; English "Gender", "bonny lass", "strapping lad"), `SCARMARK.PersonalityOf.<female|male>.<personality>` (Czech Dobroserská/Dobroserský, Pragmatická/Pragmatický, Prospěchářská/Prospěchářský, Úplatná/Úplatný, Zlotřilá/Zlotřilý; English the same word for both), `SCARMARK.Action.messageForms`, `.messageFormsHint`, `.messageFormsPlaceholder`. The plain `SCARMARK.Personality.*` stays for a character with no gender. The system's own Czech chat texts are not split into two forms yet.

## Tactics column (1.3.1-beta)

New key, English and Czech: `SCARMARK.CombatHelper.tacticAmount` ("Amount", "Míra"), the label of the amount a tactic of the combat helper column asks.

## Armor tab roll-downs (1.3.1-beta)

New keys, English and Czech: `SCARMARK.ArmorTab.deleteLocation` ("Delete hit location", "Odstranit místo zásahu") and `.deleteConfirm` (the question, `{name}` escaped). Removed: `SCARMARK.ArmorLocation.new` (the blank location of the old Add menu).

## Header and combat tests (1.3.1-beta)

New keys, English and Czech: `SCARMARK.PersonalityNone` ("Nature", "Nátura") and `SCARMARK.Gender.none` ("person", "osoba"), the blank choices of the nature and gender roll-downs of the header; `SCARMARK.Combat.tests` ("Combat tests", "Zkoušky boje"); `SCARMARK.Tooltip.woundLevel` ("WL {wl}", "Újma {wl}"), `.noInjuries`, `.carried`, `.burdenShed`, `.burdenRoom` and `.kg` ("{kg} kg") of the header tooltips. Changed: `SCARMARK.ConditionLine` ("Condition and endurance: ...", "Čilost a výdrž: ..."). Removed, no longer used: `SCARMARK.Combat.statistics`, `.encumbrance`, `.endurance` and `SCARMARK.Skill.close` (the info window of a skill is gone).

## Armor mannequin (1.3.1-beta)

New key, English and Czech: `SCARMARK.Armor.figureHint` ("Click a body part to cover it, click again to take it off.", "Klepnutím na část těla ji zbroj začne krýt, dalším klepnutím ji odejmeš."), the hint under the mannequin of the armor sheet (only for those who may change the piece). The names of the parts under the pointer are the location names already there (coverageLabel on the armor sheet, the hit location's own name on the Armor tab).

## Armor tab boxes (1.3.1-beta)

New key, English and Czech: `SCARMARK.ArmorTab.locations` ("Hit locations", "Místa zásahu"), the title of the box of the hit locations.

## Forced outcomes (1.3.1-beta)

New keys, English and Czech: `SCARMARK.ForcedOutcome.success` and `.failure` (the line of a test card when an effect turned the roll: `{roll}`, `{actor}` as an actorName, `{reasons}` the effect names, escaped), `SCARMARK.EffectPicker.groupAlways.success` / `.failure` (the picker groups) and `SCARMARK.EffectShort.always.success` / `.failure` (the stat names, "Always succeeds: Stealth Test"). The Czech verbs "uspěje" and "selže" are the same for every gender, so the line needs no feminine form.

## Trap actors (1.4.0-beta)

- New keys, English and Czech: the group `SCARMARK.TrapActor` (the Trap tab and the trap sheet, the cards of a trap that goes off and of a disarm attempt, the refusals), `SCARMARK.Tabs.trap`, `SCARMARK.Action.triggerGoesOff`, `SCARMARK.SheetLabels.trapActor`, and in English only `TYPES.Actor.trap`, `TYPES.RegionBehavior.trap`.
- The texts of the old traps are gone: `SCARMARK.KnowTrap`, most of `SCARMARK.Trap` (kept: `shapeLabel`, `sizeLabel`, `afterLabel`, `after.*`, `shape.*`), the trap kinds, triggers and results of `SCARMARK.Action`, `SCARMARK.Tooltip.afterwards`, `.setOffBy`, `.squares`.
- The Czech card texts use "spustil(a)", "zneškodnil(a)" until they get the two forms of the gender localization.

New keys, English and Czech: `SCARMARK.Effect.femaleName` ("Female form", "Ženský tvar") and `.femaleNamePlaceholder`. The compendiums: every effect has a Czech name now, the English one kept in flags.world.smCsOriginal; the female forms are in the effect flag `femaleName`.

New keys, English and Czech: the badges of the item tooltip `SCARMARK.Tooltip.natural`, `.polearm`, `.hook`, `.armorPiercing`, `.notEquipped`, `.rigid`, `.fireproof`, `.notWorn` and `.trap`.

New key, English and Czech: `SCARMARK.Gear.sortHint` (the tooltip of an inventory column header).

## Forms (unreleased)

New keys, English and Czech: `SCARMARK.Forms.add`, `.addTitle`, `.addOk`, `.sheet`, `.sheetNew`, `.sheetExisting`, `.nameTaken`, `.unlinked`, `.deleteActive`, `.name`, `.carry`, `.carryHint`, `.remove`, `.removeTitle`, `.removeConfirm`, `.removeActive`, `.notAForm`, `.tokenFailed` and `.area.<attributes|skills|gear|natural|wounds|traits|esoterics|effects>` (the header buttons, the Add form dialog and its carry list).
