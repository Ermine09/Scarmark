# Open findings

Owner decisions and real risks, each checked against the code. What has not been tried in Foundry is tracked only in [SMOKE_TEST.md](SMOKE_TEST.md). Remove an entry when it is fixed (the change goes in [../CHANGELOG.md](../CHANGELOG.md)).

## Decisions waiting for the owner

- Item actions on a picked creature (`selectedToken`, helpers/creature-pick.mjs). Say whether the injury and the several-tokens cases are wanted.
  - An add-effect or change action and a remove-effect action reach a creature the user does not own through the GM.
  - An apply-injury action on it is still refused (no GM query creates an injury for a player yet), and so is an item effect (on a weapon or armor of somebody else: the user cannot pick or split that item).
  - The picker offers one creature, so a GM who selected several tokens no longer reaches them all at once (Tokens in range or Every token on the scene still do).
- Sorting: the Effects tab has no column headers and the Containers tab is made of blocks, so neither sorts; give the Effects list a header row if it should.
- Release blocker: system.json `download` is the branch zip of `czech-version`, so the system cannot be installed from the manifest (docs/RELEASE.md, step 1). Installing through a symlink is not affected.
- Skills math:
  - Psionic talents still take the flat fatigue and wound penalty (`skillPenaltyOf`), not the attribute shift.
  - A stored level above the cap (attribute x 5) is only marked.
  - The Rhetoric sunsign bonuses (Libra +2, Leo +1, Gemini +1) are a proposal.
  - The Panic and Fear macros do not use the Nerve test.
  - PCs made with the old 18 cap may get up to +10 attribute points (not done).
- Effects, readings chosen without a rule: a multiply on a skill's own key applies to the finished ESL (after the fixed skill penalty); a multiply and an add on one derived stat follow Foundry's priorities (multiply first) unless the effect states one; Condition raised by an effect stops at Endurance.
- Maneuvers, readings chosen without a rule:
  - A Feint halves the whole defense target (skill and modifiers) before the cap.
  - A Ram against STR 20+ still rolls the attacker, then the card says it stands firm.
  - Dodge in a halving state is a quarter against any missile (high-velocity no further).
  - Chain attacks are not counted (the player keeps the limit of 3).
  - Rapid fire is a box per shot and does not know a bow.
  - Pinned Down keeps its old rules and adds to a body state.
  - Entangle is a Close Combat test against Dodge.
  - A lost turn is said in chat, not skipped.
  - Not automated by decision: two weapons (+10 Block), cover, shooting past a figure (-30), long and short actions.
  - Open: the nets are still weapons; every hit should wear armor (still 50 % for a wearing hit).
- Challenges: a game past its maximum drops the later invited players; a GM (the active one only) is invited for tokens no player owns; any user may play several characters, seen by a game macro as one `userId` in several participants.
- Gendered effects: the action entry "Splash with shit" names an effect of a world compendium (`Compendium.world.effects`) that the system does not ship; the alcohol states, hangovers, potion poisoning, the two animal combat poisonings, Outnumbered and the two wound effects are named by no item, action or table (put on by hand). A card line "{target} {effect}." expects effect names with their verb; older names ("Freshly shaved") read "Max Freshly shaved." until renamed.
- Container fill: the Containers tab (`containerLoad` in rules/inventory.mjs, sums `totalWeight`, strict `>`) and the Gear tab, chest view and tooltip (`containerFill`, sums `ownWeight`, `> capacity + 1e-9`) compute "how full" differently and can show different numbers. Unifying them changes displayed numbers.
- Toxicity: consuming adds the toxicity (a Vitality change) into the longest effect it puts on the consumer (`addToxicity`, helpers/consume.mjs); Synchronize children of that library effect takes it out again on a character that still has it. Making toxicity an effect of its own would fix it and changes what consuming puts on.
- Calendar: events have no categories (holidays cannot be marked; the owner is to choose them); an event lasts one day; years start at 1.
- A shop/trap content proposal: the weights, prices and parts of the library traps are proposals (the six newer ones date from 2026-12-17; Drát se zvonci and Prkno s hřeby too); the tiers of the library traps are the owner's to set (docs/TRAPS.md).
- Hand-built macros: scripts/macros/awareness.js, passive-awareness.js and request-roll.js build the system's test card by hand (the classes `testCard()` in helpers/chat.mjs makes); awareness.js and passive-awareness.js also write the cap 95 in instead of `CONFIG.SCARMARK.ESL_CAP` (request-roll.js reads it). A pasted Script macro cannot import a module, so removing the copy needs a `game.scarmark` entry point, an addition to the persisted contract.
- Patrols, to do: GM traps ignored by guards, player traps seen only on a perception roll, paths made of dots, guards passing each other (docs/PATROLS.md "To do").

## Risks

- helpers/combat/gm-update.mjs `handleUpdateCombatItem` (a GM query) checks only the item type, not who asked or whether they own the item: any connected player can set `system.broken` or `system.quality` on any weapon or armor and the wear of any armor's locations; `quality` is truncated to an integer but not clamped. Deliberately deferred by the owner.
- Combat card payloads are read from `data-*` attributes and trusted; a client can edit them in devtools before clicking. The GM handlers trust a client's disarm roll like other queries.
- Armor on and off: armor a macro adds to an existing actor starts off; only Put on refuses a second piece of a layer, so armor that was on already, and armor a macro creates as worn, can still double up.
- Dropping a light: the light macros delete or take the item after the GM answered the `dropLight` query; a failure in between leaves both the token and the item.
- Movable chests (`chestTake`, helpers/chests.mjs) check that the player can open the chest and that it has a token on some scene, not that the scene is one the player can see.
- Outcomes: a single action that waits for a test, dragged to another Actions tab or saved to a compendium on its own, loses its test (the panel says "After a test that is gone"); copying a whole entry keeps the chain. The cards that follow an injury (unconscious, the Shock Roll request) are still their own messages after the card of the run. A roll table result is read from `name`, `text` or `description` (the field names changed between Foundry versions).
- Name check of library effects runs in a client hook that reads the indexes Foundry keeps: two GMs saving the same new name at the same moment could make two. An effect in the world may have any name; one with a library effect's name is a child of it for Synchronize children.
- An older consumable without actions copies its ongoing effects onto the consumer directly (`applyOwnEffects`, helpers/consume.mjs), so "of your choice" and item effects are not asked there; only immediate effects and every action go through `applyEffect`.
- Foundry applies a multiply, at least or set to a `system.mods.*` key with no accumulator (`condition`, `burden`, `skill.<name>`) in its own way; the derived chain does not depend on it (`derivedStatOf` reads the changes), but a macro reading the accumulator may see Foundry's value.
- helpers/statuses.mjs builds its effect changes with the numeric `mode: 2`, the consume code (helpers/consume.mjs) with `type: "add"`: use one builder.
- foundry/settings.mjs `weightUnitsPerKg` returns 2 on any error (a bare `catch`), so a real error on a converted world would silently halve the load numbers.
- helpers/combat/strike.mjs uses `Math.random()` directly for the strike location and armor wear (rules take the number as a parameter), so neither shows in chat.
- Schema ranges: data/item-armor.mjs `quality` and `originalQuality` have no min or max (`armorEffective` in rules/item-mods.mjs clamps at 0); `locationType` and the coverage `type` accept any string; data/actor-character.mjs `dob.day` and `dob.year` are free strings and `dob.month` choices lack "".
- foundry/calendar.mjs replaces a protected core method (`_decomposeTimeYears`): check it with each Foundry version.
- Scene darkness: only the active scene and the scene the active GM views get the new darkness; a player sent to a third scene sees its old darkness until the GM views it or time changes while it is active.
- Change actions: the stat of a change row is a plain grouped roll-down, not the search menu of the effect sheet.
- The `actions` compendium ships library entries (a pack cannot be written outside Foundry); an entry whose actions name an effect that lives on one item (the "This item" group) does not carry that effect to another item. The Actions panel stores uuids of compendium entries; a rebuilt compendium is found again by the remembered name (flag `entryNames`), only for alter and remove actions.
- The compendiums `armor-effects` and `weapon-effects` hold the alterations and ship without any: make your own alterations in Foundry. A weapon has no original durability, so Repair on a weapon only clears the broken flag (a shield's wear is not given back).
- system.json: there is no `primaryTokenAttribute` or `secondaryTokenAttribute`.
- tests/golden/compendium-actors-sample.json: 17 cases were patched by hand with `"move": 0` in `expected.mods` (the real-data capture was not possible); redo with the gitignored tests/golden/local/data/: `npm run golden -- --capture compendium-actors --local --force`, then tests/tools/select-compendium-sample.mjs.
- No CI workflow: checks (`npm test`, `npm run lint`, `npm run check:cycles`) run only when somebody runs them. Nothing tests the CSS beyond the README list; the scripts are only compiled (tests/scripts.test.mjs), never run.

## Text and data

- Czech texts of the compendiums still use English game terms in places (Vitality, Unarmed Combat, Dodge ...).
- Every script in scripts/imports (only the wound migration is left) and scripts/tools writes its text in code, so it is English on purpose (evidence per area in docs/archive/LOCALIZATION-AUDIT.md); tests/lang.test.mjs scans only scripts/macros. templates/, module/ and the other world macros hold no user-facing text; injury and location names in config/ are the English fallback of `SCARMARK.InjuryName` and `SCARMARK.LocationName`.
- Values that are still literals or hand-copied lists are marked "hardcoded" or "DUPLICATED" in docs/RULES_INDEX.md.
- lang/en.json and cs.json tell users to make their own tables.
