# Czech style and terminology

The words the Czech interface uses, so every text reads as if one person wrote the system. Each term below was read out of `lang/cs.json`. Mechanics (where text goes, tests, commands) are in [AGENTS.md](AGENTS.md); what stays English and why is in [archive/LOCALIZATION-AUDIT.md](archive/LOCALIZATION-AUDIT.md).

## The voice

The Czech of Scarmark is deliberately old-fashioned: an old chronicle, not a product.

1. Buttons and labels are short and archaic: a verb in the old infinitive (`Vložiti`, `Zachovati`, `Pozměniti`, `Odníti`, `Uzavříti`, `Stvrditi`, `Odvolati`, `Dokonati`, `Zavrhnouti`, `Udeřiti`), not `Vložit`, `Uložit`, `Upravit`, `Smazat`.
2. Sentences a player reads (a chat line, a notice, a rule note) may be fuller and more atmospheric, but stay plain Czech a player understands at the table: archaic in word choice, not in grammar. No `kliknout`, `nastavení položky`, `provést akci`, `validace`.

| Instead of | Scarmark says |
|---|---|
| Vidím | Zřím |
| Vložit | Vložiti |
| Uchovat, Uložit | Zachovati |
| Upravit | Pozměniti |
| Smazat, Odebrat | Odníti |
| Zavřít | Uzavříti |
| Potvrdit | Stvrditi |
| Zrušit | Odvolati |
| Váha | Tíže |
| Celkem | Úhrnem |
| Zranění | Újma |

## Fixed decisions

- The game master is "Dějestrůjce" (never Vypravěč, Pán hry or GM); a token is "žeton".
- Delete and remove: "Odníti". Alter and edit: "Pozměniti". Save: "Zachovati". Cancel: "Odvolati". Close: "Uzavříti".
- A shop's customer is "kunčaft"; "V zásobě" (not skladem); "Nevyčerpatelné" (endless stock); the workbench is "Dílenský stůl"; the calendar is "Kalendárium", its news "Světské zvěsti" and drawing one "Losovat"; lightning is "Úder blesku"; ammunition is "střelivo".
- No gender slashes ("přijal(a)"): a chat line about somebody is in the present tense ("{name} přijímá výzvu"). A text about a character with a male form only gets a female form with the key plus `F` (`byGender`, helpers/i18n.mjs).
- Hyphen and straight quotes only in every value and every language: no en or em dash, no minus sign, no Czech quotation marks (sheet names read "Scarmark - list ..."); sentence case in headings and labels; one paragraph or list item per line.
- A term is never given a second word; a second word for one thing is what makes a translation read like several translators.

## Terms as they stand in lang/cs.json

### The sheet

| English | Czech | Key |
|---|---|---|
| Profile | Nátura | `SCARMARK.Tabs.profile` |
| Skills | Vlohy & Um | `SCARMARK.Tabs.skills` |
| Skill Level (SL) | Úroveň dovednosti (ÚD) | `SCARMARK.Skills.ml`, `SCARMARK.Skill.sl`, `.slFull` |
| Effective Skill Level (ESL) | Účinná úroveň dovednosti (ÚÚD) | `SCARMARK.Skills.eml`, `SCARMARK.Skill.esl` |
| Esoterics | Nadpřirozeno | `SCARMARK.Tabs.esoterics` |
| Combat | Boj | `SCARMARK.Tabs.combat` |
| Gear | Výbava | `SCARMARK.Tabs.gear` |
| Containers | Bagáž | `SCARMARK.Tabs.containers` |
| Contents | Obsah | `SCARMARK.Tabs.contents` |
| Effects | Vlivy | `SCARMARK.Tabs.effects` |
| Journal | Kronika | `SCARMARK.Tabs.journal` |
| Stored | Uloženo | `SCARMARK.Tabs.stored` |
| Notes | Zápisky | `SCARMARK.Trait.notes` |

### Body, health, load

| English | Czech | Key |
|---|---|---|
| Condition | Čilost | `SCARMARK.Condition` |
| Fatigue | Zemdlení | `SCARMARK.Fatigue` |
| Burden | Břímě | `SCARMARK.Burden` |
| Toxicity | Zhoubnost | `SCARMARK.Gear.toxicity` |
| Spirit Capacity | Duchaplnost | `SCARMARK.CapacityUse.poolSpirit` |
| Faith Points | Boží milost | `SCARMARK.Esoterics.faithPoints` |
| Grit | Houževnatost | `SCARMARK.Combat.shock` |
| wound, Wound Level | Újma | `SCARMARK.Section.wound`, `SCARMARK.WL` |
| Location | Místo zásahu | `SCARMARK.Section.location` |
| side of the body | vlevo, vpravo | `SCARMARK.ArmorLocation.sides.*` |
| Stumble | Zavrávorání | `SCARMARK.Combat.stumble` |
| Fumble | Přehmat | `SCARMARK.Combat.fumble` |
| Damage | Poškození | `SCARMARK.Combat.damage` |
| amputation | Zmrzačení | `SCARMARK.InjuryNote.amputation` |

Attributes: Síla, Pevnost těla, Zručnost, Hbitost, Pevnost ducha, Postřeh, Šarm, Bystrost, Duchaplnost (`SCARMARK.Attribute.*`). Wound names: `SCARMARK.InjuryName.<aspect>.<level>`. The twelve months and five personalities: `SCARMARK.Month.*`, `SCARMARK.Personality.*`.

### Items and magic

| English | Czech | Key |
|---|---|---|
| Armor | Zbroj | `SCARMARK.Section.armor` |
| Weapon | Zbraň | `SCARMARK.Section.weapon` |
| Missile | Střelivo | `SCARMARK.Section.missile` |
| Spell | Čáry | `SCARMARK.Section.spell` |
| Magic Type | Čarovná nauka | `SCARMARK.Spell.magicType` |
| Invocation | Liturgie | `SCARMARK.Section.invocation` |
| Circle of an invocation | Kruh | `SCARMARK.Invocation.circle` |
| Psionic talents | Dary mysli | `SCARMARK.Section.psionic` |
| Weight | Tíže | `SCARMARK.Container.colWeight` |
| Value | Cena | `SCARMARK.Value` |
| Quantity | Počet | `SCARMARK.Container.colQuantity` |
| Passive, Inactive | Stálé, Nečinné | `SCARMARK.Effect.category.*` |

### Rolls and combat

| English | Czech | Key |
|---|---|---|
| Critical Success | Báječný zdar | `SCARMARK.CombatAuto.level.cs` |
| Success | Zdar | `SCARMARK.CombatAuto.level.ms` |
| Failure | Nezdar | `SCARMARK.CombatAuto.level.mf` |
| Critical Failure | Trpký nezdar | `SCARMARK.CombatAuto.level.cf` |
| Blunt, Edge, Piercing, Fire | Drtivé, Sečné, Bodné, Ohnivé | `SCARMARK.Aspect.*` |
| Aspect of a weapon | Ráz zbraně | `SCARMARK.Combat.aspect` |
| maneuvers | Hmaty a chvaty | `SCARMARK.Maneuver.columnTitle` |
| tactics | Válečné lsti a úskoky | `SCARMARK.CombatHelper.tacticsTitle` |
| Fatal wound | Osudná rána | wound sheet and cards |

## What stays English

1. Stored text: the name a new document is created with, a status name, Foundry's `TYPES` labels. `lang/cs.json` has no key for these and `tests/lang.test.mjs` enforces it (`ENGLISH_ONLY` in tests/support/lang-rules.mjs).
2. Game terms and abbreviations the table uses in English (DUR, ASL, DSL, SB, FP, A/D, HR, IL, AP, Spec, Class, status names, maneuver and tactic names such as Grapple, Trip, Push, Ram, Entangle, Feint): their `cs.json` value is the English word on purpose.
3. Item names and anything the rules look up by name: never translated in the repository data. A world turned Czech keeps the original in `flags.world.smCsOriginal`. Code finds an item by its stable key (rules/names.mjs), never by its name.

## How to localize a text

1. A text a player reads goes in `lang/en.json` first (English is canonical); never in code or a template.
2. Add the Czech value in `lang/cs.json` under the same key: `npm run lang:sync` lists keys out of step and `-- --write` adds missing ones with the English text as a placeholder. Existing Czech values are never touched and no key is removed.
3. Write the Czech in the voice above, with the terms of the tables. Keep every placeholder (`{character}`, `{actor}`, `{item}`, `{target}`, `{error}` ...) and HTML markup exactly as in English; `tests/lang.test.mjs` checks both.
4. Write one whole sentence per case, even when that means three nearly identical keys (see `SCARMARK.LightPicker.doneTorch`): Czech declines, so `"Dropped a {what}"` cannot be filled in. Female forms are the male key plus `F`.
5. Look at where the text is shown: a tab label, a button and a chat line want different lengths and grammatical cases.
6. Run `npm test` (lang test: key used and missing, key present and unused, text written in code) and `node tests/tools/lang-scan.mjs` to list findings by file. Do not rewrite an existing Czech text to improve its style; add doubtful wordings to the review list in [archive/LOCALIZATION-AUDIT.md](archive/LOCALIZATION-AUDIT.md).
