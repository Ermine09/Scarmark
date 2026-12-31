# Changelog 1.0 to 1.3

Archive of the 1.0.x to 1.3.x entries. Current changes: [CHANGELOG.md](../../CHANGELOG.md).

## 1.3.1-beta - 2026-11-28

### Armor tab: layer colors, GM roll-downs, order

- A part of the figure is tinted in the accent color as deep as the number of layers that still protect it (layers 1-5 and natural armor, two pieces on one layer count once, a destroyed piece not; config/ui.mjs MANNEQUIN_SHADES 0, 0.3, 0.48, 0.66, 0.8 for 0 to 4 or more layers, view/armor-view.mjs partShade). The red to green colors of the first try are gone (owner: back to the one tint).
- Under the figure: All / Vše, Blunt / Drtivé, Edged / Sečné, Piercing / Bodné, Fire / Ohnivé. With an aspect picked, a part is tinted by the location's protection against it (full at MANNEQUIN_PROTECTION_FULL 12, 0 not tinted), its number is in the accent color in every box and the name under the pointer has the number ("Hrudník: 10"). The pick stays while the sheet is open (sheet._armorAspect).
- The box columns are as wide as the widest box head (name, B E P F, ODL) and equal (1fr of a max-content grid; a piece row adds nothing to the width, a long piece name ends in an ellipsis); the figure between them is as tall as the columns (sheets/armor-doll.mjs sets --armor-figure-width, its area has contain: size) and the doll is centered.
- The boxes have no trash icon.
  - At the top of the box the GM (only) has two roll-downs: Add hit location offers the locations the actor does not have yet (rules/locations.mjs missingLocations) and creates one named and filled as a default location (helpers/actor-setup.mjs armorLocationItem, shared with defaultArmorLocationItems); Delete hit location lists the actor's locations and deletes the one picked after a question (new SCARMARK.ArmorTab.deleteLocation, .deleteConfirm).
  - The old Add link with its compendium menu and the action addArmorLocation are gone, and so is the unused SCARMARK.ArmorLocation.new.
- The boxes run head, right shoulder, chest, arm, hand, hip, thigh, shin on the left and neck, left shoulder, arm, hand, belly, hip, thigh, shin on the right: the hand is above the hip (view/armor-view.mjs FIGURE_SLOTS).
- Czech: the belly is "Břich" (and "Břich zvířete"); locations already on actors keep their stored names.
- Armor sheet: the mannequin takes 2/5 of the Locations box and the covered locations 3/5 (the picture keeps its proportions); the sheet opens 880 px high.

### Header, skill rows and combat tests

- A character's nature and gender are two roll-downs under the race in the header, without titles (the blank choice reads Nature / Nátura and person / osoba, muted); the Profile tab no longer has them. Only the character sheet offers them.
- Header: Fatigue is typed right there (the stored value; the Combat tab no longer has the field); the condition line is "Condition and endurance" / "Čilost a výdrž" (the maximum Condition is the Endurance). Pointing at the Wound Level lists the injuries (severity, Wound Level, heavy bleeding); pointing at Burden shows the load against the capacity, the kg to put down for the next lighter Burden (rules/derived.mjs loadToShed) or the room left before one, and the rule line. view/item-tooltip.mjs skillTooltip, woundsTooltip, burdenTooltip; helpers/item-tooltip.mjs lets a source sit among the controls of a row (`inControls`).
- Skill rows (Skills, Combat, Esoterics tabs) have 14 px room on both sides, and the rows are indented one more step (24 px, --sm-skill-indent) under their unchanged header: the name starts and the (i) ends that far in, inside the cells, so the columns still line up with the header. The (i) shows the skill's attributes, sunsign bonuses and description as a tooltip and is no longer clicked (the info window is gone); an old skill item's (i) still opens its sheet, where its effects live.
- Combat tab: the statistics box is "Combat tests" / "Zkoušky boje" with only the five tests, spread evenly; Fatigue, Load and Endurance are gone from it (prepareCombat no longer builds `load`, `loadOverMax` and `endurance`). The render snapshots of the actor sheets were captured again. Not tried in Foundry.

### Armor mannequin

- The figure of the Armor tab is the wooden mannequin (artwork/mannequin/: the figure and one picture per part, from the owner's armor-location-picker 3), drawn on a canvas by the new sheets/mannequin.mjs: a part is red as deep as the pieces that still protect it, a part the actor has no hit location for is dark.
  - The lines from the boxes are measured from where the boxes really are (sheets/armor-doll.mjs), so the boxes no longer have one fixed height: the two boxes of a row stand side by side (a grid of eight rows) and are as high as their pieces need.
  - Pointing at a box marks the box, its line and its part; pointing at a part names it and marks its box.
  - The old SVG figure and the 32 hover rules of armor.css are gone; armorDoll no longer returns its unused `shade` map (each box has its `shade`).
- Readability of the boxes: a piece per row (the layer named on its first piece, so two pieces on one layer are two rows, no longer squeezed into one), the durability column stands under its ODL/DUR title and is no longer cut off (no spin buttons, 34 px), the four protection numbers are compact figures of one width so the location name keeps its room, the rows are in the sheet's small text instead of the smallest one.
- The armor sheet's Locations box has the mannequin left of the list: a click on a part covers it or takes it off (rules/locations.mjs toggleCoverage: a new entry has no wear; taking one side off a both-sides entry keeps the other side and its wear), pointing names the part and marks its row, and the other way round.
  - It shows the parts the wearer has (every part in the Items directory; none for armor on an animal, view/armor-view.mjs coverageFigure).
  - The arm is the upper arm and the hand the forearm with the hand (owner's decision).
  - The roll-down stays for every location, also the creature ones.
  - New SCARMARK.Armor.figureHint.
  - The sheet opens 720 px high.
- The pictures load once per client and one hit map is made from them (view/mannequin.mjs mannequinMap: the pixel goes to the first part of MANNEQUIN_SLOTS that has it), so a sheet that renders again draws at once. tests/mannequin.test.mjs. The render snapshots of the armor part and of the armor sheet were captured again for this change. Seen in headless Chrome (dark and light theme, hover, missing locations), not yet in Foundry.

### Male and female forms

- A character has a gender (new stored field `gender`: blank = not chosen, `female`, `male`; Czech "holka krev a mlíko" and "kluk jak buk"), a roll-down right of Povaha on the Profile tab; the two stay together as one phrase when the row wraps. The Povaha roll-down shows the form of the gender (Pragmatická / Pragmatický); with no gender the plain form as before.
- A "send message" action can hold a male and a female form in its one text, "{character} upadl|{character} upadla" (new action field `messageForms`, the box with the venus-mars icon right of the text; offered in a Czech interface, config/vocab.mjs GENDERED_LANGUAGES, or when already ticked).
  - The chat says the form of the character's gender; not chosen, and an NPC or creature, get the male form.
  - Without the box a | is plain text. rules/actions.mjs genderForm, fillMessage.
  - Region behaviors use the same actions.
  - Not tried in Foundry.

### Combat helper

- Tactics are a column of the combat helper, right of the maneuvers (helpers/tactics.mjs registers it): a click uses the tactic for the attacker, asking the amount in a small dialog when the tactic has amounts (new SCARMARK.CombatHelper.tacticAmount); Cover goes on the helper's target; a tactic without a rule of its own only says in the chat that it is used. The Show tactics window stays as it was.
- A column can keep the helper open (registerCombatColumn `keepOpen`): the maneuvers and the tactics do, so the helper stays open while and after one runs. Attacks and artifacts still close it.
- After OK in the Artifact/Rune Use dialog opened from the helper, an artifact weapon goes straight to its attack dialog with that weapon chosen; artifactRuneUse hands back the item it used. Not tried in Foundry.

### Armor tab and header

- The Armor tab follows the Combat tab: the hit locations and the armor list are each a titled box (combat-section; new title SCARMARK.ArmorTab.locations), the Add hit location link sits in the box like the Add links of the tables.
  - A location lists only the layers that hold a piece ("None" when none does), so a box no longer shows five empty rows, and the fifth layer is no longer cut off.
  - The box names are in the sheet font, the durability is a quiet field that shows its frame when pointed at or typed in, and the list names the locations of a piece separated by commas instead of check-box icons. view/armor-view.mjs gives a box `hasLayers`.
  - The render snapshots of the armor part were captured again for this change.
- The header: Condition and Vitality have room between them (css/actor/header.css).

### Forced outcomes

- A new kind of effect change: a roll that always succeeds or always fails, whatever the dice say ("Always succeeds: Stealth Test", Czech "Vždy uspěje").
  - Offered for every scope of the roll modifiers (every roll, every attribute or skill test, attack, defense and each defense, stun, fumble, stumble, shock, mend, spell, invocation, psionic), every attribute test and every skill test; the stat menu has a group per outcome.
  - The row has no value (it stores 1) and offers only add, like a roll modifier.
- The dice are still rolled. A failure forced to succeed is an ordinary success and a success forced to fail an ordinary failure; a critical of the forced side stays critical. An always-succeeds and an always-fails effect on the same roll cancel out. When the effect turned the roll its card says so under the outcome: "Rolled 98, but Mara succeeds because of Blessing." (SCARMARK.ForcedOutcome).
- Every d100 roll now passes who rolls and what the roll is to rollD100 (helpers/dice/shared.mjs), which reads the effects (rules/roll-mods.mjs forcedOutcome, forceLevel); tests/roll-mods.test.mjs fails on a roll that does not. New keys `system.rollMods.always.<success|failure>.<scope>` (persisted contract). Not tried in Foundry.

## 1.3.0-beta - 2026-11-28

The effects rework of the cleanup line (scarmark-cleanup-2026-11-27) and the character sheet rework of 1.2.1 to 1.2.6 (czech-version 351c118: Esoterics tab, Armor tab with wear per location, fixed skills, languages, computed Vitality, armor tiers) together. Merged three-way from where the two lines parted (the hardcoded skill list of 2026-11-27, before the effects rework). Not tried in Foundry.

### Merge (2026-11-28)

- Code that only one line changed is taken from that line; the compendiums are those of 1.2.6 (the cleanup line changed none), whole per pack.
- Skills follow 1.2.4 to 1.2.6 (fixed skills, languages, Vitality from the Skill Base); listKeyOf, ownedSkillKeys and skillKeyByName are gone with it, nothing of the effects rework used them.
- Code review after the merge: an effect "of your choice" on a language now changes the language the player picked (it changed every language: a picked language gave the key of Language - Other; rules/names.mjs itemNames answers to a language's own stored key); removed what nothing used (duplicateEffectNames and duplicateNames, the export of changeEffectType, newSkills and libraryEffectEntries); a doc comment of weaponAsl was in front of dodgeEsl.
- Joined by hand: the rules barrel (armor wear and the item modifiers of the effects rework), the imports of actor-context.mjs, the lang files (the setting Lock movement out of turn next to the Armor tab texts), docs/AGENTS.md.

### System compendiums migrated (2026-11-28)

- The three macros of the effects rework were run on the system compendiums first (migrate-effect-packs.js, migrate-change-actions.js, create-library-content.js, in that order, Apply), with a stand-in for Foundry over the compendiums unpacked by the Foundry CLI; a second run of each changes nothing.
  - The system now ships with: Character effects (45: the two Outnumbered effects, the perfumes, fear, panic, Spirit Shock, narcotic, grooming, meal and trap states), Weapon effects (7: Sharpened, Repair weapon, the five blade poisons), Armor effects (1: Repair armor), Regions (6 saved traps), 15 new action entries (27 in all), two new trap items (Drát se zvonci, Prkno s hřeby), actions on 19 existing items (gear, services, alchemy), effects attached to 34 results of six tables.
  - The "Repair" alteration of armor and of weapons had the same name, which the one-name rule refuses: they are "Repair armor" and "Repair weapon" now (found by their alteration flag, not by name).
  - The older compendiums Effects, Weapon alterations and Armor alterations are left as they were (the alter action still reads them); delete them once worlds are migrated. 50 drinks, tobacco and other consumables keep their own effect with no action: consuming an item without actions puts its effects on, as before.
  - Gear effects and Wound effects stay empty.
- Then the other one-shot macros that still had work in the system compendiums, in this order, Apply: create-armor-tiers.js (the tiers were already there from the live game: 394 pieces renamed to the names of today, "Běžný plátový kyrys" -> "Plátový kyrys", "Kvalitní lamelový kyrys" -> "Lamelový kyrys výborný"; 11 home-made pieces left), remove-spells.js (147 spell items, 7 empty folders), fix-khrom-invocations.js (4 invocations of Khrom), reduce-skills.js (the two transferring copies of "Smelling very nice" on Luxusní parfém: owning it gave +PRE twice, for good; its Used action puts the library effect on), migrate-toxicity.js (177 consumables got the Toxicity of their name, the same Vitality change left 42 effects: consuming costs the same), migrate-consumable-actions.js (50 older consumables got a "consumed: add effect" action; migrate-change-actions.js then moved 8 of their effects to Character effects; the others only carry the duration the Toxicity goes into and stay on the item), migrate-skill-categories.js (the old category keys of 8 effects - Sepsis, Black Death, hangovers - merged into one "skill" change, so they no longer count three times). A second run of every macro finds nothing to do.
- Not run: migrate-armor-coverage.js (written before the wear per location: it would drop coverage[].wear; old armor is converted when it loads), and it now refuses to run on 1.2.3 or later. assign-keys.js, remove-boots.js, reweigh-plate-arms.js, set-armor-original-durability.js and update-natural-weapons-blunt.js had nothing to do. The NPC import macros and the translation macro make world content and were not run.
- A world: scripts/imports/run-world-migrations.js runs the nine migration macros on the world's own items, actors, tokens and world compendiums in a safe order, from the installed system folder, with one Report only / Apply choice for all (it replaces run-effects-setup.js). create-library-content.js is not needed in a world. Tried with the stand-in: on the compendiums as they were it gives the same result as the macros run one by one; a second run finds nothing.

### Looting armor (2026-11-28)

- Looting a body lists its armor too (config/loot.mjs LOOT_ITEM_TYPES); natural armor stays, as natural weapons do. A piece taken keeps its wear per location and lands carried, so it is worn at once like any armor put on a sheet; put it in a container to carry it unworn. demo-looting.js lists the leather cap now.

### While carried (2026-11-28)

- A new trigger of the add-effect action, "While carried" (Czech "Když je neseno"; gear, weapons, missiles, armor and containers): while the item is carried (it and every container above it, as the load counts it) its character has the library effect, without its duration; when the item is dropped, given away, deleted or put in a container that is not carried the effect goes, and it comes back when the item is carried again.
  - The effect of a carried action is marked with the new flag carriedBy.
  - Nothing is asked: an effect "of your choice" is put on as it is. config/actions.mjs ACTION_TRIGGER_CARRIED, rules/actions.mjs carriedEffectChanges, helpers/actions/effects.mjs syncCarriedEffects, foundry/action-hooks.mjs.
  - Not tried in Foundry.

### Armor tier names (2026-11-28)

- scripts/imports/create-armor-tiers.js names the tiers anew: the common piece keeps its name ("Kyrys se šorcem", "Plate Helmet"), the Czech tier word goes after the name and agrees with it ("Kyrys se šorcem výborný", "Kroužková zbroj mistrovská", "Kožené chrániče výborné"; was "Kvalitní ...", "Mistrovský ..."), English stays "Fine ...", "Masterwork ...".
  - A run renames what an older run named "Běžný ...", "Kvalitní ...", "Mistrovský ..." or "Common ..." (the compendium and every copy), the rest of the piece unchanged.
  - Tried with a stand-in for Foundry; not run in Foundry.

### Effects rework (2026-11-27, from the cleanup line)

- Items have actions, not effects for others.
  - What lingers on a character is a library effect, put on by an "add effect" action when the trigger fires (consumed, used, inspected, placed, taken ...).
  - A new action kind "change" (the default of a new action) rewrites numbers once and holds its rows itself: about the character, a skill or an attribute of the player's choice, or a piece of gear, a weapon, an armor piece or a wound the player picks; one row per change (stat, add / multiply / set, number); nothing stays behind. rules/change-action.mjs, sheets/actions/change-rows.mjs, the action editor.
- Five system effect compendiums, one per kind: Character effects, Gear effects, Weapon effects, Armor effects, Wound effects (constants.mjs EFFECT_PACKS). Save to compendium offers every effect compendium of the system and the world (a locked one is unlocked for the write), the one of the effect's kind first, or a new compendium (refused when one of that name exists). The alter action reads Weapon and Armor effects next to the older alteration compendiums.
- One name, one library effect: an effect name is unique across every effect compendium. Creating or renaming an effect in a compendium to a name already there is refused (foundry/effect-names.mjs); saving an effect whose name is taken offers only to overwrite that entry. rules/effect-names.mjs, helpers/effect-names.mjs.
- Load from compendium (a button on every effect row, next to Save): the library effect of the same name, shown as its tooltip, and on Yes this effect becomes the same (a running countdown stays). helpers/load-from-compendium.mjs.
- Synchronize children of a library effect makes every effect of that name in the world the same, also the ones on characters (by name, since names are unique; a running countdown stays); it refuses a name another library effect has.
- An action compendium entry can hold several actions, a bundle such as "Full bath" (is freshly shaved, is combed, smells nice): its sheet is an Actions panel. The Add of an Actions panel copies all of them, and Update from library / Synchronize children also add an action the entry gained after it was copied (rules/library-sync.mjs missingEntryActions).
- The card line of an added effect and of an alteration is "{target} {effect}.": an effect is named with its verb ("is freshly shaved", "has a new haircut"), so the card reads "Max is freshly shaved." Older names read oddly until renamed.
- An "add effect" action uses the library effect by its uuid: the item no longer keeps a copy of it (materializeActionEffects is gone).
- An effect changes only what it sits on.
  - On an item the effect sheet offers only the item's own kind (gear: gear, missile and container; weapon; armor; wound: an injury); a trait and an injury may also hold a character effect that passes to the owner.
  - On an actor only the character; a library effect any kind.
  - The Add of the Effects tab of an item with actions makes a blank effect of the item at once (no library); an "add effect" action offers the effect library and uses the library effect by its uuid (the item no longer keeps a copy; materializeActionEffects is gone).
  - An older effect stays as it was and keeps its type. config/actions.mjs EFFECT_TYPE_OF_ITEM, TRANSFER_ITEM_TYPES.
- scripts/imports/migrate-effect-packs.js (run first): lists the names more than one effect compendium entry has, copies Effects, Weapon alterations and Armor alterations into the new compendiums and points every reference (actions, librarySource, improvedBy, onHitEffect, origin) at the copies; the old compendiums can then be deleted. scripts/imports/migrate-change-actions.js (run second): an older "add effect" action that sends its item's own lingering effect names a library effect instead (the same one of that name, or a new entry of Character effects), an immediate one becomes a change action, a kept copy of a library effect is pointed back at it; the item loses the effect. On-hit poisons, "owned" actions, a name a different library effect has and effects no action names are left and listed. game.scarmark.changeActionFromEffect and changeConversionProblem do the conversion.
- Every effect type, ongoing and immediate, takes set (=X), add (+=X) and multiply (*=X); an ongoing character effect also at least and at most. Whole-number stats are rounded, weight and value are not. rules/item-mods.mjs applyItemMods.
- New stats: the weight and value of every piece of gear, weapon and armor (the load and the container capacity use them); the Wound Level and Heavy Bleeding of a wound; the Condition and the Burden of a character (new effect keys system.mods.condition and system.mods.burden), and Endurance (max Condition), Move and a skill's ESL now also take multiply and set (rules/derived.mjs derivedStatOf). New roll modifiers for one defense: dodge, block, riposte, counterstrike.
- "Of your choice": a skill, a skill test, an attribute or an attribute test the player picks (a dialog like the one of the alter action) when an action puts the effect on a character. An item effect (gear, weapon, armor, wound) that an action puts on a character goes on the item the player picks, one unit split off a stack. rules/effect-picks.mjs, helpers/effect-picks.mjs.
- scripts/imports/create-library-content.js (run third) fills the compendiums: fear, panic, Spirit Shock and narcotic effects attached to their table results, grooming and inn effects, trap states, blade poisons, action entries (Full bath, fear and panic tests, bandage, coat a blade ...), saved regions for the traps, two new traps, and actions for existing items (razor, comb, soap, bandage, traps, bath, laundry, meals, blade poisons, smoke bomb). The list and where each number comes from: docs/LIBRARY_CONTENT.md. A new system compendium "regions".
- Maneuvers are decided by the system: the attacker rolls; a failed attempt says so and ends; otherwise the target picks a resisting roll or gives in, the result card shows both rolls and who won (the attacker needs a success and a higher level; the same level is the defender's), and a win puts the result on the target at once: Grapple: Grappled, Pin: Pinned down, Push: pushed back (a Stumble test on a critical success), Ram and Trip: Prone, Entangle: Entangled (Blinded too on a critical success). Fixed: Push had no STR resist, Pin two identical buttons, Trip a second attack card, Entangle no roll; the target no longer puts the status on itself. rules/maneuvers.mjs maneuverWinner, config/maneuvers.mjs.
- Statuses do what they say: Prone and Entangled halve Move, Grappled and Pinned down make it 0 (config/statuses.mjs STATUS_MOVE); Grappled takes Dodge away, Pinned down every defense but Ignore (the attack card leaves the buttons out, the defense dialog refuses them; STATUS_REFUSED_DEFENSES); Stunned and the effects flagged loseAction (the fear and panic results that "lose your action") make the chat say the turn is lost when it comes (the GM moves on).
- Tactics in play: the tactics window has a Use button (with the amount where the rule has one) for Rapid attack, Rapid fire, Two-weapon combat, Defensive stance, Aimed fire, Catch breath and Cover: a one-round effect on the selected token (Cover on the target, until removed), Fatigue rewritten once for Catch breath and Rapid attack. Feint and Aimed attack stay rules of the attack.
- A wound whose Heavy Bleeding an effect stopped no longer gains Wound Levels every 5 rounds.
- The Block dialog says what blocking with a body location does: "Block with armor (the body location it covers)", in Czech "Vykrýti částí zbroje (místem zásahu)".
- Code review (2026-11-27): one name key for the whole system (rules/library-sync.mjs nameKey also folds dashes; helpers/packs.mjs normalizeName is it); one status name lookup (helpers/statuses.mjs statusName), one Dodge ESL lookup (helpers/combat/lookup.mjs dodgeEsl), one unlock-write-lock (helpers/packs.mjs writeUnlocked); the magic missile shots and cost are one rule (rules/combat.mjs magicMissileShots, magicMissileCost; a Class of 0 now costs 1, as the Combat tab already counted); the combat helper counts an item as carried as the load does (every container above it carried; rules/combat-helper.mjs isCarried, which looked one level up only, is gone); a location key is checked with Object.hasOwn ("constructor" is no location); a failing Save or Load on an actor's effect row is logged; module/helpers/skill-cache.mjs (nothing imported it) is gone.
- In a running combat a player can move a token of that combat only on its own turn (a GM always can; tokens outside the fight move freely). World setting "Lock movement out of turn", on by default. foundry/turn-movement.mjs, rules/turn-movement.mjs.
- Not tried in Foundry: the change action editor, the effect sheet, the pick dialogs, save and load, the name check, sync by name, bundles, the two migration macros and the effects on items need the manual check in docs/SMOKE_TEST.md (5b).

## 1.2.6-beta - 2026-11-28

Not tried in Foundry.

### Changed

- Swindle has the Zodiac Sign bonuses of Pickpocketing (Libra, Virgo, Leo, +2 each). The descriptions of the two no longer overlap: Pickpocketing takes from others, Swindle cheats at play and hides or swaps what you hold.
- Duplicates removed: the Faith Points column of the religion rows (Faith Points stay in the statistics block of the Esoterics tab) and the Dodge box of the Combat statistics (Dodge is rolled in the combat skills).
- An actor sheet opens on the Skills tab (Vlohy & Um).

## 1.2.5-beta - 2026-11-28

Fifth step of the character sheet rework: the Skills tab. Not tried in Foundry.

### Changed

- Vitality (Czech: Tuhý kořínek, was Svěžest) is computed: Skill Base x 5, no longer typed. It left the Skills tab for the sheet header, under the Condition: ESL / full value (percent) with a bar; a click rolls it. It stays a skill for toxicity, effects and tests. A level an actor had stored is no longer read.
- The general skills are fixed: every actor with skills has Stealth, Physician, Alchemy, Animal Handling (Krocení zvěře), Handicraft, Lockpicking, Pickpocketing, Literacy (Čtení a psaní; INT, INT, PER), and the new Swindle (Švindl; DEX, AGL, PER; no Zodiac Sign bonus), at level 0 until changed; they cannot be added or removed.
- The attribute cards now sit above the list on the Skills tab. The Czech tab labels are Nátura (Profile) and Vlohy & Um (Skills).
- Languages are a block of their own under the general skills. Add asks for the name; an actor has any number of them, can rename them, and the GM can delete them. New stored field `label` on the entries of system.skills. An effect that names Language - Other applies to every language.

### Fixed in review

- Vitality is computed even when the actor still has an old Vitality skill item with effects of its own (the header line would have been missing).
- sync-armor-durability.js with "Repair to full" left the wear of single locations.

## 1.2.4-beta - 2026-11-28

Fourth step of the character sheet rework: combat skills. Not tried in Foundry.

### Changed

- The combat skills moved from the Skills tab to the Combat tab, under the statistics.
  - All seven (Close Combat, Dodge, Initiative, Ranged Combat, Unarmed Combat, Arcane Combat, Riding) are fixed: every actor with skills has them, creatures and animals too, at level 0 until changed; they cannot be added or removed.
  - An old skill item of one of them (one with its own effects) is still the one that counts while the actor stores nothing for that skill; this holds for the fixed Arcane skills too.
- Czech names: Boj zbraní (was Zápas zbraní), Boj beze zbraně (was Holý zápas), Odhodlanost (was Pohotovost), Boj čarovnou zbraní (new, Arcane Combat), also where the interface names these skills elsewhere; the Czech description of Arcane Combat is the owner's. The grapple maneuver Zápas is unchanged.

## 1.2.3-beta - 2026-11-28

Third step of the character sheet rework: armor. Not tried in Foundry. With the owner's approval, the expected armor update of five golden strike cases is now the per-location write (system.coverage instead of system.quality); nothing else in the fixtures changed.

### Added

- A new Armor tab between Combat and Esoterics (Character, NPC, Creature, Animal), after the sketch of Max: a figure with a line to a box per hit location; each box shows the protection (B E P F), the five layers with the piece on each and its durability at that location, which can be typed; the figure is shaded by the number of pieces that protect a part, and pointing at a box marks its part.
  - Below, the list of the actor's armor: protection, first durability and the covered places, destroyed ones ticked and struck through.
  - Locations the figure has no place for (animals, tails) are boxes without a line; an animal has no figure.

### Changed (rule, owner 2026-11-28)

- Armor wears per location. A piece keeps its durability and every coverage entry counts what that location has lost (new stored field coverage[].wear, 0 on old data, so nothing changes until the next wear). A blow wears the struck location only; at 0 the piece stops protecting there and still protects its other places. Left and right wear apart. This replaces the one durability per piece of 2026-11-21. Wear chance and which piece wears are unchanged.
- Repair makes every location of the piece new. The durability cell of the Gear tab and the tooltip show the weakest location; typing in the cell sets the whole piece and clears the wear. The GM relay of combat may change the wear of the stored locations (nothing else of the coverage).
- The table of hit locations (with its Add link) left the Combat tab for the Armor tab.

### Armor tiers (data, no code change)

- New one-shot macro scripts/imports/create-armor-tiers.js (Report only, then Apply; owner 2026-11-28): lower durability for all worn armor, and the tiers Common, Fine and Masterwork as separate items (Cuir bouilli, Lamellar, Brigandine, Mail, Plate three tiers; Leather two; Cloth, Padded, Quilted, Fur one), named in the item ("Běžný kyrys se šorcem").
  - DUR per location: Cloth 1, Padded 2, Quilted 3 (hardened 4), Fur 2, Leather 2/3, Cuir bouilli 3/4/5, Lamellar 4/5/7, Brigandine 4/6/8, Mail 5/7/9, Plate 6/8/10; price 1x, 2x, 4x of the old one.
  - Owned copies become Common with their damage kept in proportion per location; renamed pieces are reported and left.
  - It marks items with flags.scarmark.armorTier and armorBase.
  - Tried on a copy of the pack with a stand-in for Foundry (99 -> 205 items, a second run changes nothing); not run in Foundry.

### Known

- The macro fix-armor-durability-everywhere.js writes the piece's durability only (it does not repair); sync-armor-durability.js gives back the wear of every location too when "Repair to full" is ticked.
- On the armor sheet the Durability field is what an unworn location has; typing there does not give back the wear of single locations.

## 1.2.2-beta - 2026-11-27

Second step of the character sheet rework. Not tried in Foundry.

### Changed

- The Esoterics tab has four sections: the statistics, Magic, Faith and invocations (with the blocks Religion and Religious invocations), Psionic talents.
- Magic: the seven Arcane skills are fixed. Every actor with skills has them (at level 0 until changed), in the order Perception, Influence, Alteration, Vitality, Warding, Entropy, Elements; they cannot be added or removed. Arcane: Elements is new (WIL, SPI, INT; Zodiac Sign bonuses as the other six); an old "Arcane" skill item now gives its level to it too.
- New Czech names and descriptions of the Arcane skills (Čáry: Zření skrytého, Mámení mysli, Přetváření věcí, Vláda nad živým, Hrazení, Zmar, Vláda nad živly). The English description of Alteration no longer claims fire, ice and wind.
- The Add button of the invocations offers the common ones (religion "All") and those of the actor's religion skills; without a religion it asks to choose one first. A creature or animal has no religion block.
- Artifacts and runes both pay their Class from Spirit Capacity. The Will Capacity field left the Combat tab; the Recharge macro restores Spirit Capacity only, after a confirmation. The stored field resources.willCapacity stays, unread. The two macros and their JSON exports say so.
- New one-shot macro scripts/imports/fix-khrom-invocations.js (Report only, then Apply): in the Invocations compendium three invocations of Khrom name no religion and one says "Paganism: Krom", so the new Add button would not offer them. Not run yet.

## 1.2.1-beta - 2026-11-27

First step of the character sheet rework. Not tried in Foundry.

### Changed

- The Esoterics skills (the six Arcane skills and the religions) moved from the Skills tab to the Esoterics tab, right under the statistics block, with the same row, rolls and Add menu. The Skills tab keeps Skill and Combat. One partial draws a skill category on both tabs (templates/actor/partials/skill-category.hbs).

### Removed

- The Spells section of the Esoterics tab with its Add menu and the Cast link: magic is free magic (Arcane 2.0), rolled as a test of an Arcane skill. The "spell" item type, its sheet, its data and the cast calculation stay, so saved worlds and compendiums still load (the golden spell cases still pin it). Invocations and psionic talents are unchanged; magic missiles and Arcane gear are unchanged.
- New one-shot macro scripts/imports/remove-spells.js (Report only, then Apply): deletes every spell item from the compendiums, the world, actors and unlinked tokens, and the compendium folders this leaves empty; Apply downloads a JSON backup first. Not run yet.

### Docs

- Not yet described elsewhere, found in this change: the skills are a hardcoded list (module/config/skills.mjs) and an actor stores only system.skills.

## 1.2.0-beta - 2026-11-26

The lean line (looting, piles, traps, region behaviors, movable chests, the 2026-11-25 bug list) with the localization line 1.1.1 to 1.1.15 and the searchable Add menus of 1.1.16 brought in. Merged three-way from their common ancestor (lean commit 2683718, Outcomes); where both lines changed the same lines they were joined by hand. Not tried in Foundry.

### Skills as a hardcoded list (2026-11-27)

- Skills are no longer items: the game's skills are the list in module/config/skills.mjs and an actor stores only its level, Faith Points and notes per skill (system.skills). The Skills tab adds a skill from the list (+ Add), edits the level, Faith Points and notes in the row, and shows the attributes, Zodiac Sign bonuses and description in an info window; only a GM removes a skill.
- The old skill items of a world are moved to the list once, by the active GM at ready (setting skillsMigrated; game.scarmark.migrateSkills runs it again), and when an actor is created or an old skill item is dropped onto one.
  - The old "Arcane" gives its level to every Arcane school the actor has none of.
  - An item the list does not know, or one with Active Effects of its own, stays as an old item marked "(old)"; the GMs get a whispered report.
- The system pack scarmark.skills is gone; the NPC import macros give their skills by name and the Request roll, Demo characters and Demo effect types macros read the stored skills. scripts/imports/new-arcane-skills.js (1.0.60) moved to scripts/imports/legacy/.
- The name of an actor in the combat cards and in say() sentences is bold ochre (helpers/chat.mjs actorName, cardText).

### Added

- Everything of 1.1.1 to 1.1.15 below: lang/cs.json as the Czech interface with the same keys as en.json, the Czech terms, stable item keys (rules/names.mjs, flags.scarmark.key, scripts/imports/assign-keys.js), the translation macro, the localized world macros with their version guard, and the checks that keep text out of the code (tests/lang-guard.test.mjs, macro-compat.test.mjs, lang-scan, lang-sync).
- The compendiums of 1.1.15: translated into Czech by the translation macro (the English originals in flags.world.smCsOriginal) and the co-author's new entries (193 gear items, 6 skills, 19 tables). The lean line had not changed any compendium.
- Searchable Add menus (from 1.1.16): every + Add has a search field (every word, case and accents ignored, arrows, Enter), the blank entry ("Blank skill", "Blank effect" ...) first and always shown, "Nothing found" for no match.
  - The Add buttons of the item lists offer the compendium items of their type (and category, and rune or not; the Skills button leaves out the skills the character has) grouped by compendium; with nothing to offer the blank item is added at once.
  - The Effects tab of an item offers the effect library. module/view/add-menu.mjs, module/helpers/item-library.mjs, libraryGroups in module/helpers/packs.mjs, tests/add-menu.test.mjs.

- The stat of a change in the effect sheet is picked from the searchable menu of the Add buttons, not from a long roll-down: click the stat (or press Enter, Space or an arrow key on it), type to filter, the current stat is marked. The roll-down stays in the form, so the sheet saves and redraws as before. The menu is one function now (sheets/effect-menu.mjs openSearchMenu), also under openAddMenu.
- Tooltips on the effects and actions of an item: hover an effect on the Effects tab of an item sheet, or an action on any Actions panel, and a box says what it is.
  - An effect: ongoing or immediate and what it is about, what it changes with the numbers ("+5", "set 15"), how long it lasts, switched off and one-at-a-time badges, its description.
  - An action: its kind, when it is set off and on whom, what it does (the effect with what it changes, the test, the message, the injury with its Wound Level, the roll table or macro by name, a trap's shape and what sets it off), badges for one that is switched off or names nothing yet. view/item-tooltip.mjs effectTooltip and actionTooltip, helpers/item-tooltip.mjs.

- A Take button, a hand icon in front of the name of every item row on the sheet of a container actor (a chest, a pile of dropped items, a stash), in the style of the other row controls and well away from Delete: the item, with what it holds, moves into the character of the selected token, or into your own character when none is selected; its "taken" actions then run.
  - A pile that is empty after it goes away.
  - GM side: helpers/piles.mjs containerTake (query containerTake).

- A container can be stored in a container once: a pouch in a backpack (the pouch keeps what it holds), but no purse in that pouch.
  - The rule is one pure function (rules/inventory.mjs canStoreInto, CONTAINER_NEST_LEVELS in config/items.mjs) used by the transfer between actors and chests, drag and drop, the Store dialog, the "In container" select of an item sheet, and a preUpdateItem hook, so no path can nest deeper.
  - A container moves with everything inside it, at any depth; one that holds a container is put at the top level instead.
  - The weight and the capacity of a container count what is in the containers inside it, and an item counts as carried only when every container above it is carried.
  - Unpack on a container that is stored in another one takes it out of that one.

- "On" of an action now has four choices: self, the selected token(s) (one or several, as many as are selected), the tokens within a number of tiles of the token of the one who acts (that token included; the number is a box next to it, `range`, default 3), and every token on the scene.
  - A new stored field `range` on actions (additive).
  - Someone with no token on the scene has no range; the user is told when nobody is reached. config/actions.mjs ACTION_TARGET_RANGE, ACTION_TARGET_SCENE; rules/actions.mjs withinTiles; helpers/actions/shared.mjs.
- The text of a "send message" action can use `{item}`, the name of the item or container actor that has the action, as well as `{character}` (rules/actions.mjs fillMessage).

- Effects and actions on the results of a roll table: a button in the header of a table's sheet ("Effects and actions of the results") opens a window with every result of the table, each with a roll-down of the effect library and the action library; attach as many as you like, or none.
  - When a "roll table" action draws a result that has some, they are put on the one who rolls, in the same chat card: an effect as "add effect on self", an action entry with its own actions (each keeps its own "On", so an attached action can still reach the selected tokens, the tokens in range or the scene).
  - Stored in a flag of the table result (`flags.scarmark.attached`). rules/table-attachments.mjs, helpers/table-attachments.mjs, sheets/table-attachments.mjs, foundry/table-hooks.mjs.

- Saved regions are items of their own type, "Region" (data/item-region.mjs), kept in a world compendium of items named "regions" (made the first time one is saved).
  - A "Save to compendium" button next to "Update region" in the dialog of a region (and the same in the header of that dialog) saves the whole region: every shape (in pixels, with the size of a grid square they were drawn on, so the sheet can say "circle, 2 squares across"), its colour and look, and every behavior.
  - A behavior of the system (the "step" behavior) becomes real fields (when, for whom, how often, pause) with its own Actions panel; a behavior of any other type is kept exactly as it was.
  - A region with the same name asks whether to overwrite it.
  - The item has a sheet of its own that shows all of that and edits everything except the shapes: "Edit the region" on the sheet puts a working copy on the scene (in the middle of the view) with the dialog of a region open, and "Save to compendium" there writes it back into the same item without asking and removes the copy.
  - A region item cannot be put on an actor.
  - A new action kind, "place a saved region", picks one from a roll-down; the region is made with its middle on the token of what was placed (a dropped item or container actor), of a chest that is opened (once), or of the one who acts (used).
  - New stored field `regionEntry` on actions. rules/regions.mjs, data/item-region.mjs, sheets/item-region-sheet.mjs, view/region-sheet-view.mjs, helpers/regions.mjs, helpers/actions/regions.mjs, foundry/region-config-hooks.mjs.
- Dropping an item on the map, reworked: whatever is dropped - from a character, or by a GM from the sidebar or a compendium (a copy) - becomes a container actor with the item inside, on the grid square.
  - An item with "placed" actions always gets a container of its own (nothing joins it, and it joins no pile); its placed actions are copied to the container, and every saved region among them is made around its token; the container remembers its regions and they go when it goes (deleteActor).
  - A container actor may now have "placed on the map" actions as well as "inspected" ones (offered "send a message" and "place a saved region"; "inspected" offers the saved region as well: when a chest is opened a region is made around its own token, once), and they are set off whenever it is put on the map: dragged from the sidebar (a message is said, a saved region is made around its token; the regions go when its last token goes) or made by dropping an item (the copied actions run, messages too).
  - A container with only its placed actions left and no items is removed like an empty pile.
  - The old kind "create region (trap)" (a trap with its own shape and settings) is retired: it is no longer offered in any list, and one that is already stored still runs and is placed from an inventory only; prepare a container actor with "place a saved region" instead, and drag it from the sidebar onto the map; an item with only a placed message no longer stays in the inventory but is dropped.


### Changed

- Czech wording: Dějestrůjce (was Dějostrůjce), Pevnost těla (Stamina), Postřeh (was Vnímání), Zběhlost (was Specializace), Čilost for Condition (was Svěžest), "Utrpět újmu", "{actor} požívá {item}", Vrávorání, and in the defense choice "Nuž, obránče, jak se uchráníš?" with Přijmout ránu, Kryt and Úskok. The Czech name of the skill Vitality in the skills compendium is Svěžest now (was Životnost): a skill of that name already on a character keeps its old name until it is renamed.
- The test card of a skill has its own title (SCARMARK.TestTitleSkill): English "Lockpicking Test", Czech "Páčení zámků - obstojíš?"; an attribute test says "Prokaž Hbitost".
- The title of a test card is one language key with the name in it (SCARMARK.TestTitle), so a language can put the words in its own order: English stays "Agility Test", Czech now says "Prokaž Hbitost" instead of "Hbitost Zkouška".
- A consumed item offers the kinds add effect, remove effect, roll test, apply injury, roll table, run macro and send message; "alter item" and the trap kinds (create region ...) are no longer offered there, and one that is already stored no longer runs on consuming.
- The missile has a "Bodkin" box in its Missile section (it was "Armor-piercing" in the GM's key box). It is the same stored flag, so nothing saved changes, and everybody who may edit the missile sees it. The key box keeps "Armor-piercing" for weapons.
- Add and Delete controls, and the save to compendium link (GM only), are hidden from somebody who may not change the document; the grid cell stays. The Containers Add says "Add", the Effects tab of an actor has a title.
- The lean GM macros add-to-tokens.js, know-trap.js and push-world-compendium.js take their text from the lang files (SCARMARK.AddToTokens, KnowTrap, PushCompendium) with the version guard; demo-traps.js has the guard for the one key it reads. Every demo-*.js and the demo tools (install-demo-macros, delete-all-demos, diagnose-double-click) stay English, as the four demos of 1.1.15 did (docs/LOCALIZATION-AUDIT.md F-E2).
- The text check parses a world macro as the body of an async function, as Foundry runs it, so a top-level `return` (diagnose-double-click.js) no longer breaks it.
- cs.json: the lean keys added with their English text (lang:sync), the key SCARMARK.Effect.pickStat dropped (the lean line removed it from en.json).
- Render snapshots recaptured for the Add and Delete changes (checked line by line).
- The demos were checked against the code and rewritten for a GM who has not seen the system (docs/DEMOS.md is the new guide).
  - Every demo has the same short header (what it shows, what it needs, what Create makes, what Remove deletes) and a numbered checklist where each step ends with "Expected:".
  - Wrong facts were fixed (card order, labels quoted from the interface, sizes of trap regions, the Perception cap of 95, the count of library copies, who sees the Carriable box).
  - "Remove demo" no longer needs a selected character or an open scene, finds its items by a flag instead of a name (the demos used to delete each other's "Demo claws" and "Demo backpack"), reaches unlinked tokens, clears the Unconscious status the thorn wound caused, and counts only what was really deleted.
  - The installer replaces old demo macros only after the new ones were made, and neither tool touches a macro or actor of yours called "Demolition". delete-all-demos.js shows what it will delete before it asks, also deletes world items, and locks the packs again. demo-movable-chest.js is now demo-carriable-chest.js, "looting a corpse" is "looting a body" as the interface says, and diagnose-double-click.js is labelled a developer diagnostic.

### Known

- tests/chat-actor-names.test.mjs fails: it came with 1.1.15 for a feature 1.1.15 never built (actor names in bold in every chat card, helpers/chat.mjs actorName). Left as it was.
- Not carried over from the 1.1.17 and 1.1.18 work of the other folder: automatic item effects without the transfer box, the Used targets range, Region and scene, place region as an action, message variables, consume changes, effects in tables, one level of nested containers, Take on every chest item, items to chests on the map. The lean line has its own piles, movable chests, Placed and Taken triggers and traps for part of this.

## Lean line, unreleased (2026-11-24 to 2026-11-25)

Looting, piles, traps, region behaviors, movable chests, demos and the 2026-11-25 bug list, on top of 1.1.0-beta and Outcomes.

### Added (bug list 2026-11-25)

- No blank choice in the roll-downs of actions and in the stat roll-down of the effect sheet: the first option shows as chosen and is written into the action (`settleActions`); "Nothing to choose from" shows when a list is empty.
- Whoever sets a placed trap off gets the effect "Knows the trap" afterwards (helpers/region-triggers.mjs learnTrap).
- A unique effect that is refused says so in the chat: "<character> used <item>. But <target> already has the effect <effect>."
- Weapon box "Natural" (system.natural), next to Shield and Broken. Skills, natural weapons and natural armor can only be moved or deleted by a GM (rules/loot.mjs isProtectedItem), and are never on a loot list.
- GM macro add-to-tokens.js (game.scarmark.applyToTokens): a library effect on, or an action entry run as, every selected token or every token on the scene.
- Region "stopped on" and "passed through" are also read from the whole move with its segments (event tokenMove, rules/region-actions.mjs moveStopsInside, movePassesThrough); the single events stay as a second way in and a repeat within 1.5 s is ignored.
- The Movable box of a chest actor is called Carriable (the stored field is still `system.movable`).
- Demo macros grouped in subfolders of "Demos" by the "Group:" line of their header; new demo-characters.js.

### Changed (bug list 2026-11-25)

- The triggers "disarm attempt" and "owned" and the kind "disarm the trap" are retired: no longer offered (an action that has one keeps it; opening a trap marker no longer runs a disarm attempt; an item's own effect with the transfer box ticked does what "owned" did). Config `retired: true`.

### Fixed (bug list 2026-11-25)

- Dropping a protected item (a natural weapon, natural armor) as a GM made a pile that listed nothing, so the pile was removed as empty and the item was deleted with it; it is now refused (helpers/piles.mjs dropItem).
- Taking the last item from a pile could still fail after the item had moved: removing the emptied pile's last token made the cleanup hook delete the pile actor at the same moment (helpers/piles.mjs removePile is now quiet, foundry/drop-hooks.mjs onTokenDeleted leaves a quiet actor alone).
- The last item of a pile could not be taken, and every pile action said "a GM must be online": the cleanup hook deleted the emptied pile under the running take (helpers/piles.mjs whileQuiet). A GM that fails now says so ("The GM's client could not do this") instead of "must be online".

### Added

- A placed marker can now be placed again: drag its own actor (the folder "Placeables") onto a scene and it moves there, tearing down its old region and token first. The marker's own actions now carry the full recipe needed for this (what placed it, what a token sets off and what going off does, and the disarm attempt), not only the disarm attempt as before A trap already marked spent (TRAP_AFTER_SPENT, after it went off once) stays spent across the move; a plain item name is used throughout (chat cards, the "(disarmed)" rename), not the marker's own display name.
- Auto-cleanup for a pile or a placeable actor: one left with no items, actions or effects is deleted on its own; one whose last token is removed from the map is deleted too (a placeable instead keeps the actor as a reusable template and only loses its placement). No more relying on the one GM-mediated flow that happened to touch it to notice.
- New action kind "show the token" (showToken), offered on a trap's region and sprung triggers: on, for example, a successful Perception test, it reveals the marker's token through the GM. Foundry has no per-player hidden state for one token, so this shows it to every connected player at once, not only the one whose test passed; the kind's own hint says so. New GM query `showToken`.
- A character effect can now alter Move directly: `system.mods.move` (never below 0), alongside the attributes-only way of doing it before (boosting AGL, which also changes AGL-based tests). See `rules/derived.mjs` moveOf, `data/base-actor-schema.mjs` buildMods.
- The demo macros and their Macros/Actors folder moved from "Scarmark demos" to "Demos"; a GM working in a "Technical" folder of their own is no longer sharing space with the demos. Macros already installed under the old name stay there until removed and reinstalled.
- "When: Placed on the map" (a trap's "create region") is now offered on every droppable item type (weapon, missile, armor, container), not only gear: config/actions.mjs ACTION_TRIGGER_PLACED now lists DROP_ITEM_TYPES. Nothing else about traps changed; a gear item works exactly as before.
- "Synchronize children": an action compendium entry's own sheet, and the sheet of an effect that lives in a compendium, have a new link next to the header that updates every copy of that one entry in the world, wherever it is, the same way "Update from library" does, without having to open one of the copies first. See `syncChildrenOf`, `reportFor` in `module/helpers/library-sync.mjs`, the sheets `item-action-sheet.mjs` and `effect-sheet.mjs`.
- Saving an action or an effect to a compendium (the floppy disk) now checks whether that compendium already has an entry of the same name. If it does, it asks: overwrite it (the existing entry's own id is kept, so every copy already made from it stays linked, and they are all updated to match at once) or save as a new, separate entry as before. See `findByName`, `askOverwrite` in `module/helpers/save-to-compendium.mjs`.
- The item tooltip (Gear tab, Containers tab, chest list) now has an Effects section (the item's own enabled effects, by name) and an Actions section (its enabled, named actions that fire on their own, with their trigger: Used, Consumed, ...; an action chained after a test's outcome is that test's business and never shows on its own). Nothing new to show, no new section. See `module/view/item-tooltip.mjs`, `module/helpers/item-tooltip.mjs`.
- `scripts/macros/push-world-compendium.js` (GM): copies what a world compendium holds (actions, effects, armor-alterations, weapon-alterations, tables, ...) into the matching system compendium, by name, never a duplicate on a repeat run; see docs/AGENTS.md, "Packs", for this and the one-at-a-time drag alternative.
- Demo macros for every feature since 1.1.0, written from how the features work now (GM, "Create demo" / "Remove demo", a whispered message says what to try and what needs a real player login; none has been run in Foundry yet): `demo-characters.js` (test actors, the group tools), `demo-item-actions.js` (the action card, kinds, uses, tooltip), `demo-alter-stacks.js` (alter on stacks, used-up items, protected items), `demo-outcomes.js` (a two-level chain of actions that wait for a test), `demo-effect-types.js` (effect types, roll modifiers, Move), `demo-traps.js`, `demo-region-when.js`, `demo-looting.js`, `demo-dropped-items.js`, `demo-movable-chest.js` and `demo-library-sync.js`. `install-demo-macros.js` makes a world macro of every `demo-*.js` in the Macros folder "Demos" (one subfolder per Group line) from the system's own files, `delete-all-demos.js` removes every leftover named "Demo...".
- Movable chests: a container actor (chest, stash) has a new box "Movable" (the GM ticks it in the sheet header).
  - A player who can open a movable chest gets a Take button: the chest becomes a container item in the inventory of their own character (or the first one they own), named and pictured like the chest, with what the chest held inside it; a container the chest held lies beside it with its own contents, because a container cannot go into a container.
  - The chest and its tokens leave the map.
  - The GM's client does the moves, so a failure leaves nothing lost or doubled.
  - New actor field `system.movable`; new query `chestTake`.
  - See `module/helpers/chests.mjs`.

- Trigger "Taken from the map": an item can have actions that run when somebody picks it up from a pile on the map (a gear item, weapon, missile weapon, armor or container). They run as the character that took it, in one card ("<character> took <item>"): add an effect, a test, a message, an injury, a table, a macro. See `module/helpers/taken.mjs`.

- Dropped items: any carried object (gear, weapons, missile weapons, armor, containers) dragged from an inventory onto the map becomes a token of its own, a pile, without any module for piles: a container actor in the Actors folder "Dropped items" with a token on the grid square, the whole stack, a container with its contents.
  - An item dropped on a square that has a pile joins it, and a pile of several things shows as a bag.
  - A player's double click on a pile opens the loot window with everything listed and Take at once (the GM moves it, so two players cannot both get it); a GM's double click opens the sheet.
  - An emptied pile goes away.
  - A trap (an item with a "create region" action) is placed as before.
  - The double click no longer knows Item Piles.
  - Looting a corpse now asks "Loot <name>?" first.
  - See `module/helpers/piles.mjs`, `module/helpers/loot-client.mjs`, `module/sheets/loot-window.mjs`.

- Region behaviors: four choices of when it is set off instead of two.
  - Stepped on (the move goes into the region, whatever the token does next; the old Crossed), Stopped on (the move ends inside), Passed through (in and out again in the same move, without stopping inside) and Stepped off (the move comes out of the region).
  - Behaviors and actions saved before keep working: the stored values `crossed` and `stopped` are unchanged, and old behaviors get the new `tokenMoveOut` event added when they load.
  - New config `REGION_PASSED_THROUGH`; the pass through is followed in `module/helpers/region-triggers.mjs`.
- Looting: a double click on a token whose Condition is used up, by a player who does not own it, opens a loot window instead of attacking it.
  - The GM does the lock and every transfer through the queries `lootStart`, `lootTake` and `lootEnd` (the player never owns the body): the first player to ask holds the body, the lock (`flags.scarmark.lootLock`) runs out 120 s after the last thing done with it, a second player is told "Somebody is already looting this body".
  - The first search takes 10 s and the items (gear, weapons, missile weapons, containers on the body itself) show up one by one; taking one takes 3 s and moves it, with a container's contents, into the picked character of the player.
  - A GM's double click and the double click on one's own character open the sheet as before.
  - See `module/helpers/loot-client.mjs`, `module/helpers/loot-gm.mjs`, `module/sheets/loot-window.mjs`, `module/rules/loot.mjs`.

- Traps: a gear item with "when Placed on the map: create region (trap)" is a trap.
  - Drag it from the inventory onto the map and it is placed through the GM: a hidden marker token (the actor "<item> (trap)" in the Actors folder "Placed traps", holding the item) on the grid square, and a Region around it (circle or square, 1 to 20 squares, crossed or stopped, who, pause).
  - The trap's actions go onto the region: "A token sets off the region" (for example Notice the trap (PER), on a failure set it off, on a success Dodge, ...) and "The trap goes off" (the harm, written once); the new kind "set the trap off" runs them on the one who set it off, in the same card, once per run, or goes off harmlessly (a dodge).
  - After it goes off the trap stays armed, is spent (the GM unticks Spent to re-arm it) or is removed.
  - Opening the revealed marker is a "Disarm attempt (trap)" for a player (for example a DEX test: success disarm the trap, critical failure set it off); "disarm the trap" removes the region and leaves the marker with the item.
  - The one who placed it gets the effect "Knows the trap: <item>" and the trap ignores them; the GM macro `scripts/macros/know-trap.js` (game.scarmark.knowTrap) gives it to the ones who spotted it.
  - The card of placing is whispered to the GMs and the one who placed it.
  - The GM macro `scripts/macros/demo-traps.js` makes a demo bear trap.
  - New action fields `regionShape`, `regionSize`, `regionWhen`, `regionWho`, `regionAfter`, `regionPause`, `harmless`; new region behavior field `after`; new flags `trap` and `knowsTrap`; new GM queries `placeTrap`, `disarmTrap`, `removeTrap`.
  - See `module/helpers/traps.mjs`, `module/rules/traps.mjs`, `module/helpers/actions/traps.mjs`.

- Outcomes: an action can wait for the outcome of a test of the same item, chest or region behavior.
  - Pick "When: After a test", then the test ("test:") and the outcome ("is:" critical success, success, failure, critical failure, any success or any failure).
  - Right after that test is rolled, the actions that wait for its outcome are done, in the order of the list, as part of the same use and in the same chat card, indented under the roll; an outcome nothing waits for only shows in the card.
  - A test that waits can be waited for in turn ("on a critical failure: roll Grit; on a failed Grit: ..."), at most 20 tests deep; deeper ones are left out and the card says so.
  - Such an action acts for the trigger of its test (Used, Consumed, Inspected, the region): the same verb, the same "on", the same kinds (a region runs no macros).
  - The "test:" roll-down never offers an action that waits for this one, so a chain cannot go round in a ring, and the Actions tab lists a chain as a tree with "After <test>: <outcome>" in the When column, or why an action never runs.
  - Hovering the card of a run with a chain shows each action and what came of it.
  - A copy of an action compendium entry, and Update from library, keep a chain linked to the copy of its test.
  - New action fields `outcomeOf` and `outcome`, new trigger value `outcome`.
  - See `module/rules/pipeline.mjs` and `module/helpers/actions/pipeline.mjs`.
  - The GM macro `scripts/macros/demo-outcomes.js` puts a demo poppy draught with a two-level chain on a character.

- Update from library also replaces the items of characters: a gear item or a container is compared with its library item (the one it remembers when it was dragged from a compendium, or else the single gear item or container of the item compendiums with its name: premade characters have no such link, so they are matched by name, and Update records the link), and the report lists the ones that differ; two library items with the same name are listed and left alone, and so is an item whose name differs from its library item (a link only says where an item was copied from: a Pet Rock made into a Singing Stone is the character's own variation).
  - Update replaces the copy's name, icon, data, actions and effects with the library item's and keeps its quantity, its container and whether it is carried; an effect the copy has but the library item does not is left alone, and a missing library item is only listed.
  - Weapons, missiles and armor are not replaced (they carry durability and condition).
  - The same GM macro, `scripts/macros/update-from-library.js`, does it.
- Apply injury action: a new kind of action, "apply injury", puts an Injury item on the character that acts, or on a selected token when the action asks (the Used trigger), with the name, Wound Level (1 to 5), Heavy Bleeding, vital state (none, out, dying) and notes it is set to; the Mend Rate starts at 0 (MRN).
  - It is offered on Used, Consumed, Inspected and in a Region behavior (the character that steps in is injured).
  - The card says "<target> suffers <injury> (Wound Level 3, Severe, Heavy Bleeding)." and the Condition aftermath (a character at Condition 0 falls unconscious, a request for a Shock Roll) is checked after that card.
  - A target the user does not own is refused with a warning.
  - New action fields `injuryName`, `woundLevel`, `heavyBleeding`, `vital`, `injuryNotes`.
  - The combat Add Wound button and the action make injuries through the same `createInjury` (helpers/combat/wounds.mjs).
  - See `module/helpers/actions/injury.mjs`.
- Roll table action: a new kind of action, "roll table", rolls once on a table of the compendium "Scarmark Tables" (or of a world compendium of the same name; the world one wins on a name clash) when an item is used, consumed or inspected, when a weapon hits and in a Region behavior (not on Owned).
  - Foundry posts the result as it does for a table rolled by hand.
  - The action stores the table's uuid in the new field `rollTable` and finds the table again by its remembered name when a compendium was rebuilt.
  - See `module/helpers/actions/tables.mjs`, `module/helpers/roll-tables.mjs`.
- Roll modifiers: an effect change on `system.rollMods.<scope>` adds to the target of a roll without changing any stat (an attribute stays 12 when an effect gives +10 to its test).
  - Scopes: every roll, every attribute test, every skill test, one attribute, one skill, attack, defense, stun, fumble, stumble, shock, mend, spell, invocation and psionic rolls.
  - They stack, then the usual cap of 95 applies.
  - The effect picker has the groups "Rolls - ...", the type of such a change is always add, and the Changes column says "Roll: Dexterity Test".
  - Every d100 target adds `actorRollBonus` (rules/roll-mods.mjs); a test fails when a roll skips it.
  - The accumulators are `system.rollMods`, built like `system.mods`.
- Macro actions run after the Action Card is posted, and get it as `actionCard`: `await actionCard.appendText(text)` (escaped) and `await actionCard.appendHTML(html)` (as it is) add to the existing chat card without a second message, in the order called. The hook `scarmark.actionCardCreated` ({ message, actionCard, actor, item, trigger }) fires once the card is posted. Before, the macro ran first and the card came last. See `docs/MACRO_API.md`, `module/helpers/actions/action-card.mjs`, `module/view/action-card.mjs` `withAppended`. The existing macro arguments (`actor`, `speaker`, `item`) are unchanged.
- Update from library: a copy of an action compendium entry remembers its entry (`source` = the uuid of the entry, `sourceId` = the id of the action inside it; both new fields of every action, "" for an action made by hand).
  - The GM macro `scripts/macros/update-from-library.js` and the circular-arrows link in the header of an Actions panel show what would change, then make the copies identical to their parents again: actions are overwritten with the entry's action (keeping only their own id and link) and an item's copies of library effects are overwritten with the library effect (keeping their `transfer` and the flags the system manages).
  - A copy whose entry, library effect or action is gone is only listed.
  - "Link by name" links older copies that match exactly one entry by name and kind and changes nothing else about them.
  - See `module/rules/library-sync.mjs` and `module/helpers/library-sync.mjs`; `game.scarmark.updateFromLibrary` is the way in for macros.
- Update from library also refreshes the effects on characters: an effect put there from the library (the Add menu of the Effects tab) or dragged out of an effects compendium follows its library effect, a timed one keeps its running countdown (start, duration and expiry), and an effect that an item's action put on the character is left alone.
  - The Effects tab of items and characters has the circular-arrows link next to Add (GM), and the macro scans the characters' own effects.
  - See `effectParentOf` in `module/rules/library-sync.mjs`.
- tests/library-sync.test.mjs.
- A Save button (floppy disk) between the switch and the bin on every action row and every effect row (item sheets and the character Effects tab). It asks which compendium to save to. Actions default to `actions`; effects default to `weapon-alterations` on a weapon, `armor-alterations` on an armor piece and `effects` anywhere else. When the usual compendium does not exist in the world yet, the dialog offers to make it. See `module/helpers/save-to-compendium.mjs`.
- Item partials `item-basics`, `aspect-grid`, `skill-row` and `weapon-durability` (templates/item/partials/).
- tests/save-to-compendium.test.mjs.

### Changed

- Internal, no change for players (same chat cards, sheets, numbers and stored data; the golden, schema and render snapshots are unchanged): the kinds of action are listed once, with the function that does one action of each, in helpers/actions/kinds.mjs (ACTION_KIND_FUNCTIONS; the order of a run and the actions that wait for a test both read it, the nine loop-only `run...Actions` wrappers are gone); what only a GM may do goes through `gmDoes` and `gmAnswers` (helpers/gm-relay.mjs: placing, disarming and removing a trap, pausing the game), `askGM` and `askGMFor` are private to the relay; the double click on tokens is one shared hook, helpers/token-double-click.mjs `claimTokenDoubleClick`, which the combat helper uses (looting will claim corpses through it); the ready hook runs each of its steps on its own, so one that fails is reported and no longer skips the others (the effect expiry, the tooltips); unused exports and two wrong comments removed.

- A run of actions posts one chat card: "<actor> used <item>." once, then each result on its own line and the test blocks where they were rolled (before, each action posted its own card and all the test blocks sat in the first). A macro's `actionCard` is that card. A roll-table action puts the result into that card ("<table>: <result>.") with the dice of the draw, instead of Foundry's own table card.
- A run always runs its full course: an action that throws is logged in the console, the user is told which one failed, and the other actions still go (before, the error stopped the rest of the run).
- Internal: each kind of action has a function that does one action (`effectAction`, `testAction`, ...; helpers/actions/), the run notes everything in one ordered trace (helpers/actions/shared.mjs newRun, runOne) and the card is built from it (view/action-card.mjs runCardPieces). A remove-effect action counts as done once however many targets lost the effect. tests/schema/schemas.json was captured again for exactly the two new action fields.

- Item tooltip: one font size for the labels, table heads, badges and values (14px, the name 15px), a little wider (340px), and tighter in its padding and gaps (facts as "name value" pairs, the facts of an item in one block), limited uses show as "Uses left" in place of the Usable badge.
  - The effect sheet and the region behavior sheet use the quiet box titles and the label font of the item sheets, and the Trait sheet uses the same boxes as the other item sheets (Description editor, Notes box).
  - Layout only: the same fields are saved under the same names.
- Item sheets: the Skill, Psionic talent, Spell, Invocation, Armor location and Injury sheets (which also carries the poisonings and diseases) use the same look as Gear and Weapon: titled boxes (Skill, Attributes, Zodiac Sign Bonuses, Location, Hit Probability Weights, Wound ...) with the fields in rows, the Base value shown as a plain value instead of a large tile, no divider lines, and the Notes box that grows with its text.
  - A skill hides its description like a gear item does (the macro toggle-hidden-description.js shows it); the Psionic Description and Misfire, and the Spell and Invocation Description keep their editors.
  - Layout only: the same fields are saved under the same names.
- Internal, no change for players (same numbers, chat cards, sheets and stored data; the schema, render and golden snapshots are unchanged): one shared target for skill, attribute and Shock tests and one skill lookup by name (helpers/dice/shared.mjs `attributeTarget`, `skillTarget`, `shockRollTarget`, `testTitle`, `findSkillByName`; the Shock request card and the Shock button can no longer disagree); the sheet actions of the actor tabs are built with `rowAction` and `rowItemAction` (sheets/actions/item-rows.mjs) instead of one hand-written handler each; the item sheet base builds `containerOptions` for every item sheet; the data models use the shared `textField`, `htmlField`, `stackFields` and `ScarmarkActorData.baseSchema`; the data layer reads `weightUnitsPerKg` from foundry/settings.mjs instead of the whole CONFIG assembler; helpers/combat/constants.mjs is gone (`ALL_ASPECTS` lives in helpers/combat/lookup.mjs; its `IMPACT_SKILLS` Set was unused), as are the unused `SKILL_ATTRIBUTE_COUNT` and the unused CSS selectors `.checkbox-toggles` and `.artifact-class`. Lint now fails on an unused variable (`no-unused-vars` is an error).
- Removed the stray copies of source files inside packs/ (packs/CHANGELOG.md, packs/css, packs/docs, packs/lang, packs/module, packs/templates, packs/tests): nothing read them, and the compendium data is untouched. The finished content imports (`import-*.js`) moved from scripts/imports/ to scripts/imports/legacy/.
- scripts/macros/rest.json held a garbled dash in its header; it holds the same command as rest.js again, and tests/scripts.test.mjs checks that every macro export matches its script.

- Internal, no change for players: the stored fields of an action are listed once (`ACTION_DEFAULTS` in config/actions.mjs) and both the schema and a blank action come from it (a blank action had 4 fields fewer than the schema); the kinds of action that name a compendium entry are marked `entry: true` in `ACTION_KINDS` instead of a second list; the uses of an item moved to `rules/uses.mjs` and `helpers/item-uses.mjs`; the hooks of the items moved to `foundry/item-hooks.mjs`; `tests/scripts.test.mjs` compiles every macro. A roll modifier scope typed wrong in a roll is now caught by a test.
- Gear: the checkbox "One-use only" (`usedUp`) is replaced by a number, Uses left (`system.uses`): unlimited is shown as ∞ (stored as -1; type ∞, -1 or nothing to set it), otherwise the uses ONE item has left.
  - Using the item spends a use when the use did something, and the last use leaves the item with 0 uses and unticks Usable (it is not deleted).
  - Using one item of a stack of several takes it out of the stack with one use less (5 beers of 2 uses: 4 beers of 2 uses and 1 beer of 1 use; it joins a partly used one that already exists).
  - An old item with One-use only ticked loads as 1 use, one without as -1 (`migrateData`).
  - Saving Uses left as 0 unticks Usable in the same save, and using an item that has no uses left says so and unticks Usable again.
  - The item tooltip shows the uses left.
  - Consuming is unchanged (it still spends quantity).
  - See `spendUse` in helpers/item-uses.mjs and `afterUse` in rules/uses.mjs.
- The header of the Actions panel wraps the Add link and the Update link in one span for the GM (the markup is unchanged for everybody else, so the render snapshots stay as they were). A saved action starts without a parent link.
- The Details tab of gear, armor, weapon, missile and container items uses the same layout: In container | Quantity | Weight | Value on one row (a container: Quantity | Weight | Value | Capacity), the fields of the type, then the notes. The labels use the font of "Armor durability".
- Armor Protection is four columns in one row at every window size (it fell back to two rows of two in the default window). A weapon has the same section, named Impact.
- Gear: Consumable and Usable are side by side; Toxicity shows under Consumable and One-use only under Usable while their box is ticked. The description editor is no longer shown on the gear sheet (the stored field is untouched).
- Missile: Velocity | Durability | Aspect, then Skill | Specialization, then the range table, the magic checkbox and the notes. The weapon uses the same Skill | Specialization row.
- Weight and Value fields accept any decimal (step "any").
- Gear tab of a character: the armor DUR column is wider, so "current /original" stays on one line.
- The render snapshots of the actor Effects tab and of the gear, armor, weapon, missile and container item sheets were regenerated for this deliberate markup change, as was tests/schema/schemas.json.

### Fixed

- "Remove demo" of `demo-item-actions.js`, `demo-looting.js` and `demo-dropped-items.js` only checked the one character the demo was built on: a poisoned sparring target, a looted item, or a taken coin ending up on a DIFFERENT character (as the demos themselves ask you to try) was left behind. All three now check every character (`demo-movable-chest.js` already did).
- Dragging an inventory row to reorder it (the guiding line showed, nothing happened): a drop back onto the same place on the same actor, top level or the container it is already in, is now left to Foundry's own sort instead of being treated as a (no-op) move into a container. This affected every actor sheet and a chest's own sheet alike. See `module/sheets/inventory-drop.mjs` inventoryDestination.
- The Actions panel (an item's Actions tab, the region behavior sheet, the standalone action editor window, an action compendium entry) now uses the same label and row font as the rest of a sheet wherever it is embedded, instead of whatever size it happened to inherit from its container. See `css/item/actions.css`.
- An alter action (for example a whetstone's "Sharpen") picked from several identical, stacked weapons or armor pieces used to alter the whole stack as one: two knives, one "Sharpen", both sharpened. Picking a stack of more than one now splits exactly one unit off first and alters only that one; the rest of the stack is untouched. New `splitOneUnit` (module/helpers/inventory.mjs) and `splitOneQuantity` (module/rules/inventory.mjs), alongside the existing split-in-half of a double click.
- Movable chests: a take that failed part way left a half-filled container in the character's inventory while the chest kept the rest, so taking it again made a second container. Now what moved goes back into the chest and the new container is deleted (helpers/chests.mjs undoChestTake). A chest or token that cannot be removed after everything moved no longer turns the take into a failure.
- Looting: a lease that cannot be renewed after a take no longer reports the take as failed (the item had already moved).
- Update from library: a parent that cannot be read (a broken compendium, a bad uuid) is logged in the console instead of being taken silently for one that is gone (helpers/library-sync.mjs readParent).
- Docs: the persisted contract in docs/AGENTS.md lists the queries, flags, field, folder and region choices added since 1.1.0; docs/RULES_INDEX.md has rows for looting, dropped items, Taken and movable chests; docs/SMOKE_TEST.md has the manual checks (5b items 22 to 26); a `.gitignore` for node_modules, the LevelDB lock and log files of packs/ and tests/golden/local/.
- Placing a container-type item (a "create region" action on a chest or the like, now offered since the Placed trigger was widened) zeroed its quantity instead of removing it, since a container never stacks: it was left behind in the inventory at quantity 0 forever. Placing one now deletes it outright, the same as using up the last unit of a stackable item. See `module/helpers/actions/traps.mjs` createRegionAction.
- An alter action (Sharpen, Repair, ...) whose target item was deleted or merged away by someone else while its pick dialog was still open failed with a generic, unhelpful error instead of a clear refusal. See `module/helpers/actions/alter.mjs` alterAction.

- A dialog that opens while the focus is already inside it no longer logs the error "next.focus is not a function" (helpers/dialog-keyboard.mjs focusFirst).
- Zodiac Sign Bonuses on a skill and a psionic talent: the sign is wide and the bonus a narrow number (they were squashed and stretched), and the Add link is on the top line of the box, at the right of the title. The text of the Description and Misfire editors is left-aligned, and their formatting menu shows only while the editor has the focus.
- An item sheet always opens on its first tab (Properties); it no longer remembers the tab it was closed on.
- The system image of the Foundry setup screen: system.json declares `media` (type setup and cover) pointing at artwork/scene art/scarmark_landing page.png, so an update of the system no longer drops it. The world card image is the world's own `background` in world.json, not part of the system.
- Item sheet fonts: field labels, checkbox labels and inline fields (In container, Quantity, Weight, Value, Durability, Class, Toxicity, Uses left ...) share one small bold label font on every item sheet, the values in the fields share one size, and section titles (General, Usage, Magic, Armor ...) are small, muted and regular again, as before 1.1.0. The cause was a block that set legends and labels to 1rem bold. Styles only, no markup or stored data changed.
- An item of gear, weapon, missile or armor saved with quantity 0 on a character is now deleted: money stayed in the inventory with quantity 0 after a purchase, and the last missile stayed after the shot. `setItemQuantity` (helpers/inventory.mjs) lowers a quantity and deletes a stack that reaches 0, and the updateItem hook `removeUsedUpStack` catches the sheet, macros and actions. A container with quantity 0 is left alone (it does not stack).
- Possible fix, not yet confirmed in Foundry: an action added to one item appeared on every item of the same type that had no actions. The default of `actionsField()` was one shared array; it is now created per document (`initial: () => []`).

## 1.1.15-beta - 2026-11-26

### Changed

- The six GM utility macros take their text from the lang files too: Create alterations, Create Freshly shaved, Fix Armor Durability Everywhere, Sync Armor Durability, Toggle hidden description and Update from library (32 new keys; Update from library uses the SCARMARK.Sync group its own feature already owns).
  - They had been left English on the grounds that only a GM sees them, which is not a reason: the GM is a user.
  - The effects they create keep their English names, because those are written into the world as data.
- Every world macro that uses a lang key now checks `game.i18n.has()` first and, on a system too old to have its keys, says "This macro needs Scarmark x.y.z-beta or later. Update the system and reload the world (F5)." and stops.
  - Before this, pasting an updated macro into an older world could show a raw SCARMARK key.
  - That one sentence is the only text in a macro that is not a lang key, because it is what says the lang file is too old.
- The check for text written in the code now parses the source instead of searching it: espree for JavaScript, handlebars for the templates, both already devDependencies.
  - It judges a string by where it sits rather than by how many words it has, so it also catches a one-word button label ("Apply"), a dialog title, a multiline dialog body, a chat card line, an option label, and the attributes a user reads (placeholder, title, alt, aria-label, the value of a submit button).
  - It knows what not to read: console messages, thrown errors, comments, CSS class names, and the data a script writes into a document, including markup kept in a top-level constant such as an imported NPC description.
- docs/LOCALIZATION-AUDIT.md rewritten around what is actually localized and what is English on purpose, with the reason per area and the counts recalculated from the files.

### Added

- tests/lang-guard.test.mjs: fixtures in tests/fixtures/lang-guard/ written the wrong way round on purpose, so the text check can be seen to catch each kind of user-facing text and to leave alone what only looks like it (comments, identifiers, lookup names, imported NPC data, CSS classes, console diagnostics).
- tests/macro-compat.test.mjs: runs every guarded macro against a lang file that answers "no" and fails if one of them shows a raw key, forgets the guard, or does anything else.
- `node tests/tools/lang-scan.mjs` prints the findings of the text check without running the tests; `--shared` groups the texts that repeat across files.

### Notes

- scripts/imports/ (32 current scripts, 33 in legacy/, one .py generator) and the four demo-*.js macros stay English on purpose. They are one-shot migrations, content imports and a developer demonstration tool, not part of play; docs/LOCALIZATION-AUDIT.md F-E2 and F-E3 give the evidence, including that legacy/ migrates fields the data models no longer have and that 14 of its files are byte-identical copies of current scripts.

## 1.1.14-beta - 2026-11-26

### Changed

- Localization infrastructure. lang/cs.json now holds the same keys as lang/en.json, except the texts that are stored in a document (the name a new document gets, status names, Foundry's TYPES labels), which it must never translate.
  - A key whose Czech is not written yet carries the English text, so a player always reads a sentence and "not translated yet" can be told from "English on purpose".
  - No existing Czech text was changed. 150 keys that cs.json had been leaving out are in it now.
- The 11 world macros a player or GM runs take their text from the lang files: Rest, Recharge, Artifact/Rune Use, Awareness, Passive Awareness, Stun Check, Light Picker, Drop a Torch / Candle / Lantern and Request Roll (86 new keys under SCARMARK.Macro, Rest, Awareness, PassiveAwareness, StunCheck, LightPicker, DropLight and RequestRoll).
  - The three that post a test card now read the outcome words from the system's own SCARMARK.CombatAuto.level keys instead of each carrying a copy, and the field labels they spelled out (Modifier, Multiplier, Roll, Target, Test, Skill, Attribute) come from the keys the sheets already use.
  - Request Roll no longer keeps a second copy of its English text as a fallback.
  - The 10 GM maintenance and demo macros of scripts/macros and all of scripts/imports stay English on purpose, with the reason in docs/LOCALIZATION-AUDIT.md.
- tests/lang.test.mjs also reads scripts/macros, so a key only a macro uses counts as used, and it has three new checks: cs.json holds every key of en.json that is not a stored text, the HTML markup of a Czech text matches the English one, and a format call fills in exactly the placeholders its key asks for. The check that forbade a Czech value equal to the English one is gone: that is now the normal state of an untranslated key.

### Added

- A check that no user-facing text is written in the code: text a browser would show in templates/ and a literal handed to a toast or a chat line in module/ or a localized world macro. module/ and templates/ are clean, so it asserts zero, and a sentence put into a sheet or a dialog by a later change fails npm test. tests/support/lang-checks.mjs holds it and says what is left out on purpose (console messages, thrown errors, the English source values of module/config/ that lang keys fall back to, the GM macros).
- `npm run lang:sync` (tests/tools/lang-sync.mjs): reports what is out of step between en.json and cs.json, and with `--write` adds the missing Czech keys with the English source. tests/support/lang-rules.mjs holds the one copy of ENGLISH_ONLY and of reading a lang file.
- docs/LOCALIZATION-AUDIT.md: every user-facing text, whether Czech has it, and if not, why not, with the counts and the keys per finding. docs/LOCALIZATION-STYLE.md: the Czech words and the old-fashioned tone the interface uses, read out of cs.json. The word list moved there out of docs/AGENTS.md, which now points at it.

## 1.1.13-beta - 2026-11-26

### Changed

- Czech hit locations in older Czech words (Hlava, Šíje, Plec, Paže, Ruka, Hruď, Břicho, Bok, Stehno, Bérec, Trup ...). A side is shown after the place: "Paže (vlevo)". A new actor gets its location items named from the lang file (SCARMARK.LocationName); their side comes from the body plan.
- The translation macro renames hit location items and first stores the side of an old item that only had it in its name. Restore English leaves that side in place.

## 1.1.12-beta - 2026-11-26

### Changed

- Czech word for the damage "Aspect" = Ráz (the note of a wound and the weapon, missile and dialog labels).

## 1.1.11-beta - 2026-11-26

### Changed

- The wound a strike makes is named from the lang files (SCARMARK.InjuryName by aspect and Wound Level, SCARMARK.InjuryNote for its name, the severed limb and the note), so in Czech it is Czech: "Vážná sečná rána: <location>", amputation = Zmrzačení. The severities are Czech too. English is unchanged. Hit location names stay as the location items are named.

## 1.1.10-beta - 2026-11-26

### Changed

- Czech damage aspects: Blunt = Drtivé, Edge = Sečné, Piercing = Bodné, Fire = Živelné, also in the note an injury gets from a strike.

## 1.1.9-beta - 2026-11-26

### Changed

- Czech outcomes of a roll: critical success = Báječný zdar, success = Zdar, failure = Nezdar, critical failure = Trpký nezdar, in the interface and in the descriptions of the translation macro. Running Translate again brings an already translated world up to date.

## 1.1.8-beta - 2026-11-26

### Added

- Stable item keys: the system knows skills, shields and the like by a hidden key (item flag `flags.scarmark.key`), so they can be renamed freely.
  - An item without a key is keyed by its English original or its name, so unkeyed worlds work as before, and a reference stored with a name still finds the skill (compared as a slug).
  - New armor-piercing box (weapons, missiles) and polearm box (weapons); without them the name ("Bodkin") and the note ("polearm") decide.
  - The GM has a "Rules key" box under the note of a skill, weapon, missile, gear and container sheet.
  - See module/rules/names.mjs.
- The skill pickers (effect sheet, effect key picker, action tests, the religion and magic skill of invocations and spells) store keys and show names.
- GM macro scripts/imports/assign-keys.js: gives skills, shields and lights their keys, ticks the two boxes and turns skill references into keys (Report only, then Apply). Tried only on a copy of the compendium data with a stubbed Foundry.
- The macros Light Picker and Drop a Torch, Lantern and Candle find their items by key too.

## 1.1.7-beta - 2026-11-26

### Changed

- Czech interface terms of the players: Gear = Potřeby, weight = Tíže, total = Úhrnem, missile = Střelivo, Passive = Stálé, notes = Poznamenání, add = Vložiti, maneuvers = Hmaty a chvaty, tactics = Lsti a úskoky, close = Uzavříti, save and store = Zachovati, edit and alter = Pozměniti, remove = Odníti, and the buttons that launch an attack = Udeřiti. The two attack buttons have texts of their own (SCARMARK.CombatAuto.attackButton and rangeAttackButton), so the window titles and tooltips keep theirs; English is unchanged.

## 1.1.6-beta - 2026-11-26

### Changed

- Czech personalities: Dobroserská, Pragmatická, Prospěchářská, Úplatná, Zlotřilá.

## 1.1.1-beta to 1.1.5-beta - 2026-11-26

### Added

- Czech interface in lang/cs.json with the owner's and the players' terms (skills, attributes except Presence, personalities, wounds, effects, spells, invocations, psionic talents and so on; the list is in docs/AGENTS.md). Texts that are stored in a document (default names of new items and effects, status names, type labels, the damage aspect in injury notes) and the remaining game terms stay English. A test in tests/lang.test.mjs keeps the stored texts out of cs.json.
- GM macro scripts/imports/translate-descriptions-cs.js: translates the names of skills and items and the descriptions and notes of items, skills and effects into Czech, in a world and optionally in the compendiums (Report only, Translate, Restore English).
  - The English originals are kept in flags.world.smCsOriginal.
  - Running Translate again brings a world translated by an earlier version up to date.
  - Names the system or its macros look up stay English, "polearm" stays in weapon notes; Arcane, Currencies, actor names and biographies, journals and tables are left out.

### Changed

- Renamed skills and shields keep working: combat skills, Dodge, initiative, skill effects and roll modifiers, immediate skill effects, maneuvers, esoteric skills, the base skills of a new actor and the shields that may Block a missile also go by the English original on the item (new module/rules/names.mjs; COMBAT_SKILL_NAMES in config; mergedEntries entries carry rulesName). The dropdowns keep storing English values.

### Fixed

- The effect key picker showed the raw key "SCARMARK.EffectPicker.pickKey" as its first option: the text is back in lang/en.json.

## 1.1.0-beta - 2026-11-23

Item actions, effect types, action chat cards and region behaviors, brought over from the 1.1.x line. Armor keeps this version's single Durability per piece (no per-location condition).

- Item actions: the Actions tab lists the actions by name, with the on/off switch and the red delete bin on the right; a click on the name opens the window with "when:" and one roll-down per line.
  - A switched-off action stays in the list and does not fire (an owned action stops transferring its effect).
  - Every action has a name and an on/off switch.
  - Every weapon, missile, armor, gear, container, injury item and container actor has an Actions tab.
  - An action is "when <trigger> do <something>": the triggers are used, consumed, inspected, owned and hit; the kinds are add an effect, remove an effect, roll a test, alter an item (repair it, rewrite its values once, or put a modifier on it), send a message and run a macro.
  - Gear has Usable and One-use only toggles (Gear Details: Usable under Consumable, One-use only under Toxicity), and a usable item gets a Use button on the sheet.
  - The code is in `module/helpers/item-actions.mjs` and `module/helpers/actions/`, the panel in `module/sheets/actions/action-panel.mjs`.
- Actions listed like effects: the Actions tab (items, chests, region behaviors) lists each action by its name only, with the on/off switch and the bin; clicking the name opens a small window with the name and the lines of the action (`module/sheets/actions/action-editor.mjs`). An action row can be dragged onto another Actions tab, and an Action entry dragged from a compendium or the Items directory onto an Actions tab adds its action (`module/sheets/actions/action-drag.mjs`). The Add menu stays. New text: `SCARMARK.Action.unnamed`.
- Action entry sheet: opening a new entry shows its icon and name, then "when:" and the roll-downs of its one action (it is created with the entry).
  - The Actions tab, the Add link, the name field of the action, the switch and the bin are gone from it, and the entry no longer lists itself in an Add menu; the name of the entry is the name of the action copied onto an item.
  - The lines of an action moved into a shared partial (`templates/common/action-fields.hbs`).
- Action compendium: a new item type "Action" and a compendium "Actions" (`packs/actions`, created empty when the world loads).
  - An entry is a named list of actions, edited with the same Actions panel.
  - The Add link of the Actions panel opens a menu with a blank action and every entry of the system compendium and of a world compendium named `actions` (the world one wins a name clash); picking an entry copies its actions, with new ids, into the item.
  - With an empty compendium Add still adds a blank action at once.
  - An entry is not put on characters, and an entry's actions should name library effects, tests and macros (an effect that lives on one item cannot travel with it).
- Action chat cards: using, consuming or inspecting an item posts "<actor> used <item> on <target>. <result>", with the dice of the tests inside the card (`module/view/action-card.mjs`, `module/helpers/actions/cards.mjs`).
  - Every chat card is built from the shared card parts of `helpers/chat.mjs` (`cardHtml`, `cardLine`, `testBlock`, `cardBlock`, `cardButtons`, `cardPrompt`, `cardSep`, `speak`): the combat cards (attack, result, clash, strike, round) were moved onto them too, with the same markup, so all cards look and behave alike.
  - `docs/AGENTS.md` now starts with where to look first, which helper to reuse, how to keep the docs alive and how to work like a careful senior engineer; the root `CLAUDE.md` and `AGENTS.md` (publishing instructions) point to it, so an AI that is asked to change the code reads it first.
- Effect types: an effect is about a character, a weapon, an armor piece or a missile, and is ongoing or immediate (it rewrites the stored values once). An effect can be unique (the same effect cannot be added twice to the same item or actor), can carry a Poison on-hit test with charges, and has its own sheet (`module/sheets/effect-sheet.mjs`). Weapon and armor modifiers go in `system.effective`, which combat reads; for armor the modifiers change protection and the one Durability.
- World compendiums: a world compendium with the same name as a system one adds to it, and the effect library lists the effect compendiums of the world (`module/helpers/packs.mjs`).
  - The alter actions offer the effects of the new compendiums `armor-alterations` and `weapon-alterations` (created empty when the world loads; the macro `scripts/macros/create-alterations.js` adds starter alterations).
  - Repair puts an armor piece back to its original durability and clears the broken flag of a weapon (a natural weapon, quality 0, and a weapon that is not broken are refused).
  - The macro `scripts/macros/create-freshly-shaved.js` adds a starter effect, and `scripts/imports/migrate-consumable-actions.js` (report only, then apply) turns the old consumable effects into "consumed" actions.
- Block with a body location: a melee block without a weapon can name one of the defender's body locations; a blow the block turned aside lands there as an ordinary strike, so armor protection and wear are the ones of this version (one Durability per piece).
- Region behaviors: a new Region behavior "Watch your step" makes a token that crosses or stops in a Region set off actions as its own actor, for everyone or players only (`module/foundry/region-behaviors.mjs`).
- Docs: the old audits in `docs/archive/` are removed; `docs/RULES_INDEX.md`, `docs/SMOKE_TEST.md`, `docs/OPEN-FINDINGS.md` and `docs/AGENTS.md` cover the new code, and statements about a per-location armor condition were corrected (there is none). The open finding that `testBlock` put its title into HTML unescaped is gone (it escapes it). The comments and docs that named the removed key picker, a wrong number of effect keys or the old audits were corrected.
- Data: new field `actions` (each action: id, name, disabled, kind, test, alteration, message, effect, macro, on, targetItem, when) on the weapon, missile, armor, gear, container and injury items and on the container actor; new fields `usable` and `usedUp` on gear; new item type `action` (field `actions`) and compendium `actions`; new document type RegionBehavior `step`. The schema snapshot and the render snapshots were extended for exactly these.
- If the world still runs the old patch macros for the same things (SM_PATCHES), switch them off first, otherwise they act twice.

## 1.0.62-beta - 2026-11-22

- Gear tab, Armor table: the DUR column is an input. Type the current Armor Durability right in the row (the original durability follows it as "/10"); no need to open each armor item. -1 stays Natural armor. Render snapshots changed only for this cell.
- New macro `scripts/macros/sync-armor-durability.js` (GM, report then Apply): finds every armor piece in world Items, world Actors and unlinked-token Actors and makes Durability and Original durability consistent. A missing Original durability comes from the compendium source, else from the current Durability (Wyvern Gloves 4/0 becomes 4/4); Durability never stays above the Original; the "Repair to full" box sets Durability to the Original on every piece. Natural armor (-1) and compendia are untouched.

## 1.0.61-beta - 2026-11-22

Armor wear is back to one Armor Durability per piece (the original rule); the per-location Condition of 1.0.58 is removed.

- Armor Durability (`system.quality`) is a stored, editable field again. A hit lowers the durability of the highest-layer covering piece by 1 (50/50 wear roll as before); at 0 the piece no longer protects; Natural armor (-1) never wears.
- The coverage entries keep only `type` and `side` (the sides stay); the `condition` field is dropped from the data model and old values are ignored on load. The armor sheet no longer shows Condition per location.
- Removed `holdsAt`, `wearIndexAt`, `averageCondition`, `startingCondition`, `entryIndexesAt`, the coverage branch of the GM relay `updateCombatItem` and the obsolete macro `migrate-armor-conditions.js`.
- Tests: armor-condition and location-sides tests rewritten, golden strike expected values (wear lines) and schema and render snapshots updated for this change only.
- Armor that was edited under 1.0.58 may still hold an old stored `quality`; check the Armor Durability of such pieces once.

## 1.0.60-beta - 2026-11-21

New magic skills (New Attributes and Skills.xlsx). Magic needs two skills only: Arcane Combat (battle spells, Combat, unchanged) and Arcane (all other magic, Esoterics of the kind Arcane). No code change: casting already uses the actor's only Arcane skill when the spell's Magic Type does not name one.

- New one-shot macro `scripts/imports/new-arcane-skills.js` (Report only, then Apply): renames Arcane Magic to Arcane, merges the six school skills (Creation, Elemental, Fey, Blood, Entropic, Illusion Magic) into it (an actor keeps the highest SL), deletes Runecraft and Arcane Lore, sets every spell's Magic Type to Arcane (the school stays as the folder in the Arcane compendium), renames Active Effect keys `system.mods.skill.<school>` to `...Arcane`, and adds Handicraft (Skill, DEX DEX WIL; teachable, Alchemy stays separate) to the Skills compendium.
- Run it once on the world, then reload (F5). Until then the compendia still hold the old skills.

## 1.0.59-beta - 2026-11-21

Merge of the co-author's 1.0.58-beta (architecture) and the owner's 1.0.53-beta (game rules and content). Full decision record: [MERGE-1.0.58-1.0.53](MERGE-1.0.58-1.0.53.md). The version numbers 1.0.50 to 1.0.53 were used by both lines for different work; the two histories are kept below, the owner's marked "owner line".

- Architecture: everything of 1.0.58 is kept (`module/config/`, `rules/`, `view/`, `foundry/`, `helpers/dice/`, sheet actions and partials, the 35 test files, lint, docs). The system id is `scarmark` again (the test fork used `scarmark-test`); templates, flags, packs, settings and the migration macros follow `SYSTEM_ID`.
- Game rules and content of 1.0.53 are restored inside that architecture: three skill categories (Skill, Combat, Esoterics with a Kind, Arcane or Religion), the free-text Specialization of Character and NPC, the reduced default skills of new actors, the category Active Effect keys (`system.mods.skills.skill`, `.combat`, `.esoterics`, `.psionic`; the pre-1.0.51 keys still work), the status penalties on Combat, Esoterics and psionic only, and the fixed skill penalty (5 ESL per point of fatigue, load and wounds) in place of the Base-delta (`rules/derived.mjs skillPenaltyOf`, `SCARMARK.SKILL_PENALTY_PER_POINT`, `system.skillPenalty`).
- The compendiums (`packs/`), the artwork and icons are the owner's. The owner's migration macros (`reduce-skills.js`, `migrate-skill-categories.js`, `remove-boots.js`, `reweigh-plate-arms.js`) are in `scripts/imports/`; the finished one-shot import macros the co-author had removed are kept in `scripts/imports/legacy/` (not deleted, history only).
- Tests: the golden `expected` values that changed on purpose (skill ESL without the Base-delta, new category and kind fields), the schema, config-contract and render snapshots were updated for the merged rules (each diff checked to be only the intended one); new `tests/skill-categories.test.mjs`; `tests/lang.test.mjs` now also finds the tooltip keys on Windows paths.
- Both lines' armor work (sides, per-location condition), toxicity, called shots, Czech, item tooltip, accessibility fixes and the rest of 1.0.50 to 1.0.58 stay as the co-author wrote them. Run `migrate-armor-conditions.js` and `migrate-toxicity.js` (Report only, then Apply) on the world once, and the skill macros if they have not been run yet; reload (F5).

## 1.0.58-beta - 2026-11-20

- Armor condition per location: each coverage entry's `condition` is now the condition of the piece at that location.
  - A new entry starts at the piece's original durability (`originalQuality`; a piece without one starts at its current durability, else 10).
  - A hit that wears the armor (still 50/50) lowers the condition at the struck location by 1 on the highest-layer piece that still holds there; at 0 that location no longer protects, while the rest of the piece keeps working.
  - Natural armor (durability -1) keeps covering and never wears.
- Armor durability is derived: the rounded average of the conditions of the locations the piece covers (a piece with no coverage and Natural armor keep their stored value). The field is read-only on the armor sheet; the per-location conditions are what you edit, between 0 and the original durability.
- The wear card names the location ("Armor wear: Helm at Head, condition 3 -> 2").
- The GM relay for combat items (`updateCombatItem`) also accepts the coverage conditions of armor.
- Armor stored before this change has condition 0 at every location and so protects nothing until it is migrated (docs/OPEN-FINDINGS.md). The golden adapters give old inputs (no conditions) their piece's durability at every location, so the golden numbers did not change; only the five `wear-*` strike cases changed on purpose (the update is now `system.coverage`, not `system.quality`). The armor render snapshots changed for the read-only durability field. No schema change.
- New migration macro `scripts/imports/migrate-armor-conditions.js` (Report only / Apply): sets the conditions of old armor from its durability and fills in the original durability (from the compendium item the piece was copied from). Natural armor, pieces that already have a condition and destroyed pieces are left as they are.

## 1.0.57-beta - 2026-11-20

- Cleanup pass, no behaviour change (golden and schema snapshots unchanged; the render snapshots changed only for the markup items below): dead code, dead CSS and the one-shot import scripts that are finished were removed from the tree, see git history; `scripts/imports/` is meant to keep only `migrate-armor-coverage.js` and `migrate-toxicity.js`.
- Rules files merged: `rules/gear.mjs` into `rules/inventory.mjs` (`itemTotals`, `containerLoad`), `rules/skill.mjs` into `rules/derived.mjs` (`skillBase`), `rules/stun.mjs` and `rules/shock.mjs` into `rules/wounds.mjs` (`stunProtectionBonus`, `shockTarget`), `rules/outnumbered.mjs` and `rules/armor.mjs` into `rules/combat.mjs` (`outnumberedPenaltyFor`, `protectionSum`), `data/legacy-skill-attributes.mjs` into `data/migrations.mjs`. Everything is still exported from `rules/index.mjs` under the same names. `shockTarget` takes only the percent now (a second argument is ignored). Other moves: `helpers/effects.mjs` to `view/effects-view.mjs`, `helpers/esoterics-stats.mjs` to `view/esoterics-stats.mjs`, `helpers/combat-columns.mjs` into `helpers/combat-helper.mjs`, `helpers/combat/outcome.mjs` renamed `helpers/combat/result-lines.mjs` (card lines only).
- New modules: `sheets/actor-context.mjs`, `sheets/actor-listeners.mjs`, `sheets/effect-menu.mjs` (split out of the actor sheet), `sheets/item-layout.mjs` and `sheets/item-esoteric-sheet.mjs` (shared item sheet tabs, parts and the spell and invocation base), `sheets/actions/effects.mjs`, `view/actor-view.mjs`, `view/effects-view.mjs`, `foundry/chat-hooks.mjs`, `helpers/modifier-prompt.mjs` (the shared Modifier field), `helpers/esoteric-card.mjs`, `rules/strike-helpers.mjs` (`locationWeights`, `strikeLocationIndex`, `fumbleStumbleKind`, `impactBonusFor`), `rules/roll-targets.mjs` (`mendTarget`, `psionicTarget`) and `data/migrations.mjs` (`migrateLegacyAttributes`, `migrateSkillAttributeKeys`). New tests: `tests/helper-rules.test.mjs`, `tests/modifier-prompt.test.mjs`, `tests/rules-safety.test.mjs`.
- Item sheets share partials in `templates/item/partials/` (portrait, name input, effects table, quantity-weight-value, artifact fields, skill attributes, sunsign bonuses, esoteric body); the rendered HTML is unchanged.
- `SCARMARK.skillNames` is removed from the config object: it was never declared there, and the effect key picker keeps its own cache (`cacheSkillNames` in `foundry/effect-key-picker.mjs`).
- The data constants (`QUALITY_INITIAL`, `FORM_LIMITS`, `CONTAINER_CAPACITY_INITIAL` and others in `config/items.mjs`, `LOCATION_SIDES` and `LEGACY_SIDED_KEYS` in `config/locations.mjs`, `PERCENT` and `CONDITION_MAX_FLOOR` in `config/penalties.mjs`) replace literals in the data models and sheets; the values are the same.
- CSS: duplicate field and fieldset rules merged, hardcoded values moved to `--sm-*` tokens, and rules moved into the stylesheet of the area they style; `system.json` `styles` order is unchanged.
- Documentation: `docs/RULES_INDEX.md` rewritten against the current code (every path and function name checked, rows added for the called-shot aim parts, `rangeBand`, `isBlockResult`, the armor coverage helpers, the data defaults and the remaining literals); `docs/AUDIT-1.0.55.md` replaced by the short `docs/OPEN-FINDINGS.md`, fixed findings are not listed (fixed in 1.0.56: see this changelog); `docs/AGENTS.md` gained a glossary, release steps, notes on the packs, the fork and the Czech fallback, how to run one test file and which tools are maintainer-only. The repo has no CI workflow yet (the 1.0.52 entry below mentions one that is not in the repo).
- Sheet markup (the render snapshots were updated on purpose): icon-only delete links have a "Delete" title, decorative icons have an empty `alt`, the five header labels that wrapped no field are spans, the Mend link on the injury sheet sits outside its label, skill, faith point, spell, invocation and psionic inputs have an `aria-label` ("level - name", new key `FieldOf`), long item names get an ellipsis (a `name-text` span; `text-overflow` does nothing on a flex container), and the condition bar width is clamped to 0-100 by `conditionBarPct` in `view/actor-view.mjs`.
- Text composed in templates moved to lang format keys (`ConditionLine`, `Gear.capacityLine`, `Container.loadedLine`, `Container.fillLine`, `ArmorLocation.thresholdFrom`, `ArmorLocation.woundLevelOption`); the empty-state text of combat tables and gear lists uses the new `None` key instead of `Effect.none`; the weapon sheet uses the `WeightKg` label like the other item sheets, and the weight in a container's stored list is rounded like the gear lists.

## 1.0.56-beta - 2026-11-20

- Called shots: the attack dialogs have an Aim part select next to Aim.
  - Mid offers torso, left and right arm and hand (-15); High offers head, neck, left and right shoulder (-15); Disarm offers the right or left hand (-20).
  - A part's penalty is the total for that call, not added to the zone penalty, and a read-only field shows it.
  - Only the aims and parts the target has a location for are offered, the struck location is narrowed to the called part, and the card says "High: Neck -15".
  - The parts are in `AIM` (`config/combat.mjs`); the rules are `aimKey`, `aimPartKeys`, `aimPartKey`, `aimPenalty` and `matchesAimPart` in `rules/combat.mjs`.
- Bug fix: a combat card button (defense, wound, fumble, stun, shock) is disabled while it runs, so a double click no longer resolves the same attack twice, and a failure is shown as an error instead of being lost.
- Bug fix: the magic missile card shows the real Spirit cost (it printed "undefined" when the spell had no class) and is posted before the attack card.
- Bug fix: the mend roll dialog title shows names with `&` or an apostrophe correctly; the damage roll accepts a negative impact; a skill test whose skill was deleted while the dialog was open does nothing instead of throwing.
- Bug fix: new armor starts at durability 10 (like weapons and missiles) instead of 0, which counted as destroyed.
- Bug fix: the sheet and dialog templates are loaded from `systems/<system id>/` built from one constant (`TEMPLATE_DIR`), not from 14 hardcoded copies.
- Bug fix (CSS): the tab styling now matches Foundry v14 tabs; checkbox rows on item sheets keep their layout; the armor editor reacts to the sheet width instead of the browser width; the combat table shows a scrollbar when it is wider than the sheet; the combat helper dialog has a visible keyboard focus ring; dead scrollbar rules and a few no-op declarations are removed.
- Accessibility: the portrait is a keyboard-reachable button named "Change image", icon-only delete links are named "Delete", the effect toggle reports its state (`aria-pressed`), fields without a label are named after their row, and the store-item dialog label is linked to its select.
- Closing an actor sheet cancels its pending click timers and any drag in progress.
- Bug fix: the random hit location (`pickWeighted`) now uses half-open buckets, so a roll exactly on a boundary goes to the next location and a location with weight 0 is never picked.
- Bug fix: with two GMs online only the active GM sweeps expired effects (both used to delete the same ones and one got an error); the sweep now also covers unlinked tokens on other scenes.
- Bug fix: the drop and drag-end listeners of the actor sheet are added once, not once per render.
- The derived actor stats are computed in `rules/derived.mjs` (`fatiguePenaltyOf`, `loadKgOf`, `woundLevelOf`, `worstVital`, `conditionOf`, `effectiveAttribute`, `skillEslOf`); `applyDerivedCombat` only reads the actor and calls them. `resolveOutcome`, `isBlockResult` and `rangeBand` moved from `helpers/combat/` to `rules/`. No rule changed (the golden fixtures are unchanged).
- Sheets are keyboard and screen-reader friendly: labels are linked to their fields and the action links (add, edit, delete, toggle, consume) are focusable buttons that Enter and Space activate (`sheets/a11y.mjs`, applied after every render).
- New tests for the derived rules, the outcome rules, effect expiry, and a real smoke test (the old one was `1 + 1 === 2`).
- Readability pass, no behaviour change: Consume moved out of the actor sheet into `helpers/consume.mjs` (with tests for the toxicity penalty); the add, open and delete item actions of the gear, trait and skill lists share `sheets/actions/item-rows.mjs`; the Add menu listeners are removed by one `AbortController`; duplicate imports merged; aim keys and legacy attribute keys are looked up with `Object.hasOwn`; a skill's sunsign bonus delete ignores a missing index; one-line doc comments on the sheet files that had none.
- Documentation: the two old audits moved to `docs/archive/` (the 1.0.49 and 1.0.51 snapshots, history only), `docs/AGENTS.md` starts with a repository map and lists every doc, the README has a documentation index and the development commands, `docs/SMOKE_TEST.md` has checks for toxicity, the Add menu and keyboard access.

## 1.0.55-beta - 2026-11-20

- The Add button on the actor Effects tab is a drop-down: a blank effect, then the effect library, which is every standalone Active Effect compendium of the system (Effects, Alcohol, Hangovers, Potion sickness, Combat poisonings), grouped by compendium. Picking one puts a copy on the actor, enabled, with its countdown started and its expiry stamped, exactly like Consume does. Consume and the menu share one helper, `module/helpers/effect-library.mjs` (`stampEffectData`). The Add button on item sheets is unchanged.
- Consumables have a Toxicity number (`system.toxicity`, whole number from 0, default 0), shown next to the Consumable checkbox on the gear Details tab. Consuming an item lowers Vitality by its toxicity for as long as its longest-lasting effect (the penalty is added to that effect; an item with no effect gets a permanent one). This replaces the Vitality penalty that was typed into each item's own Active Effect.
- New migration macro `scripts/imports/migrate-toxicity.js` (Report only / Apply, compendia, world items and actors, unlinked tokens): a consumable whose name ends in a number in brackets, for example Beer (5), gets that number as toxicity, and the matching `Vitality -N` is removed from its effects so the penalty is not applied twice. Consumables with no number in the name are left alone. Run it once after updating, then reload the world (F5).

## 1.0.54-beta - 2026-11-20

- Armor that covers both sides of a location that has sides (Shoulder, Arm, Hand, Hip, Thigh, Shin, Wing, creature Fore and Hind Legs) is converted to a Left and a Right entry with the same condition, in memory when it loads (`splitBothSides`) and in the database by `scripts/imports/migrate-armor-coverage.js`. The protection is the same: a hit on either side, or on a location with no known side, is still covered when both sides are.
- Armor coverage is stored as entries instead of a set of keys: `system.coverage`, a list of `{ type, side, condition }` (side "" covers both sides).
  - It replaces `system.locations` and `system.locationConditions`; the 18 left and right keys are gone, the picker simply offers a type with its side.
  - The condition of each location starts at 0 and is informational.
  - Old armor is converted in memory when it loads, so nothing breaks before you migrate; `scripts/imports/migrate-armor-coverage.js` (Report only, then Apply) writes the new data to the world and the compendiums, deletes the old fields and gives hit locations a side from their name.
- Armor has an Original durability field (`system.originalQuality`), edited next to the Durability field and shown on the Gear tab and in the tooltip as current/original (5/10; 5/- when it is not set). It no longer reads the original from the compendium; the migration macro fills it from the compendium item the piece was copied from.
- Left and right names are composed ("Left Arm") instead of 18 separate lang entries; for the creature legs this gives "Left Creature Fore Leg".

## 1.0.53-beta - 2026-11-20

- Armor can cover one side: Shoulder, Arm, Hand, Hip, Thigh, Shin, Wing and the creature Fore and Hind Legs are offered as Left and Right (Head, Neck, Chest, Belly, Tentacle, Tail and the other creature locations stay as they were).
  - A hit location now has a Side (`system.side`, set automatically for the default locations; a location without one takes it from the word Left or Right in its name), and armor that covers only the left arm does not protect the right arm.
  - Armor that already covers a plain "Arm" keeps covering both sides.
- The armor sheet's location picker offers only the locations the wearer has: the hit locations of the actor the armor is on (a humanoid, a creature or an animal), and only the sides that actor has. Armor that is not on an actor (in the Items directory or a compendium) still offers every location.
- Armor sheet, Properties tab: the covered locations are rows (name, Condition, remove button) instead of tags, with a picker that offers only the locations not covered yet. New field: a Condition per covered location (`system.locationConditions`). It starts empty and is informational: nothing fills it in and no rule reads it yet. Layer is a number field, Notes a text area, and the fields are laid out in a grid. Existing armor needs no migration.

## 1.0.52-beta - 2026-11-20

- Item tooltip: hover an item row (Gear tab, Containers tab, chest list) for a quarter of a second to see every detail of the item (type, quantity, weights, value, carried, container, durability, weapon, armor, missile and container lines, artifact class and attunement, notes and description). It is the native version of the old tooltip macro; switch that macro off.
- Czech is available as a language (Settings, Configure Settings). It translates the rule texts of the maneuvers and tactics and part of the sheet labels; everything else falls back to English. The English maneuver and tactic texts are a translation of the Czech originals and need a review.
- The text that was written into the code is in `lang/en.json` now: the Artifact/Rune Use and Recharge dialogs and messages (their forms are templates under `templates/dialogs`), the Active Effect key picker, the maneuvers and tactics, and several card lines (bleeding, mend result, load, picker options). The numbers in the Grapple and Pin descriptions come from the status penalties in config.
- The combat helper passes the artifact to the Artifact/Rune Use dialog directly, instead of waiting for a dialog with the title "Artifact/Rune Use". Damage letters in the combat helper follow the order B E P F when strengths tie.
- Code refactor, no change for players: more rule values moved to `module/config/` (time units, severity levels, aspect letters, status skill categories, default skills and hit locations, form limits, UI timings); the Foundry setup is in `module/foundry/` and `scarmark.mjs` only calls it; `dice.mjs` is split into `helpers/dice/`; the sheet actions are in `sheets/actions/`; the repeated item template blocks are partials; the pure view code is in `module/view/`.
- Dev: lint fails on a name that is not defined or imported and has no warnings left; CI (`.github/workflows/test.yml`) runs lint, the tests, golden and the cycle check; the render snapshots cover the 12 item sheets; `tests/lang.test.mjs` and `tests/sheet-actions.test.mjs` check lang and template actions against the code. The LevelDB `LOCK`, `LOG` and `LOG.old` files of the packs are no longer tracked.

## 1.0.51-beta - 2026-11-20

- Code refactor, no change to the rendered sheets: the actor templates share partials (`templates/actor/partials/`): one `gear-section` for the five Gear tab sections, `table`, `combat-section` and `esoteric-section` for the Combat and Esoterics tables, `attribute-rows` and `trait-column` for the Profile tab and `header-identity` for the sheet headers.
  - `creature-profile.hbs` is gone (the Creature and Animal sheets use `profile.hbs` with `showSpecialAbilities`), and the sheet classes build their tabs and parts from `module/sheets/sheet-layout.mjs`.
  - The actor templates went from about 930 to 690 lines.
  - `tests/render.test.mjs` checks that the HTML of every sheet part is unchanged.
- The sheet behaviors of the old patch macros are now part of the system. If the world still runs them (SM_PATCHES START), switch them off first (`SM_PATCHES.stop()` and remove the autostart), otherwise they act twice.
- The empty Macro tab is gone from the Character, NPC and Creature (and Animal) sheets.
- Gear and Containers tabs: item weights show up to 3 decimals ("0.125" instead of "0.1"), "-" when missing.
- Gear tab, Armor: the DUR column shows current/original DUR ("5/10"), the original read from the armor's compendium source; "5/-" when the item has no compendium source (hover for details).
- Click a row (item or effect) on an actor sheet to open its sheet. Clicks on buttons, links and fields, drags and double clicks are ignored.
- Actor sheets keep their scroll position across re-renders and tab changes.
- The inventory and combat patch macros are part of the system too (switch the old macros off first, see above):
  - Gear tab (not on Container actors): a Containers section lists every container with its weight and how full it is ("used / capacity"). A Container actor shows a chest list instead: each container with the items stored in it and the items whose container is gone, searchable with the Gear filter. Unpack takes an item out of its container, or empties a container.
  - Double click a stackable item row (Gear, Weapon, Missile, Armor) to split the stack in two, triple click to merge all identical stacks in the same container. The sheet of a stackable item now opens 350 ms after the click.
  - Drag an item onto a container block (Containers tab) to store it. Containers move to another actor with their contents, items taken out of a container arrive at the top level, and every drop on or from a Container actor is a move. The valid drop target is outlined. The copies are checked before the originals are deleted, and undone if a step fails.
  - Combat helper: press T over a targeted token, or double click a token you do not own, to open a dialog with the attacker's unarmed, close, throwable, missile, artifact and rune attacks. Artifacts and runes preselect the item in the Artifact/Rune Use dialog. Tokens with their own double click (Item Piles, containers) are left alone.
  - Combat helper, Maneuvers column: Grapple, Pin, Push, Ram, Trip and Entangle post a chat card with buttons for the target's answers and roll the maneuver. Show tactics (button in the dialog header) lists the tactics. Cards made by the old macro keep working.
  - Dialogs: the arrow keys move between buttons and items, the focus follows the mouse, and a destructive dialog focuses Cancel first.

## 1.0.50-beta - 2026-11-20

- Bug fix: actor, item, skill and injury names are now HTML-escaped wherever they are placed into chat cards and dialog content (attack, defense result, strike, wound, clash, stun, fumble/stumble, shock, mend, esoteric roll, artifact use, effect delete confirmation).
  - A name containing `<` or `&` no longer breaks or injects markup.
  - Stored names (for example an injury item's name) are not changed.
  - One shared helper, `module/helpers/escape.mjs` (`esc`, `escAttr`), replaces the four private escape helpers.
  - Card markup for normal names is unchanged.

- Code refactor, no intended behaviour change: the rule values (attributes, penalties, wound tables, hit locations, combat constants, status penalties, data model limits) moved from `module/config.mjs` into `module/config/`, and the pure calculations (d100 cap and outcome level, spell and invocation targets, outcome tables, injury thresholds, armor wear and piercing, derived stats, location keys) into `module/rules/`.
  - `CONFIG.SCARMARK` / `game.scarmark.config` keeps every key, value and function; `tests/config.test.mjs` compares it with a snapshot of the old object.
  - The Outnumbered steps, strike dice and Shock factor are config values now.

## 1.0.53-beta (owner line, merged in 1.0.59) - 2026-11-20

- **The Base-delta is gone.** Before, any change to an attribute's effective value (Active Effects, fatigue, load, wounds) moved every skill built on it by 5 ESL per point of Base. Now an Active Effect on an attribute changes attribute rolls, Endurance, carrying capacity and Move only, and skills no longer follow. A skill is changed by an effect on its own key (`system.mods.skill.<Name>`) or on its category (`system.mods.skills.<category>`), or by an Override.
- **Fixed skill penalty.** Fatigue, load and wounds still lower attributes (as before), and now also lower the ESL of EVERY skill and psionic talent by a fixed amount: **5 ESL per penalty point**, the same for every skill whatever its attributes.
  - Penalty points = fatigue steps (1 per 2 Fatigue) + load steps (1 per started 20 % over capacity, at most 5) + wound band points (1 at 50 % Condition or less, 2 at 25 % or less).
  - The value is `SCARMARK.SKILL_PENALTY_PER_POINT` in `module/config.mjs`; the total is `system.skillPenalty`.
  - Example: Fatigue 4 and Condition at 46 % give −10 −5 = −15 ESL on every skill.
  - An Override effect still replaces the whole ESL.
- Existing Active Effects on attributes (alcohol, diseases, drinks and so on) no longer change skills. Any effect that should change a skill needs a skill or category key; this is part of the planned review of all effects. Reload Foundry (F5) after updating.

## 1.0.52-beta (owner line, merged in 1.0.59) - 2026-11-20

- Skill reduction, step 1: new Script macro `scripts/imports/reduce-skills.js` (Report only / Apply).
  - It deletes 30 skills that are now an attribute roll with a multiplier (Acrobatics, Dancing, Swimming, Acting, Charm, Intrigue, Rhetoric, Singing, Musician, Mental Conflict, Courtwise, Streetwise, Villagewise, Divination, Folklore, Lore, Law, Literacy, Mathematics, Engineering, Astrology, Drawing, Handicraft, Sailing, Survival, Tracking, Bargaming, Herblore, Cat Senses, Elven Empathy), merges Herblore into Alchemy (the higher level wins), renames Sleight of Hand to Pickpocketing, and deletes ALL Active Effects of the potions (Alchemy compendium) and the racial traits, which will be redone.
  - The potion and trait items stay with their descriptions.
  - Magic schools, Arcane Lore, Runecraft, Arcane Combat and the religions are not touched.
  - Back up the world first; the SL of deleted skills is lost.
- New actors now start with fewer default skills: Character and NPC get Vitality, Stealth, Close Combat, Dodge, Initiative, Ranged Combat, Unarmed Combat and Physician; Creature the same without Physician; Animal also without Close Combat. Reload Foundry (F5) after updating.

## 1.0.51-beta (owner line, merged in 1.0.59) - 2026-11-20

- Skill categories are now three: **Skill** (what was Physical, Communication and Craft), **Combat** and **Esoterics** (what was Religion and Magic). The Skills tab on Character, NPC, Creature and Animal lists the skills in these three sections. Old items are converted when they load, so nothing breaks before the migration is run.
- New skill field **Kind** (Esoterics only): *Arcane* or *Religion*. Spells still roll against an Arcane skill, invocations against a Religion skill, and Faith Points (FP) stay on Religion skills. A new Esoterics skill added from the sheet starts as Religion. Creatures and animals do not list Religion skills.
- Active Effect keys for a whole category are now `system.mods.skills.skill`, `.combat` and `.esoterics` (`.psionic` unchanged). The old keys (physical, communication, craft, religion, magic) still work, and the effect key picker offers only the new ones.
- Status penalties (Prone, Stunned and so on) now lower Combat, Esoterics and psionic skills only, for now. They no longer touch the general Skill category (Stealth, Vitality, Language …); before, they also hit Physical, which no longer exists.
- Old category effect keys no longer stack: an effect that lists the same value on several old keys (Hangover III and IV, Black Death, Sepsis: physical, communication and craft all fold into Skill) counts once, not three times. Until the data is migrated, the old key with the largest absolute value is used for each new category.
- Optional macro `scripts/imports/migrate-skill-categories.js` (Report only / Apply) stores the new categories in compendia, world items, actors and unlinked tokens, renames the category effect keys and merges the duplicate changes that the rename creates (one change per effect, largest value). Reload Foundry (F5) after updating.

## 1.0.50-beta (owner line, merged in 1.0.59) - 2026-11-20

- Character and NPC Profile tab: new free-text **Specialization** box under the Physical and Psyche Traits (`system.specialization`). It is a plain note for background and specializations (Townsman, Craftsman, Trapper …), left to roleplay and GM ruling; it has no mechanics. No migration; existing actors start with an empty box. Reload Foundry (F5) after updating.

## 1.0.49-beta - 2026-11-03

- Code refactor, no intended behaviour change: the Combat tab now takes melee ASL/DSL and missile ASL from the same functions as the attack rolls (`weaponAsl`, `weaponDsl` and the new `missileAsl` in `combat/lookup.mjs`), so the sheet and the roll cannot drift apart.
- Code refactor: flag, setting, pack and query ids live in one file, `module/constants.mjs` (`FLAGS`, `SETTINGS`, `PACKS`, `QUERIES`). The stored values are unchanged.
- Code refactor: the Add Wound, Fumble/Stumble, Stun and Shock buttons on combat chat cards are built by `cardButton()` and wired from one table (`combat/card-buttons.mjs`, `chat-wiring.mjs`). The attribute names are unchanged, so old chat messages keep working. Payloads with an apostrophe are now escaped.

## 1.0.48-beta - 2026-11-03

- Code refactor, no behaviour change: `module/helpers/combat.mjs` is split into 15 modules under `module/helpers/combat/` (constants, util, lookup, armor, gm-update, dialogs, outcome, strike, wounds, clash, forced-tests, resolve, attack, chat-wiring, round, combatant). `combat.mjs` stays as a re-export barrel with the same 17 exports, so `game.scarmark.*`, the chat card markup and the `scarmark.updateCombatItem` query are unchanged. Reload Foundry (F5) after updating.

## 1.0.47-beta - 2026-11-03

- The sheet fixes that lived in the world's patch macros are now part of the system stylesheets, with no `!important` and no override file: aligned Gear and Containers columns (Class before Notes), the grid Containers header, the Gear tab containers section, the Container sheet chest list, aligned action icons in the Combat and Esoterics tables (muted icons, delete in the accent colour), dark effect icons on the light theme, hidden scrollbars on actor and item sheets, item and injury tooltips, and the combat helper and delete-confirmation dialogs.
  - New files: `css/actor/container-sheet.css`, `css/base/tooltips.css`, `css/dialogs/dialogs.css`.
  - The patch macros keep working; remove their CSS once their scripts move into the system.
  - Reload Foundry (F5) after updating.

## 1.0.46-beta - 2026-11-03

- Stylesheet refactor, no visual change: `css/scarmark.css` is split into 19 files under `css/base`, `css/actor`, `css/item`, `css/chat` and `css/foundry`, registered in `system.json` in an explicit order (that order is the cascade precedence, see `css/README.md`). Duplicate and redundant rules are merged or removed, and repeated values (fonts, radius, type sizes, gaps, field padding, border lines) are now `--sm-*` tokens. No class names changed. Reload Foundry (F5) after updating.

## 1.0.45-beta - 2026-10-30

- Verified on Foundry 14.369 (world migration and pack loading checked in the server logs; no system errors).

## 1.0.44-beta - 2026-10-02

- Missile items gain a Specialization field (same meaning as on weapons). It is added to the ASL of a range attack and shown, with the sum, on the Combat tab's Missile table (new Spec column). The launcher (bow, crossbow) is still not checked, so enter the specialization on the missile item.

## 1.0.43-beta - 2026-10-02

- Containers tab: stored items now show their Notes column (the row grid had one cell too few, so Actions sat in the Notes column).
- Attack dialogs gain a Target choice: Mid (random, no penalty), High (-10), Low (-10) and, for melee only, Disarm (-20, strikes only a Hand, Left or Right at random). High and Low use the High/Low hit weights; the penalty is folded into the ASL and shown on the attack card.
- Casting a spell now spends its Class from Spirit Capacity (win or lose). If the pool is short, you are asked whether to cast anyway (the pool drops to 0). The cast card shows the pool before and after.
- Missile items gain Magic Missile and Class. A Magic Missile spends its Class from Spirit Capacity per shot instead of ammo; the Qty column on the Combat tab shows the shots left (Spirit Capacity / Class). Macro `scripts/imports/set-magic-missiles.js` flags the Arcane Combat missiles and takes Class from the spell of the same name.
- New Script macro `scripts/macros/rest.js` (Rest): sets Fatigue to 0 on every selected owned token.

## 1.0.42-beta - 2026-09-30

- Combat Statistics adds editable Will Capacity beside Endurance, with effective Will beneath it. Spirit and Will pools are stored separately; spending does not reduce attributes.
- Gear and weapons show Artifact, Rune, Attuned and editable Class (1-5) on one row. Charges and Ego controls are removed, including the Gear tab's charge editors (now Class). Existing attunement is preserved; Class defaults to 1, so set each item's intended cost before use.
- Artifact/Rune Use lists attuned items carried by the actor (including items in carried containers), then spends Class from Will Capacity for artifacts or Spirit Capacity for runes. Rune takes precedence when both flags are set. Insufficient capacity prevents use. The macro records use; it does not roll attacks or apply item effects.
- Recharge restores Will, Spirit or both to their current effective attributes. It is a manual command: eight hours of rest must be established at the table; no elapsed-time check or Charge action is added.
- Two Script macro sources in scripts/macros call the new system API. Reload the world after updating, then paste each source into a Script macro. No database editing or world migration is required.

## 1.0.41-beta - 2026-09-29

Sheet changes (D.): **Combat Statistics** loses Initiative (roll it from the Skills tab, as before), and the **Esoterics tab gets an "Esoterics Statistics" block**. No data migration; nothing to run.

- **Combat tab:** Fatigue, Dodge, Load and Endurance share the row, so the cells spread over the full width (the row is no longer a fixed five columns).
- **Esoterics Statistics** (top of the Esoterics tab):
  - **Spirit Capacity:** a plain number field (`system.resources.spiritCapacity`, all actor types) with the effective Spirit shown beside it as a reminder. Arcane casting capacity is set by Spirit; **nothing computes or spends it yet** - that comes with the Arcane rework (cost by Class, the new Charge).
  - **Faith Points:** one field per Religion skill (labelled with the religion when there are several).
    - It is not a copy: the field *is* that skill's own Faith Points, so overwriting it writes the skill (the FP column on the Skills tab shows the same number).
    - Faith Points are still spent automatically when you roll an Invocation (S and CF: minus its Class, from that skill; never below 0; with too few points you are asked first).
    - An actor without a Religion skill shows a dash.

## 1.0.40-beta - 2026-09-29

- Quadrupeds keep their nine locations and every rule; only two names change (D.): **Creature Thorax → Creature Chest** and **Creature Abdomen → Creature Belly**, to match the humanoid Chest and Belly.
- Weights and wound scale are unchanged.
- Old records keep working (the code reads the old keys `creatureThorax` and `creatureAbdomen` as the new ones), and **`scripts/imports/migrate-hit-locations.js` (the 1.0.39 macro, now extended) renames them**: **reload the world (F5) first** (the macro refuses to run on a page that still has the older system loaded), then run it again (Report only, then Apply); it is safe to repeat and, after the 1.0.39 run, only does this step.

- Renames the location items of animals and creatures (also of unlinked tokens and the Armor Locations compendium) in place, keeping their weights, and maps the coverage of armor pieces that cover them (barding, peytral, natural hides).
- Tried in a mock Foundry against a copy of every system compendium: 8 animal templates (16 items) and 2 compendium items renamed, 19 armor pieces mapped, nothing left with the old keys, a second run changes nothing; also tried from the state after the 1.0.39 run (humanoid part done): only the creature step runs.

## 1.0.39-beta - 2026-09-29

Humanoid hit locations reworked (D.): ten location types instead of sixteen, two wound scales, new Fumble, Stumble and Stun Test rules, and lower protection for armor that covered only part of a merged location. **Run `scripts/imports/migrate-hit-locations.js` (Report only, then Apply) before uploading to Molten**, then reload the world. Until then old records keep working, but their hit chances are the old ones. **Play-test the balance.**

### Hit locations
- **Ten types, sixteen items** for characters, NPCs and creatures: Head (was Skull and Face), Neck, Shoulder, Arm (Upper Arm, Elbow, Forearm), Hand, Chest (Thorax), Belly (Abdomen and Groin), Hip, Thigh, Shin (Knee, Calf, Foot). Mid hit chances: Head 10 %, Neck 4, Shoulder 10, Arm 12, Hand 6, Chest 16, Belly 12, Hip 6, Thigh 12, Shin 12. Animals keep their nine quadruped locations.
- **Two wound scales.** A location stores the **Wound Level as a number** (the letter codes M1 to K5 are gone).
  - Core (Head, Neck, Shoulder, Chest, Belly, Hip, creature body): Effective Impact 1+ / 5+ / 9+ / 13+ / 17+ gives WL 1 / 2 / 3 / 4 / 5.
  - Limb (Arm, Hand, Thigh, Shin, wing, tentacle, tail, creature legs): WL 1 / 1 / 2 / 3 / 4; a limb reaches WL 5 only by being severed (Edge, Effective Impact 17+).
  - Thigh is a Limb (D.: it is harder to sever than an arm, so they are level).
- **Fatal wounds:** Head, Neck, Chest and Belly: WL 4 knocks out, WL 5 leaves dying (the whole Head now dies at WL 5; before, only the Skull did). The fatal share of hits stays at 42 %.
- **Fumble Test** (DEX × 5): a wound to the Hand, any level, or to the Arm from Severe (WL 3). **Stumble Test** (AGL × 5): a wound to the Thigh or Shin, any level.
- Old location keys (Skull, Forearm, Foot ...) are read as the new types until the migration has run.

### Stun Test
- A **Heavy or Severe wound to the Head (WL 2 or 3)** puts a **Stun Test** button on the strike card.
  - Roll d100 against **50 + head protection + your modifier** (cap 95): the best worn, undestroyed piece covering the Head gives +20 at layer 5 (Lamellar, Brigandine, Plate) or +10 at layers 2 to 4 (Padded and up).
  - CS: you act first next round; S: you withstood it; F: **Stunned for one round** (all defenses −30, the effect expires at the start of your turn in the next round; losing the action is by hand); CF: Unconscious.
- The **Stun Test macro** is now a thin wrapper of `game.scarmark.stunTest` for an electric shock or a hand-made test (the head protection is added for a blow only; the old advice "−5 to −25 for no helmet", which contradicted the rules, is gone).

### Armor
- A piece that covered only part of a merged location gets lower B/E/P/F: each value × the share of hits it used to cover (Head = Skull 5 + Face 5, Arm = Upper Arm 6 + Elbow 2 + Forearm 4, Shin = Knee 2 + Calf 6 + Foot 4), up to 60 %, at least 1.
  - A piece that also covers other locations and only 25 % or less of a merged one (Short Legs cover just the knee of the Shin) loses that location.
  - Everything else keeps its numbers (hoods, Short Arms, hauberks; the Mail Hood covers Head, Neck and Shoulder in full).
  - An open helmet and a visor together come to about a full helmet.

### Migration (one-shot GM macro)
- **`scripts/imports/migrate-hit-locations.js`** (Report only / Apply; system and world compendia, world items and actors, unlinked tokens; safe to repeat):
  - replaces the 26 old location items of every character, NPC and creature (templates included) with the 16 new ones and lists custom hit weights it overwrites;
  - maps the coverage of armor pieces to the new types and lowers the protection as above (17 pieces in the system compendia, among them Plate Bracers 6/9/6/2 → 2/3/2/1 and Plate Helmet 6/9/6/2 → 3/5/3/1);
  - rebuilds the Armor Locations compendium (42 → 32 items) and refreshes the Stun Test macro in the Scarmark Macro compendium.
- Tried in a mock Foundry against a copy of every system compendium and a test world (23 actors, 96 armor pieces, an unlinked token): no old location key is left, the second run changes nothing. Not yet run in the real Foundry.
- Internal identifiers keep their spelling (`risk.fumble` and `risk.stumble` now mark the arm and leg chains, `locationType` values), so nothing stored breaks.

## 1.0.38-beta - 2026-09-29

Second terminology pass (D.). Game mechanics do not change. **Run `scripts/imports/rename-entropic-and-base.js` (Report only, then Apply) before uploading to Molten**, then reload the world.

### Names
- **Skill Base (SB) is called Base.** The Skills tab column and the skill and psionic sheets say Base (the per-attribute `base` input on the Profile tab is a different thing: the stored value before effects).
- **Class is used for spells too** (was Level; the data key stays `level`), so Class is the number of a spell as well as of an invocation. The Spell Misfire card says "−5 per Class above 1".
- **Enthropic Magic → Entropic Magic.**
- **Attacker's / Defender's Opportunity** is an opening for one extra Long Action of any kind (attack, maneuver, retreat …). The card says so; its button starts an attack, the other actions are played by hand.
- New message when nothing can block a missile: "You can't block a high velocity projectile with a weapon; you are not a ninja." (It replaces the old line that named a character from a novel.)

### Cleanup
- The README, the `system.json` description, this CHANGELOG and the comments in the code no longer refer to the tabletop game the system started from.

### Migration (one-shot GM macro)
- **`scripts/imports/rename-entropic-and-base.js`** (Report only / Apply; system and world compendia, world items and actors, unlinked tokens; safe to repeat):
  - renames the skill Enthropic Magic, moves every spell to the new school name and rewrites the Active Effect keys `system.mods.skill.Enthropic Magic` (Dark Elf and Red Elf traits included);
  - renames folders called Enthropic Magic (if Foundry refuses to rename a compendium folder, the macro says which one to rename by hand);
  - texts: Enthropic → Entropic, "Skill Base" and "SB" → "Base";
  - removes the remark about the old game from the Stun Test macro code (system compendium and world macros).
- Tried in a mock Foundry against a copy of every system compendium, not yet in the real Foundry: 3 skills, 29 spells, 4 effect keys, 10 texts, 2 folders, 2 macros; nothing left over, a second run changes nothing.

## 1.0.37-beta - 2026-09-29

Terminology pass (D.): names that were too close to the traditional tabletop wording are replaced, and skills lose their ALL CAPS names. Game mechanics do not change. **Run `scripts/imports/rename-skills-and-terms.js` (Report only, then Apply) before uploading to Molten**, then reload the world.

### Names
- **Injury severity** has one name per Wound Level: **1 Light, 2 Heavy, 3 Severe, 4 Dire, 5 Mortal** (was Minor, Serious for 2-3, Grievous, Mortal). The wound catalog follows: Light / Heavy / Severe / Dire / Mortal + Cut, Stab or Burn; blunt names (Bruise, Contusion, Fracture, Crush, Mortal Crush) stay. The internal hit-location codes (M1 … K5) are untouched until the location rework.
- **Skills:** the automatic skills are written in normal capitals (Vitality, Stealth, Swimming, Dancing, Rhetoric, Intrigue, Singing, Close Combat, Dodge, Initiative, Ranged Combat, Unarmed Combat, Folklore, Physician, Survival); default skills of new actors follow. The code already compared names case-insensitively, so nothing depends on the capitals. **Renamed:** Lovecraft (INTRIGUE) → **Charm (Intrigue)**, Tarotry → **Divination**, Legerdemain → **Sleight of Hand**, Lockcraft → **Lockpicking**, Animalcraft → **Animal Handling**; the parent tags of Courtwise, Streetwise and Villagewise are Title Case too.
- **Counterstrike → Counterattack**, **Shock Roll → Grit Roll** (the Combat-tab button says Grit), **WQ and AQ → DUR** ("Weapon Durability" and "Armor Durability"; each stays its own field on its own item type, so a sword's DUR and a cuirass's DUR never mix), **Circle → Class** for invocations (the data field is still `circle`).
- Internal identifiers keep their old spelling (`data-defense="counterstrike"`, `shockGrit`, `quality`, `circle`, `SHOCK_THRESHOLD`), so nothing stored breaks.

### Migration (one-shot GM macro)
- **`scripts/imports/rename-skills-and-terms.js`** (Report only / Apply; system and world compendia, world items and actors, unlinked tokens; safe to repeat):
  - renames the skills (also every other skill written in all capitals) on skill items everywhere;
  - rewrites **every Active Effect change on `system.mods.skill.<Skill Name>`** to the new exact name (compendium effects, item effects, actor and token effects), which also ends the old case mismatch (bug F0), so `fix-skill-key-case.js` is superseded;
  - fixes texts in item descriptions, notes, psionic Misfire, effect descriptions and roll-table results: old skill names, Shock Roll, Counterstrike, WQ / AQ, Circle in invocations, and wound-scale words in prose ("a Serious wound" → "a Heavy wound", "Serious 3 burns" → "Severe 3 burns");
  - renames wounds already on actors and tokens (Minor / Serious / Grievous + Cut / Stab / Burn; Serious becomes Severe from Wound Level 3);
  - lists (does not edit) macros that still use an old name. Poison grades such as "Animal Poisoning (Grievous)" are left alone on purpose.
- Tried in a mock Foundry against a copy of every system compendium, not yet in the real Foundry (342 skill items, 157 effect keys in 118 effects, 102 texts, wounds on a test actor and an unlinked token): no capitals left in any skill name, every key matches a skill, a second run changes nothing.

## 1.0.36-beta - 2026-09-28

Attributes and penalties reworked (D.). Old records are converted on the fly when loaded (see below); **run the migration macro before uploading to Molten**.

### Migration (one-shot GM macro)
- **`scripts/imports/migrate-attributes-penalties.js`** (Report only / Apply; system and world compendia, world items and actors, unlinked tokens; safe to repeat):
  - saves actors with the 9 attributes (8 for creatures and animals);
  - **races go into the attribute values** (Water Elf PER +1, Forest Elf PER +3, Leonid and Tavaxi PER +4 including their old Awareness bonuses, High Elf PRE +2, Red Elf PRE −2); race traits keep only their skill bonuses;
  - saves skills and psionic talents with the new Skill Base attributes and **deletes AWARENESS and AWARENESS - PASSIVE**;
  - converts effects: EYE / HRG / SML → PER as their average (Cat Senses PER +6), VOI or COM → PRE at full value (perfumes, Unpleasant rash, Hangover IV PRE −3), AUR → SPI (Arcane Draught, alcohol), MOR dropped; effects on the Awareness skills → PER at a fifth (Cup of Coffee +2, Drunk −3, Hangover III −4, Opium −4);
  - **helmets** (Plate Helmet, Plate Full Helmet, Plate Great Helmet, Lamellar Helmet) get "Helmet: Perception −1"; the old notes "Penalty to EYE and SML" / "Penalty to HRG" are removed;
  - texts: Aural Shock → Spirit Shock, AUR → SPI, Aura / aura → Spirit / spirit, Sunsign → Zodiac Sign;
  - adds the Awareness and Passive Awareness macros to the Scarmark Macro compendium;
  - lists for a hand check: creatures or animals with a skill on Presence, unlinked tokens with their own old attribute values (folded into the new ones), override changes on old attributes.

### Attributes
- **9 attributes instead of 13:** Strength, Stamina, Dexterity, Agility, Will (row 1) and Perception, Presence, Intelligence, Spirit (row 2). Creatures and animals have 8 (no Presence). Eyesight, Hearing and Smell fold into **Perception**, Voice and Comeliness into **Presence**, Aura becomes **Spirit**; Morality is gone.
- Old records are converted when loaded (`migrateData`): PER = average of EYE, HRG, SML; PRE = average of VOI, COM; SPI = AUR. Skill and psionic Skill Base attributes map the same way (psionic talents default to SPI, SPI, WIL).
- Player characters get **Personality** (Law-abiding, Practical, Opportunistic, Corruptible, Vicious) after Birthplace. **Sunsign is now called Zodiac Sign** in every label (the data key stays `sunsign`).
- **Skills follow attributes:** ESL moves by round(change of the three attributes / 3 × 5) between the effective and the stored values. A hand-made (permanent) change of an attribute never moves ESL; effects and penalties do.

### Penalties (Burden and the mental penalty are gone)
- **Fatigue:** −1 to every attribute per 2 points (so −5 on every skill), Endurance included.
- **Load:** carrying capacity = STR + STA in kg (with effects, without penalties). −1 AGL per started 20 % above it (at most −5); above twice the capacity nothing can be carried (shown in orange). The header's **Burden** now shows these overload points; the Combat tab shows "kg / capacity (%)".
- **Condition = Endurance − WL** (every injury item: wounds, diseases, poisons; plus `mods.injury`). At 50 % or less DEX and AGL −1, at 25 % or less −2. At 0 a player character falls unconscious, any other actor dies (Dead, defeated in the Combat tracker). The header shows Condition as "value / Endurance (%)", coloured by band.
- **Vital wounds:** a Grievous (WL 4) or Mortal (WL 5) wound to Skull, Neck, Thorax or Abdomen knocks the victim out or leaves them dying; to the Face it knocks them out. Shown on the strike card, stored on the injury ("Vital wound", editable by the GM) and forcing Condition to 0.
- **Heavy Bleeding** no longer counts at once: every 5th combat round each bleeding wound gets +1 WL (with the combat Fatigue tick). Untick Heavy Bleeding when the wound is bandaged.
- **Shock Roll** = d100 vs 2 × Condition % (25 % = 50 / 50). After a new wound at 25 % Condition or less the chat asks for it. CS: no more Shock Rolls this combat; S: fights on; F: out of the fight (Prone, conscious); CF: unconscious.
- **Move (m) = effective Agility**, one derived number (no longer typed in).
- Effect keys `system.mods.up`, `system.mods.pp` and `system.mods.encumbrance` are removed (no compendium effect used them).

### Skills and macros
- New characters, NPCs, creatures and animals no longer get **AWARENESS** or **AWARENESS - PASSIVE**. New macros `scripts/macros/awareness.js` (Perception × 5) and `scripts/macros/passive-awareness.js` (Perception × 3, whispered to the GM by default).
- Spell Critical Failure text: Spirit Shock and Spirit test (was Aural Shock and Aura test).

## 1.0.35-beta - 2026-09-28

### Skills
- **MOBILITY is removed** (D.). Movement per round is **AGL in metres** (the old Move of AGL × 5 ft, now that one square is 1 m); what used to be a Mobility roll is an **AGL × 3** attribute test. New characters, NPCs, creatures and animals no longer get the skill (`actor-setup.mjs`).
- One-shot GM macro **`scripts/imports/remove-mobility.js`** deletes MOBILITY from the system and world compendia (Skills, the NPC templates), world items, every actor and the own copies of unlinked tokens; renames **Acrobatics (MOBILITY)** to **Acrobatics** (its description no longer mentions MOBILITY) and its effect keys `system.mods.skill.Acrobatics (MOBILITY)`; fixes the Water Elf text "(Swimming = Mobility)" to "(AGL metres per round)". Effects that still target MOBILITY are only listed. "Report only" first; safe to repeat.
- The Move field on the sheet is still entered by hand (set it to AGL).

## 1.0.34-beta - 2026-09-28

### Metric units (D.: kg and metres, miles to km)
- **One-shot GM macro `scripts/imports/convert-to-metric.js`** converts the data: item weights and container Max Capacity from "ounces" (0.5 kg) to **kg** (× 0.5); missile ranges, Move, token vision / light / detection / elevation, ambient light and sound radii, wall thresholds and level / region / tile elevations from feet to **metres** (÷ 5: one grid square stays one square, 5 ft = 1 m; whole metres, rounded **up**, since the grid squares are 1 m: a 1.6 m reach still reaches into the second square); overland scenes from miles to **km** (× 1.6, a 5-mile square becomes 8 km); the light and vision macros ("Vision (Darkvision 20 fts)" becomes "Vision (Darkvision 4 m)").
  - It covers the system and world compendia, world items, actors, scenes, macros and unlinked tokens.
  - "Report only" lists every change first; each converted document is flagged, so an interrupted run can be repeated.
  - Scenes in other units (Tarot Table, Notice Board) are left alone.
- **Hidden world setting `scarmark.metricUnits`**, switched on by the macro. Until then the system reads item weights as the old ounces, afterwards as kg, so **Encumbrance and the shown capacity stay exactly the same** before and after the conversion (the interim Load rule keeps the old scale: floor(weight in ounces / Endurance), capacity Endurance × 5 kg). The new Load rule (STR + STA kg) is still being designed.
- New scenes default to a **1 m** grid (`system.json` grid).
- Missile ranges and Move stay whole metres (Trident 8 / 14 / 22 / 35 ft becomes 2 / 3 / 5 / 7 m). The range-attack card shows the measured distance with the scene unit ("4 m").
- Labels: Weight (kg), Capacity (kg), Max Capacity (kg), Contents (kg), Range (m), Move (m). The Light Picker source now uses metres (candle 2 / 1 m, torch 4 / 2 m, lantern 6 / 3 m).
- The old import scripts in `scripts/imports/` still hold the old units; do not re-run them after the conversion.

### Fixes
- Container weights on the Containers tab and the container sheet are rounded ("0.8049999999999999 / 1" showed floating-point noise).

## 1.0.33-beta - 2026-09-28

### Combat
- **New melee reaction: Riposte** (for playtesting; Counterstrike stays for now). A fifth button on the melee attack card, next to Counterstrike; not offered against missiles. The dialog takes a weapon, its aspect and a modifier; the target is the weapon's ASL plus the usual defense situationals (Stunned, Outnumbered), capped at 95.
  - **Only a real weapon ripostes:** no shields (by the isShield flag or by name) and no natural weapons or body parts (WQ 0: Fist, Bite, Claws, Horns …). A bite or claw cannot parry a blade. Anyone can still riposte an ordinary animal's attack with their own weapon.
  - **Resolution:** the better success level strikes (2d6 on S, 3d6 on CS) and the other side's blow is turned aside. On the same success level (S/S, CS/CS) the **higher roll** wins; the card says so ("Riposte wins the tie: 68 vs 42"). An identical roll is parried with no answer. Both failing: nothing. Attacker's / Defender's Opportunity from criticals as before; **no weapon clash**.
  - Riposte is the weapon of the better fighter: against a weaker foe it pays, against a stronger one Block is safer. The same restrictions as Counterstrike apply (Prone, Grappled, Defensive Stance …); the GM enforces them.
- **Tactical Advantage is now called Attacker's Opportunity / Defender's Opportunity** (formerly ATA / DTA) on the exchange card, its "Initiate …" button and the weapon-destroyed line, which now names the right side. Wording only; the mechanics are unchanged. The polearm reach attack will be called **Opportunity Attack** in the rules.

### Fixes
- The Counterstrike dialog preselected aspects from the actor's first weapon, even a broken one that is not in the list. It now uses the weapon the dropdown shows first (`promptDefense`, `combat.mjs`).

## 1.0.32-beta - 2026-09-28

### Rules
- **Invocations no longer cost Fatigue.** The god works the miracle; the invoker pays only Faith Points (CS 0, S −Circle, F 0, CF −Circle), as in Religion 3.1. Before, an invocation also added Fatigue (S +1, F +1, CF +2). Spells and psionic talents keep their Fatigue costs, since they are the caster's own mental effort (`rollInvocation`, `dice.mjs`).

## 1.0.31-beta - 2026-09-28

Fixes from the System setup review (`Scarmark_System setup.md`, findings F1, K14, F0, K5).

### Combat
- **Armor packed in a container no longer protects.** Only armor that is carried and *not* stored in one of the actor's containers counts as worn: it is summed on the Combat tab's Armor Locations table, subtracted from strikes and worn down by the AQ wear roll (`isWornArmor`, `combat.mjs`).
  - A spare helmet in a backpack still weighs, but no longer protects.
  - Missiles and weapons are unaffected, so arrows in a quiver still show on the Combat tab and can be shot.

### Active Effects
- **Override on a skill now sets its ESL.** An Active Effect change `system.mods.skill.<Skill Name>` of type **Override** now sets that skill's (or psionic talent's) ESL to the value outright, e.g. Antidote I = VITALITY 50, instead of adding the value on top of SL. Type **Add** stays a bonus. With several overrides on one skill the highest priority wins (`collectSkillOverrides`, `base-actor-schema.mjs`). The key picker's skill group now says "Add = bonus, Override = set ESL".

### Data maintenance (one-shot GM macros)
- `scripts/imports/fix-skill-key-case.js` rewrites every `system.mods.skill.<name>` effect key to the exact skill name (basal skills in ALL CAPS) in the system and world compendia, world items and actors, and unlinked tokens. Keys that differ only in case (VITALITY/Vitality, STEALTH/Stealth, AWARENESS/Awareness) did not add up; only one of them applied. "Report only" mode lists the changes first.
- `scripts/imports/fill-psionic-misfire.js` copies each psionic talent's "Misfire (CF)" paragraph from its Description into the empty Misfire field, so a Critical Failure posts the backlash to chat.
- `scripts/imports/rename-psionic-fatigue.js` puts each psionic talent's Fatigue cost in front of its name ("F3 Negation"), like spells carry their Level and invocations their Circle, and renames the results of the D100 Psionic Talents roll table to match.

## 1.0.30-beta - 2026-09-27

### Interface
- **Compendium sidebar without banner pictures.** Core shows every compendium as a 70px picture banner with white text on top, which was hard to read.
  - The Compendium tab now lists compendia as compact rows like Journal entries: type icon + name on the left, lock / ownership icons and the source package on the right.
  - Applies to all compendia (system, world and module).
  - Colours come from core's sidebar theme variables, so the rows follow the light and dark interface theme.
  - CSS only (`scarmark.css`); a page reload is enough.

## 1.0.29-beta - 2026-09-27

### Compendia
- **Renamed:** *Poisonings - Severe* → **Poisonings (Severe)**, *Poisonings - Combat* → **Poisonings (Combat)** (labels only; compendium IDs `poisonings` / `poisonings-combat` and all UUIDs are unchanged).
- **New empty Item compendium: Racial Traits** (`packs/racial-traits`), for the playable-race trait items. Foundry creates its database on the next start.
- Needs a Foundry server restart to pick up the manifest change.

## 1.0.28-beta - 2026-09-27

### Compendia
- **The Effects compendium is split into dedicated compendia.** Four of its folders are now their own ActiveEffect compendia at the top level: **Alcohol Effects** (6, was *Toxicity - Alcohol*), **Alcohol Hangover** (4, was *Toxicity - Alcohol Hangover*), **Poisonings - Combat** (7, was *Toxicity - Combat Poisons*) and **Potion Sickness** (2, was *Toxicity - Potions*).
  - Every effect keeps its ID and content; only its compendium changed.
  - Nothing in the system or in other compendia linked to them (alcohol and potion items carry their own copies of the effects). **Effects** keeps the two *Outnumbered* effects.
- **Poisonings** is renamed **Poisonings - Severe** (label only; the compendium ID `poisonings` and all UUIDs are unchanged).
- The unused, empty `packs/poisonings` folder is removed (the compendium has read `packs/poisons` since 1.0.25).
- Needs a Foundry server restart to pick up the new compendia.

## 1.0.27-beta - 2026-09-27

### Documentation
- **A time-keeping module is now strongly recommended.** Many Scarmark Active Effects (consumables, alcohol, poisons, diseases…) are timed and only expire when in-game world time moves forward, which Foundry cannot do on its own. The README explains this and lists the tested modules, Simple Calendar Reborn and SmallTime. Both are also declared under `relationships.recommends` in `system.json`, so the manifest carries the recommendation too. No rules or data changed.

## 1.0.26-beta - 2026-09-27

### System
- **`template.json` removed; document types are declared in `system.json`.** Foundry v14 deprecated `template.json` (package warning on every start, support ends in V16). The same 5 Actor and 12 Item types now live under `documentTypes` in the manifest. The old file only listed the types with empty bodies; all fields already come from the data models in `module/data/`, so existing actors, items and compendia are unchanged. Needs a Foundry server restart to pick up the new manifest.

## 1.0.25-beta - 2026-09-27

Fixes from the pre-play system audit.

### Fixes
- **Active Effects no longer bake into Fatigue.** The 5-round combat Fatigue tick and every Invocation / Spell / Psionic roll added onto the *prepared* Fatigue, which already contains Active Effects (hangover, disease, poison +N; a stimulant's override 0). The effect was written into the stored base and stayed after it expired (or real Fatigue was wiped under a stimulant). All four now add onto the stored value via a shared `addFatigue` (`dice.mjs`, `combat.mjs`).
- **Weapon Clash / armor wear across owners.** An exchange resolves on the client that clicked the defense; a player blocking an NPC's attack could not mark the NPC's weapon broken (or wear an NPC shield) and the clash card never posted, and a player's Counterstrike silently skipped the NPC's armor wear.
  - Such updates are now relayed to the active GM through a user query (`scarmark.updateCombatItem`, limited to `system.broken` / `system.quality` on weapon/armor items).
  - Needs a GM online; otherwise a warning.
- **Invocations and Spells find their skill.** Matching is case-insensitive, and when the stored Religion / Magic Type doesn't match (common invocations set to "All", an empty field, an old spelling) the actor's only Religion / Magic skill is used; with several, a dialog asks which. The Esoterics tab shows the resolved skill and its ESL (`findEsotericSkill`, `dice.mjs`).
- **Not enough Faith Points:** invoking with fewer FP than the Circle now asks for confirmation instead of silently flooring FP at 0 (Pious Acts can still be performed at 0 FP).
- **Mend Roll target capped at 95** like every other d100 test (Endurance × Mend ≥ 100 could not fail).
- **Poisonings compendium was empty.** Its content (8 lingering poisons) lived in the unregistered `packs/poisons`; the compendium now points there (`system.json`). The empty `packs/poisonings` folder is unused and can be deleted.
- Missing label `SCARMARK.ArmorLocation.new` (a new Armor Location was named after the i18n key).

### Rules
- **Spells follow the Arcane Rules.** Level penalty is −5 per Level **above 1** (L1 −0 … L6 −25, was Level × 5), shared by the cast roll and the Esoterics tab (`SCARMARK.spellLevelPenalty`). Fatigue: **CS / S 0, F +1, CF +2** (was MS +1 / MF +2 / CF +3). The card reminds of the −1 rune charge on F/CF and of Misfire + Aura test on CF.
- **Outnumbered is fixed:** Outnumbered by 2 = **−20**, by 3 (or more) = **−30** on all defenses (was −10 per extra attacker).
- **Stunned = defense −30.** New generic mod `system.mods.defense` lowers every defense roll (Block, Dodge, Counterstrike; melee and missile), also offered in the effect-key picker. Stunned now uses only this; before it lowered Block but not Dodge (DODGE is a Combat skill) or Counterstrike, and wrongly took −30 off all Physical skills. Tokens already Stunned keep the old values until the status is toggled off and on.

## 1.0.24-beta - 2026-09-26

### Sheets
- **Item Description editors now fill the whole sheet and grow/shrink with it.** On Gear, Skill, Psionic, Trait, Spell and Invocation sheets the Description editor (and the Psionic Misfire) takes all the height left in the window, instead of staying a fixed 150px box with empty space below.
  - Two editors on one page (Psionic) split the space evenly.
  - The editor keeps a 150px minimum, so a very short window scrolls instead of crushing it.
  - One generic flex rule covers every item sheet, replacing the old Spell/Invocation-only one (`scarmark.css`); all other spacing is unchanged.
- **Default sheet heights raised so the editor fits on open:** Gear 460 → 660, Psionic 680 → 760, Spell and Invocation 480 → 520.

## 1.0.23-beta - 2026-09-26

### Sheets
- **Prototype Token button in the actor sheet header.** The (Prototype) Token control is now a one-click icon next to the ⋮ menu on every actor sheet (`_renderFrame`, `actor-sheet-base.mjs`). It reuses core's own header control, so it opens Prototype Token on a world actor and Configure Token on an unlinked token's actor; owners only. The ⋮ menu entry stays.

## 1.0.22-beta - 2026-09-26

### Fixes
- **Actor sheets (Character / NPC / Creature) failed to open since 1.0.20: the real cause.** `#prepareCombat` read the stored Fatigue through `src`, a local variable of `_prepareContext` that is out of scope there, so every actor with a combat block threw a `ReferenceError` while rendering (Container actors skip that block and still opened). It now reads `this.document._source` directly (`actor-sheet-base.mjs`). The 1.0.21 rename stays as a harmless cleanup.

## 1.0.21-beta - 2026-09-26

### Fixes
- **Actor sheets failed to open after 1.0.20.** The stored-value context was published as `context.source`, overwriting the key core DocumentSheetV2 sets to the full `_source` and relies on. Renamed to `context.sourceSystem` (`actor-sheet-base.mjs`, `header.hbs`).

## 1.0.20-beta - 2026-09-26

### Fixes
- **Active Effects no longer stack onto attributes every time any sheet field is edited.** The attribute base inputs (and Fatigue, Move) rendered the *prepared* value, i.e. already raised by Active Effects (race traits, potions...).
  - Because the sheet submits the whole form on any change, editing one field (e.g. Comeliness) wrote every effect-boosted value back as the new stored base, so the effect was applied again on top: +1/+2 creep on all affected attributes with each edit.
  - Editable inputs now show the stored `_source` value; effective totals are unchanged on display (`actor-sheet-base.mjs`, `header.hbs`, `combat.hbs`; covers Character, NPC and Creature sheets).
- **Existing actors are not auto-repaired:** actors edited before this fix may already carry inflated attribute bases. The base input now shows the real stored value next to the effective one, so correct it by hand.

## 1.0.19-beta - 2026-09-26

### Sheets
- **Every effect on the actor Effects tab now has a delete button**, including effects transferred from an owned item (race traits, gear). Those ask for confirmation first, since deleting strips the effect from that item on this actor (the compendium original is untouched). The source column now shows the item's name instead of "None" for item-transferred effects (`effects.hbs`, `actor-sheet-base.mjs`).

## 1.0.18-beta - 2026-09-25

### Sheets
- **Impact is now in the Active Effect key picker** (Combat group, `effects.mjs`), so `system.mods.impact` no longer has to be typed by hand. The key already existed in `SCARMARK.effectKeys` but was missing from the dropdown list.

## 1.0.17-beta - 2026-09-25

### Fixes
- **Impact modifier (`system.mods.impact`) now applies only to Close Combat and Unarmed Combat strikes.** It was added to every damage strike the actor dealt, including Ranged Combat missiles (bows, crossbows).
  - The bonus now follows the striking weapon's `associatedSkill` (`IMPACT_SKILLS`, `combat.mjs`): melee attacks, counterstrikes and thrown missiles that roll Close Combat keep it; Ranged and Arcane Combat get none.
  - The automatic limb strike after a body-part clash follows the striker's weapon (none when a missile was blocked).
  - Range attack cards posted before this update carry no skill and resolve without the bonus.

## 1.0.16-beta - 2026-09-25

### Sheets
- **Drag-to-sort items.** Every item list on the actor sheets (Gear, Weapons, Missiles, Armor, Runes, container contents, Skills per category, Spells, Invocations, Psionics, Traits, Combat tables) can be re-ordered by dragging a row with the left mouse button onto another row of the same list; a red line shows whether it lands above or below.
  - The order is stored in the item's `sort` and all lists now render by it (`_onSortItem`, `actor-sheet-base.mjs`).
  - Dragging an item inside a container no longer drags the whole container.
- **Journal fills the whole tab** and grows/shrinks with the resized sheet (`scarmark.css`).

### Fixes
- **Effects tab: clicking an effect transferred from an item (e.g. a racial trait) now opens it.** The edit action only looked at the actor's own effects; it now uses the same lookup as toggle/delete (actor + owned items).

## 1.0.15-beta - 2026-09-25

### Fixes
- **Weapon Clash no longer fires on an attack that never landed.** The WQ check ran on *any* successful block, even when the attacker had failed (e.g. a Critical Failure / Missile Gone Wild still made the defender's shield test and could break it).
  - It now runs only on a true **Block result**: a successful attack stopped by a block of the **same** success level (MS/MS or CS/CS) (`isBlockResult`, `combat.mjs`).
  - A failed attack never reaches the guard, an attack that beats the block goes through, and a CS block against an MS attack is a clean parry.
  - Applies to melee and to missiles blocked by a shield (the impact ≥ 5 gate stays).
  - This also removes the contradictory double Tactical Advantage (defender's DTA + attacker's "opponent's weapon broke" TA) on one card pair.

### Rules
- **Weapon Clash rebalanced.** The 3d6 WQ test now destroys only on **3d6 ≥ WQ + 4** (`WQ_BREAK_MARGIN`, was 3d6 > WQ).
  - Weapons still take no partial damage (D.'s 2026-08-11 rule); a **shield** now wears (**WQ −1**, never below 1) only when the roll **exceeds its WQ**, instead of on every block it survives.
  - Lower-WQ item still tests first; a destruction still stops the cascade and grants the opponent a TA.
  - Per-clash destruction chance: WQ 9 26 % · 10 16 % · 11 9 % · 12 5 % · 13 2 % · 14 0.5 % · 15+ never.
  - Simulated exchanges until the first destruction (ASL/DSL 50/50 · 70/60 · 85/75), before → after: Sword II 12 vs Round Shield 10 **3 → 20 · 2.5 → 12 · 2 → 8**; Sword II vs Sword II **4.5 → 63 · 3.7 → 38 · 2.9 → 25**; Club 9 vs Sword I **2.6 → 17 · 2.2 → 11 · 1.7 → 7**; Longsword III 14 vs Kite Shield 12 **4.6 → 48 · 3.8 → 29 · 3 → 19**.
  - Clashes also happen on only 17-44 % of attacks (was 50-75 %).
  - Shields are the sacrificial part, cheap weapons still break noticeably sooner.
- **Counterstrike trades blows on a tie.** On an equal success level (MS/MS, CS/CS) **both** sides now strike; before, only the defender did, which made Counterstrike strictly better than Block for almost every weapon (Attack ≥ Defense).

## 1.0.14-beta - 2026-09-24

### Fixes
- **SmallTime date now matches Simple Calendar Reborn.** SmallTime reads the core `game.time.calendar`, whose default Simplified Gregorian config (`leapStart: 8`) decomposes world time with leap cycles starting at year 7, so 1408 came out as a non-leap year and the date ran 2 days ahead of Simple Calendar (leap years 0, 4, 8 …).
  - The system now sets `CONFIG.time.worldCalendarConfig.years.leapYear.leapStart = 0` at init (`scarmark.mjs`), which is self-consistent in core and identical to SC's leap rule.
  - Keep Simple Calendar's Leap Year rule at Custom / every 4 / Starting Year 0.

## 1.0.13-beta - 2026-09-22

### Rules
- **Burden is now halved at source and no longer touches the senses.** The attribute/skill penalty model was reworked so armour and load stop crippling raw physique, while the shown Burden stays a clean, 1:1 number (`config.mjs`, `base-actor-schema.mjs`, `dice.mjs`):
  - **Burden is halved at source**: the full physical strain (Fatigue + Heavy Bleeding + WL + Encumbrance + up + pp) is divided by **2** (`floor`, `SCARMARK.BURDEN_DIVISOR`) before it becomes the stored `system.burden`. **The number shown on the sheet IS the penalty**, applied **1:1** to both attributes and skills - no more "shows 4, subtracts 2" split. A knight in basic kit (raw load **4**) now shows **Burden 2** and loses **-2 STR / -2 skill**, not 4.
  - **Only STR / STA / DEX / AGL** are burden-attributes (`SCARMARK.burdenAttributes`). **EYE / HRG / SML / VOI** were removed from the Burden line and fall through to the **MENTAL** penalty (Fatigue + Heavy Bleeding) - a heavy pack or a wound no longer lowers eyesight, hearing, smell or voice; only exhaustion/bleeding still dulls them.
  - **Shock Roll is unchanged.** It no longer derives from `Burden − Encumbrance` (which the halving would have broken); it reads a new `system.shockStrain` = Fatigue + Heavy Bleeding + WL + up + pp (full value, no load, no halving) - identical dice to before.
  - No data migration needed (all derived at prepare time). Tune with `SCARMARK.BURDEN_DIVISOR` (2 = half, 1 = old full-Burden behaviour, 3 = a third).

## 1.0.12-beta - 2026-09-22

### Rules
- **Combat Fatigue now ticks every 5 rounds instead of every 3.** The auto-Fatigue sweep (`applyCombatRoundFatigue`, wired to `updateCombat`) gives each non-defeated combatant +1 Fatigue when the tracker advances into a round that is a multiple of `FATIGUE_ROUND_INTERVAL` - raised from **3** to **5** (`combat.mjs`), so prolonged fights wear combatants down more slowly (+1 at rounds 5, 10, 15 …). No data migration needed.

## 1.0.11-beta - 2026-09-22

### Content
- **New "Scarmark Journal" compendium** (`packs/journal`, type `JournalEntry`) - a home for the system's lore, rules and reference journal entries. Registered in `system.json`; Foundry initialises the empty LevelDB pack on the next world load (reload with F5 after updating), then journal entries can be dropped into it.

## 1.0.10-beta - 2026-09-21

### Content
- **New "Scarmark Merchants" compendium** (`packs/merchants`, type `Actor`) - a home for merchant / lootable container actors (trade & loot). Registered in `system.json`; Foundry initialises the empty LevelDB pack on the next world load (reload with F5 after updating), then merchant actors can be dropped into it.

## 1.0.9-beta - 2026-09-21

### Content
- **New "Scarmark Actors" compendium** (`packs/actors`, type `Actor`) - a home for the system's prebuilt actors (NPCs, creatures, animals, and future imports). Registered in `system.json`; Foundry initialises the empty LevelDB pack on the next world load (reload with F5 after updating), then actors can be dropped into it.

## 1.0.8-beta - 2026-09-18

### Rules
- **Mastery cap: ESL ≥ 100 rolls as 95.** Every d100 success test now caps its target (ESL/EML, after all modifiers) at **95** (`SCARMARK.ESL_CAP`), so even a master with an effective level of 100+ keeps a **5% failure chance** (rolls 96-00), of which **1% is a Critical Failure** (a rolled 00).
  - Previously such a character could not fail at all - a rolled 00 even read as a Critical *Success*.
  - Applied at each target's computation (new `capTarget` helper in `chat.mjs`) so the same capped value drives both the outcome and the chat card ("Target: 95").
  - Covers **skill, attribute, invocation, spell and psionic tests** (`dice.mjs`) and **melee/missile attack, defense (dodge/block/counterstrike) and Fumble/Stumble** (`combat.mjs`).
  - Non-d100 tests are untouched: the **Shock Roll** (Nd6 vs Endurance) never caps.
  - The **Mend Rate Roll** (d100 vs Endurance × Mend) is deliberately left uncapped for now - pending a call on whether healing should also keep a guaranteed-failure margin.

## 1.0.7-beta - 2026-09-18

### UI / Theming
- **Spell & Invocation sheets grow their Description editor.** These single-page esoteric sheets now lay out as a full-height flex column, so the **Description** (ProseMirror) editor expands to fill the window when you enlarge/stretch the sheet instead of staying a fixed, cramped size - and shrinks back with its own internal scroll on a small sheet.
  - The Note/text inputs also take the full sheet width.
  - Scoped to `.invocation-body` (worn by both the spell and invocation bodies) in `css/scarmark.css`; the editor's internals stay core-Foundry styled (only its flex height is set, avoiding the visibility/editing breakage past direct height styling caused).
  - Reload Foundry (F5) after updating.

## 1.0.6-beta - 2026-09-17

### Content
- **New "Arcane" compendium** (`packs/arcane`, type `Item`) - the magic-school counterpart to **Invocations**, holding `spell` items whose **Magic Type** is the Arcane convocation. Registered in `system.json`; Foundry initialises the empty pack on the next world load (reload with F5 after updating), then Arcane spells can be added to it.

## 1.0.5-beta - 2026-09-17

### Combat
- **Armor Piercing (Bodkin) by name.** A weapon or missile whose name matches `SCARMARK.armorPiercingNames` (`/bodkin/i`) now **halves the struck location's Point (piercing) armor** on a piercing strike - no per-item flag, so "Bodkin Arrow", "Bodkin Bolt" and any future Bodkin item work automatically. Threaded from attack declaration through `postStrike` (melee, missile, and counterstrike); the strike card marks it "− N (AP)". Extend the regex to add more AP keywords.
- **"Missile Gone Wild" on a ranged critical failure.** A CF on a ranged attack now posts a flavour line on the result card. Placeholder for now - a mechanical consequence (RollTable) is still to be designed.

## 1.0.4-beta - 2026-09-17

### Combat
- **Armor durability (AQ) wear, with a 50/50 gate.** A strike that lands on an armored location now runs a **50 % system roll** to decide whether the armor takes wear; on a hit, the **highest-layer covering piece with AQ ≥ 1 loses 1 AQ** (down to 0 = destroyed).
  - The coin-flip means not every blow ruins gear, so players aren't perpetually repairing.
  - Natural armor (AQ −1) and already-destroyed pieces (AQ 0) never wear, and a **destroyed piece (AQ 0) no longer provides protection** - both in combat resolution and on the Combat-tab Armor Locations table.
  - Wear applies wherever a blow lands on armor (weapon strike, counterstrike, creature paw, and the Injury Roll), and the outcome is shown on the strike card ("Armor wear: … AQ 12 → 11" / "Armor holds (no wear)").
  - Implemented in the shared `wearArmor` + `armorProtection` (combat.mjs); only the owner/GM client applies the wear.

## 1.0.3-beta - 2026-09-17

### Combat
- **Injury Roll (non-combat damage).** The Combat tab's **Injury** entry is now a live button (was a dead placeholder).
  - It opens a dialog for **Aspect + Total Damage + Location zone (High / Mid / Low)**, rolls a struck Armor Location weighted for that zone, subtracts the location's armor for the aspect, and resolves the wound through the same pipeline as a weapon strike - a strike card with **Add Wound** (and any forced Fumble/Stumble).
  - Use it for traps, falls, or any damage a GM rules outside the attack flow.
  - `rollStrikeLocation` gained a zone argument; the shared wound/card logic was factored into `resolveWound` (used by both `postStrike` and the new `rollInjury`).

## 1.0.2-beta - 2026-09-17

### Combat / Statuses
- **Custom status effects with real mechanics.** Five Scarmark conditions are now registered as toggleable token statuses that carry Active-Effect `changes` into the `system.mods.*` pipeline (`module/helpers/statuses.mjs`): **Prone** (skills −20; melee-vs-you +20; missile-vs-you −20), **Grappled** (skills −20), **Pinned Down** (skills −30; melee-vs-you +30; missile-vs-you −30), **Entangled** (skills −30), **Stunned** (defense −30, i.e. Block + Dodge).
  - "Skills" = Combat + Physical + the three Esoteric categories; lowering Combat skills covers both ASL and DSL.
  - Prone/Stun reuse (override) core Foundry's `prone`/`stun` ids; Grappled/Pinned Down/Entangled are new.
  - Movement-halving (Prone/Entangled) and "lose your action" (Stunned) stay table rulings - Foundry can't gate token movement/turns on an effect.
  - Blinded/Burning/Unconscious/Restrained/In Cover remain core / case-by-case.
- **"Attacks against a prone/pinned target" is automated.** Two new mod keys, `system.mods.incomingMelee` / `system.mods.incomingMissile`, are read at attack-declaration time and folded into the attacker's ASL (shown as "vs status ±N" on the attack card). Added to `buildMods()` and the effect-key picker.
- **Fumble / Stumble tests fire from the hit location.** When a strike **wounds** (WL > 0) a weapon-arm joint (Hand / Forearm / Elbow) the strike card offers a **Fumble Test** (DEX ×5); a wound to a leg joint (Foot / Calf / Knee / Thigh) offers a **Stumble Test** (AGL ×5).
  - The victim's owner rolls from the card: a failed **Stumble** auto-applies **Prone**; a failed **Fumble** flags a possible weapon-drop (left to player + GM, per the rules - no auto-disarm).
  - Trigger locations are `SCARMARK.fumbleTestLocations` / `stumbleTestLocations` (deliberately narrower than the existing `risk.fumble/stumble` targeting-bias flags).
  - Fully-armour-stopped hits (WL 0) do not trigger a test.

## 1.0.1-beta - 2026-09-17

### UI / Theming
- **Light theme support for all Scarmark sheets and cards.** Previously every colour in `css/scarmark.css` was a hard-coded dark value, so switching Foundry's UI **Color Scheme** to *Light* left sheets unreadable (dark text on the still-dark sheet background, mismatched native controls).
  - The whole stylesheet was refactored onto a set of semantic `--sm-*` CSS variables with two palettes: the original **dark** palette (unchanged values, now the default/fallback) and a new **light** parchment palette (warm off-white surfaces, near-black text, deepened red/amber/green/blue accents so they stay legible on light).
  - The palette follows Foundry's theme automatically - it keys off the `theme-light` / `theme-dark` classes Foundry v13+ puts on `<html>` and each application window, so Scarmark now tracks whatever you pick in **Settings → Color Scheme** (interface *and* per-window), and a window explicitly kept dark while the interface is light stays dark.
  - No markup or template changes; reload Foundry (F5) after updating.

## 1.0.0-beta - 2026-09-16 - First Beta

First public **Beta**, promoted from the local build for live playtesting with players. It bundles the complete local system as one release (everything through 0.5.20 below) plus the pre-Beta polish listed here. The game server (Molten) receives builds by **manual upload from the development PC** after local testing; the PC install stays the development playground.

### Combat
- **Actionable ATA / DTA (Tactical Advantage).** A Tactical Advantage now posts an **Initiate Attacker's / Defender's Tactical Advantage** button on the result card; the winning side selects its token, targets the foe, and clicks to launch a classic attack.
  - New rule: a **Critical** creates a TA (Critical Success for its own side, Critical Failure for the opponent); **matching** criticals on both sides cancel (CS vs CS and CF vs CF yield nothing), while a **CS vs CF** still awards the TA to the favoured side.
  - TA is now also evaluated when the defender chose **Ignore**.

## 0.5.20 - 2026-09-13

### Combat
- **Auto Fatigue over time (`applyCombatRoundFatigue`).** Every 3rd combat round (round 3, 6, 9 …), each non-defeated combatant that has a Fatigue resource automatically gains **+1 Fatigue** - the "Cena boje" rule (1 round ≈ 1 minute → +1 Fatigue per 3 rounds).
  - Wired to the `updateCombat` hook; runs only on the single active GM (fires once, not once per client), guards with a per-combat `lastFatigueRound` flag so stepping a round back and forth never double-applies, resolves each combatant via `combatant.actor` (so **unlinked NPC tokens** work) and dedupes a linked actor shared by two combatants.
  - Stat-less actors (Container) and defeated combatants are skipped.
  - Posts a public chat note listing who tired.
  - Cadence is the constant `FATIGUE_ROUND_INTERVAL` in `module/helpers/combat.mjs`.

## 0.5.19 - 2026-09-08

### Gear / Artifacts (Runes)
- **New "Rune" flag on gear** (`system.rune`) - a checkbox next to Artifact on the Gear item sheet. When checked, the item lists in a dedicated **Runes** section on the Character/Creature Gear tab (between Missiles and Armor) instead of general Gear. Runes stay `gear` items, usually also artifacts carrying charges. The Runes section's **+Add** (`addRune`) creates a rune-flagged, artifact-active gear item pre-set to 3 charges.
- **Quick-edit Charges on the Gear tab.** Artifact items (Gear, Runes, Weapons) show an editable **Charges** field inline that writes straight to `system.artifact.charges`. Charge spend stays **manual** (no auto-decrement); which rune binds to which spell is tracked by hand (rename the rune / use Notes).
- **Gear item sheet tidy:** Description moved to the bottom (after the artifact fields); the artifact **Ego/Will** field relabelled **Ego**.

## 0.5.18 - 2026-08-29

### Effects / Combat
- **New "Impact" effect key** (`system.mods.impact`).
  - An Active Effect can now add (or subtract) flat damage **Impact** to all of an actor's strikes - used by racial Traits (e.g. Red Elf Blood Frenzy +1, Halfling −1), potions that boost Impact, and later Invocations/Magic.
  - `buildMods()` gains an `impact` accumulator; the melee/missile auto-combat `postStrike` adds the attacker's `mods.impact` into effImpact (shown on the strike card, e.g. `Edge 5+1 + 4 − 3`), and the manual "Other Weapon Damage" dialog pre-fills its additional-impact field with it.
  - Added to the effect change-key picker and `SCARMARK.effectKeys`.

## 0.5.17 - 2026-08-28

### Content
- **Removed the Documents and Food and Drinks compendia** (`packs/documents`, `packs/food-and-drinks`) - their content was folded into the Gear compendium. Unregistered from `system.json` and the pack folders deleted. Reload Foundry after updating.

## 0.5.16 - 2026-08-28

### Content
- **Four new empty compendia:** **Gear** (`packs/gear`, Item), **Gear (Funny & Useless)** (`packs/gear-funny`, Item) for the goblin junk, **Services** (`packs/services`, Item), and **Scarmark Scenes** (`packs/scenes`, **Scene**). They ship empty; populated by hand from world content (gear/goblin items via `import_gear_equipment_macro.js`, services via `import_gear_services_macro.js`; scenes built in Foundry). Reload Foundry after updating so the new packs register.

## 0.5.15 - 2026-08-27

### Content
- **New empty Item compendium: Alchemy** (`packs/alchemy`).
  - Populated by hand from world Items created by `import_gear_herbs_macro.js`, a one-shot importer generated from the Gear.xlsx "Herbs" tab (40 items: crafting reagents, signature/poison herbs, exotic spices, tea/coffee/cocoa raw goods, Herbalist Kit, and the recreational smokeables).
  - Reagents import as plain `gear`; **Tabacco (common/luxury) and Weed** are consumable gear with an embedded Active Effect (Apply-to-Actor OFF); their Effect strings parse to the full mods key set (attributes, `system.mods.skills.<category>`, `system.mods.injury`, `system.mods.skill.<Name>` - so Weed's "Arcane +10" targets the Arcane skill).
  - Narrative-only effects (Magic Mushrooms) keep their text in the description with no Active Effect.
  - All items land in one "Alchemy" folder to sub-folder inside the compendium.
  - Reload Foundry after updating so the new pack registers.

## 0.5.14 - 2026-08-27

### Content
- **New empty Item compendium: Food and Drinks** (`packs/food-and-drinks`).
  - Populated by hand from world Items created by `import_gear_food_macro.js`, a one-shot importer generated from the Gear.xlsx "Food and Drinks" tab (25 items: alcohol, wine, coffee/tea/chocolate, food, rations, fodder).
  - Rows with an Effect become **consumable `gear` items with an embedded Active Effect** (Apply-to-Actor OFF, so it only triggers on Consume); the effect's changes are parsed from the sheet's Effect/Duration columns using the alcohol-macro key conventions (attributes, `system.mods.skill.<Name>`, `system.resources.fatigue`).
  - All items land in one "Food and Drinks" folder for you to sub-folder inside the compendium.
  - Reload Foundry after updating so the new pack registers.

## 0.5.13 - 2026-08-27

### Content
- **Three new empty Item compendia: Currencies, Documents, Valuables** (`packs/currencies`, `packs/documents`, `packs/valuables`). They ship empty; content is imported by hand from world Items. The world Items are created by `import_gear_currency_macro.js`, a one-shot importer generated from the Gear.xlsx "Currency and Valuables" tab (coins, gems, metals, documents, timekeeping/navigation, holy items). Container-noted rows (Scroll Case, Map Case, Reliquary) are created as `container` items; the rest as `gear`. Reload Foundry after updating so the new packs register.

## 0.5.12 - 2026-08-23

### Injuries
- **Mend Rate Roll.** The Mend value is now clickable - on the actor Combat-tab injuries list and on the injury item sheet (a d20 icon next to Mend Rate).
  - It rolls d100 vs a **fixed target = Endurance × current Mend Rate**, with a dialog offering only a situational **Modifier**.
  - Outcome adjusts Wound Level: **CS −2, MS −1, MF 0, CF +1**; when WL reaches 0 the wound is **healed** (item removed) and a chat card reports the result.
  - MRN (Mend 0) is narrative and does not roll.
  - `rollMendRate` in dice.mjs; wired as the `rollMend` action on both sheets.

## 0.5.11 - 2026-08-23

### Content
- **New system compendium: Poisonings** (`packs/poisonings`, Item type) for the lingering (Injury-type) poisons. Combat poisons ship as short round-duration Active Effects in the existing Effects compendium. Populated from `Scarmark_Vitality Skill.xlsx` (Poisons sheet) via `import_poisons_macro.js`. Reload Foundry after updating so the new pack registers.

## 0.5.10 - 2026-08-23

### Content
- **New system compendium: Diseases** (`packs/diseases`, Item type). Holds the disease afflictions as classic Injury items (Wound Level + Mend Rate) carrying an embedded symptom Active Effect. Populated from `Scarmark_Vitality Skill.xlsx` (Diseases sheet) via `import_diseases_macro.js`, which now writes straight into the compendium. Reload Foundry after updating so the new pack registers.

## 0.5.9 - 2026-08-22

### Penalty system (reworked)
- **Replaced UP/PP with a Fatigue / WL / Burden model** that is easier for players to read and splits penalties by source. The sheet header now shows three auto-filled fields - **Fatigue**, **WL** (total Wound Level) and **Burden** (Fatigue + WL + Encumbrance + Heavy Bleeding) - instead of Strain/Burden (UP/PP).
- **New penalty semantics:** Fatigue affects both physical and psychical; **WL** (injury) and **Encumbrance** affect only physical; **Heavy Bleeding** now behaves like Fatigue (hits both mind and body). This lets some injuries (e.g. poisonings) also carry Fatigue to add a mental component.
  - **Physical attributes** (STR, STA, DEX, AGL, EYE, HRG, SML, **VOI**) → reduced by Burden.
  - **Psychical attributes** (INT, AUR, WIL) → reduced by the mental penalty (Fatigue + Heavy Bleeding).
  - **COM and MOR are now exempt** from all injury/fatigue penalties (attractiveness and morality don't degrade with wounds).
  - **Physical & Combat skills** → Burden; all other skill classes (incl. psionic) → mental penalty. Applied at ×1 (`SCARMARK.PENALTY_PER_LEVEL`; the traditional ×5 kept out to preserve combat balance). This also removes the old double-count bug (skills previously subtracted UP+PP).
- **Shock Roll** now rolls (Fatigue + Heavy Bleeding + WL)d6 vs Endurance (Burden minus Encumbrance - load never causes shock).
- Effect keys relabelled: `system.mods.injury` = Injury Level/WL (physical only), `system.mods.up` = Strain (mental + physical), `system.mods.pp` = Burden (physical only).

## 0.5.8 - 2026-08-22

### Effects
- **New "Injury Level" effect key** (`system.mods.injury`).
  - An Active Effect can now add simulated Injury Levels that feed the Injury total and Universal Penalty exactly like a real wound - but, being an effect, they clear when the effect expires and take **no Mend Roll**.
  - Intended for wound-like conditions that resolve on their own (e.g. self-clearing poisons).
  - Added to the effect change-key picker (Penalties / Resources group) and to `SCARMARK.effectKeys`; `buildMods()` gains an `injury` accumulator and `applyDerivedCombat` folds it into the Injury total.

## 0.5.7 - 2026-08-22

### Injuries
- **Mend Rate is now a dropdown (1-6 or MRN).** The injury Details tab replaces the free-number Mend Rate input with a select: **1-6** = Healing Rate H1..H6 (a Healing Roll every 5 days reduces Injury Levels), and **MRN** ("Mend Rate: Narrative", stored as 0) = no mechanical Healing Roll, recovery adjudicated by the GM (fresh untreated wounds, trivial scratches, instant potion/miracle heals). Added `SCARMARK.mendRates` / `SCARMARK.mendLabel` and a derived `mendLabel`; `system.mend` is now capped at 6.

## 0.5.6 - 2026-08-17

### Injuries
- **Injury items gained an Effects tab.** The injury sheet is now a two-tab sheet (Details + Effects) instead of a single panel, so poisons, infections and diseases can ride an injury as Active Effects (e.g. a poison wound carrying a VITALITY penalty, a disease carrying attribute penalties). The Details tab keeps the lean Wound Level / Severity / Mend Rate / Heavy Bleeding / Note layout.

## 0.5.5 - 2026-08-17

### Skills
- **Attribute → Skill ESL propagation**: a change to an attribute from an Active Effect (attribute potion, injury, buff/debuff) now shifts every dependent skill's ESL by **+5 per point of Skill-Base change**, regardless of trained SL.
  - Computed as `round(SBdelta × 5)` where SBdelta is the current (AE-applied) Skill Base minus the stored/source Skill Base, so only effect-driven attribute changes propagate (permanent attributes cancel out).
  - Applies to skills and psionic talents; weapon ASL/DSL inherit it via their associated combat skill.
  - Makes attribute-boosting potions actually improve the skills they should.

## 0.5.4 - 2026-08-16

### Content
- Adds an empty **Invocations** compendium (Item) for the invocation library.

## 0.5.3 - 2026-08-16

### Esoterics
- **Psionic Misfire**: psionic talents gained a **Misfire** field (edited on the item sheet); on a **Critical Failure** the talent's misfire backlash is posted to the roll's chat card.

### Content
- Registers three more compendia: **Psionic Talents** (Item), **Scarmark Macro** (Macro), **Scarmark Tables** (RollTable).

## 0.5.2 - 2026-08-16

### Esoterics
- **Post-to-chat button** (chat bubble) on the Esoterics tab for Spells, Invocations, and Psionic Talents - whispers the item's Description privately to the GM and the character's owner. Sits after Notes, before Edit/Delete.
- **Editable values on the sheet**: Spell Level, Invocation Circle, and Psionic SL are now inline-editable inputs. Psionic table reordered to **SB · SL · ESL · Fatigue** (Fatigue now follows ESL as the cost).
- New macro **Initiate Psionic Talent** (`game.scarmark.initiatePsionicTalent()`): pick a talent from a dropdown, add a Modifier, and roll it.

## 0.5.1 - 2026-08-16

### Compatibility
- Verified against **Foundry v14 Stable (Build 366)**; no breaking changes required.
- Migrated the last deprecated v13 globals off the shim: `TextEditor.enrichHTML` → `foundry.applications.ux.TextEditor.implementation.enrichHTML` (5 sheets), and `FilePicker` → `foundry.applications.apps.FilePicker.implementation` (portrait picker on actor + item sheets).

## 0.5.0 - 2026-08-15

### Actors
- New **NPC** actor type - a simplified Character (13 attributes + Race, no Journal / Sunsign / date of birth / Birthplace).
- New **Animal** actor type - a Creature variant for four-legged beings (own type for future quadruped Armor Locations).
- New **Container** actor sheet - a stat-less loot chest / stash with a single Contents tab (Gear-tab layout) and an editable Max Capacity.
- **Auto-setup on creation**: new Characters/NPCs/Creatures get the humanoid Armor Location set (26); Animals get the quadruped set (9). Base skills are copied from the Skills compendium per actor type.
- Dragging an item from one actor onto another (or a Container) now **moves** it instead of copying; drops from the world/compendia still copy.

### Combat
- **WQ-check-on-block** (weapon breakage): on a successful block the weapons meet - a body part triggers a #2 blunt self-strike (clean parry on a CS), real weapons test 3d6 vs WQ (lower first), a surviving shield wears down, a broken weapon hands its opponent a Tactical Advantage.
- Weapons gained an **Is Shield** flag and a **Broken** state (broken weapons are filtered from combat choices).

### Active Effects
- **Effect modifier engine** (`system.mods.*`): effects can now drive derived stats - Melee/Missile Attack, Melee Defense, per-category and per-skill EML, UP/PP, Encumbrance, Endurance, Outnumbered - plus Fatigue and Attributes on their base fields.
- A **key picker** dropdown in the Active Effect config (mod keys / attributes / skills), so keys need not be typed.
- **Consumables**: gear can be flagged consumable and gets a Consume button (Gear + Containers tabs) that applies its effects to the actor and spends one unit; timed effects expire and are removed automatically.
- Item effects transferred to an actor now show on the actor's Effects tab; a new **Effects** compendium (v14 ActiveEffect pack) provides a GM reserve of pre-made effects.

### Content & System
- Ships **Weapons**, **Armor**, and **Armor Locations** compendia with the system.
- Standardised sheet checkbox styling.
- Minimum Foundry compatibility raised to **v14**.
