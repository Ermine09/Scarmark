# Changelog

All notable changes to the Scarmark system, 1.4.0-beta and later. Older entries: [docs/archive/CHANGELOG-1.0-1.3.md](docs/archive/CHANGELOG-1.0-1.3.md). What is still to be tried in Foundry is tracked only in [docs/SMOKE_TEST.md](docs/SMOKE_TEST.md).

## Unreleased

### Changed

- 1.6.4: the co-author's Molten version (combat panel and initiative, new compendiums food, bags and traps) merged with 1.6.3.
- Czech interface: SL is shown as ÚD (Úroveň dovednosti) and ESL as ÚÚD (Účinná úroveň dovednosti). The English labels, the stored fields and the lang keys are unchanged.
- Race base sheets: the Vitality note of the Gnome and Dwarf sheets states the fixed SB 5 together with their roll modifier.

### Added

- Actor compendium `race-sheets` (Vzorové karty postav): a base Character and NPC sheet for every playable race.
- Natural weapons: new Impact values, and Kopyta III.

### Removed

- The one-shot world macros that have already run: cleanup-duplicate-actors, compendium-actors-to-world, create-race-sheets, remove-npc-templates, rework-weapons-and-ammo and update-natural-weapons (`scripts/imports`).
- The demo macros with their install and delete tools and `docs/DEMOS.md`, two duplicate test files, the old mannequin picture, undeclared pack folders and LevelDB repair leftovers.
- Compendium `actors`: the system ships no NPCs (they live in the world's Actors; a module of their own later).
- Compendium `racial-traits`: races are base sheets now.
- Compendiums `psionic-talents` and `arcane` (old psionics and spells). Items already on characters stay. The compendium `invocations` is labelled Zázraky.

### Fixed

- Adding an item to a character no longer throws an error in the weaker-poison check.

### Added

- The round card also names who gained Fatigue and who bled, and a player whose character bleeds heavily is told so in the combat panel.
- Dead and unconscious combatants are left out of the order and their turns are skipped.
- The combat tracker lists the creatures of the scene with a sword to add them, offers a surprise attack round; a held player move is put to the GM.
- The combat tracker no longer shows Roll all and Roll NPCs.
- A combat panel under the clock shows the round, whose turn it is and the fighters, with the GM's buttons.
- Outside combat heavy bleeding gets worse every 5 minutes of world time.
- The activity log shows a rolled initiative as total (skill + die).
- The time panel warns the GM who is bleeding heavily.
- The combat panel can be dragged anywhere, like the time panel, and offers only the living and conscious to add.
- Unconscious combatants are no longer rolled on joining or offered as surprise attackers; moving a token no longer redraws the combat lists.
- The movement lock also holds tokens of a combat that is not linked to the scene.
- The combat panel names who is acting, and a player can end their turn from it.
- Someone joining a running fight goes last in that round, with initiative 0.
- Initiative is rolled anew every round (1d100 + Initiative ESL, ties to the higher Agility) and posted as one numbered list without hidden tokens; it replaces core's per-combatant cards.
- Combat Fatigue is counted per combatant from the round it joined in, heavy bleeding per wound from the round it started.

- Compendiums Mok a krmě (`food`) and Zavazadla a pouzdra (`bags`), with what was in those folders of Výbava. The compendium Kejkle všeliké is gone: its folders are in Výbava.
- Compendium Pasti (`traps`) with the library traps, which left Gear, and six new ones: Propadlo, Vymrštěná větev, Šipková past, Pytel s vápnem, Závěsná smyčka, Jehla v zámku.

### Removed

- The one-shot import, fix and migration macros of `scripts/imports` (all but `migrate-wounds-1-5-0.js`, which the system runs itself), the content-building tools of `scripts/tools`, and their tests; the packs hold the content. A world that never ran an old migration cannot be upgraded with this version's files.
- The system compendiums Nemoci (its diseases are in Choroby) and Vymezená místa a pasti (empty).
- Unused code: six modules nothing loaded, an old backup file, unused CSS classes, two unused re-exports and the text of the old row folding arrow; also the old copies of the templates and styles under `scripts/`, the style sheets `responsive.css` and `betting.css` that were never loaded, and the unused table partial.

### Changed

- Templates: the edit and delete buttons of item rows, the Skill Base and Skill Level fields and the two barter lists are each written once, as partials. The sheets look the same.
- Patrols: the patrol runner is split into three files (`patrol-runner`, `patrol-way`, `patrol-behaviour`). Guards behave the same.
- Traps: the chat card goes roll by roll, each test followed by its messages, wounds and effects, and opens with what the character did without naming the trap.
- Traps: the library traps, their copies on the ready-made characters and the formulas that make them have new difficulties; their modifiers are unchanged.
- Traps: new difficulty for spotting, avoiding and disarming. The tier sets the chance of an average character (80, 60, 45, 30, 15, 5 %), and each point of an attribute, or 5 points of a skill, changes it by 2 %. A skill now counts by how high it is, and no trap roll goes below 5 %.

### Fixed

- Combat: a combatant with no Fatigue resource now takes Heavy Bleeding on the round tick.
- Keyboard: the icon links of the shop, workbench, calendar, patrol list, table attachments, effect, trap, region behavior and action editor windows can be reached with Tab and pressed with Enter or Space.
- Chat order: the strike card comes before what the hit sets off; the fatigue of a combat round comes before the lost turn; a "to the GM only" message of an action comes after the card of the run; the Stumble test of a maneuver won with a critical success comes after the result card.
- Chat cards: the Stun, Fumble, Stumble, Shock and Add Wound buttons stay off once used (until the card is drawn again); a maneuver card stays answerable after a closed dialog; Fumble, Stumble, Shock, stabilise and treatment cards colour their outcome; the clash card no longer says a weapon broke or a shield wore when nobody could change it.
- Shop: a barter card is traded once, shows as done also when a whole stack went, and says when the shop is closed; a bargain card that cannot be marked used no longer swallows the trade card.
- Library: Čepel na pružině and Dusivý kouř have their wounds, effects and messages again.
- Traps: a wound from a trap says the trap caused it, not the character it caught, and an effect from a trap shows the trap as its source, also after the trap is gone. Wounds and effects already on characters stay as they are.
- Traps: changing one thing on a trap no longer changes others. Before, a new difficulty of avoiding was copied to disarming (triviální turned the disarm roll off), and changing the spot test, a result, who or pause removed the trap's messages, injuries and effects.
- Trap form: the disarm results no longer offer to learn the trap; in Czech "Pozná past" is now "Najde past".
- Sejmi elfa: each player shoots at their own pace instead of waiting for all after every shot; a player is no longer thrown out of the next game after closing a result, loses the result of a shot while others aim, or is left with Fire off.
- Solidify group: a chained follower who sits on somebody goes with its carrier and can get down, instead of being refused.
- Trap form: long text wraps in a folded result and in an action chip instead of stretching the form to the right.
- Traps: a change of a trap that fails is told to the user, not only the console; a trap whose token cannot be made leaves no actor behind.
- Traps: an effect of a trap waits on it and does nothing there: its time does not run out before anybody is caught, its icon and status do not show on the trap's token, and carrying a trap with a poison does not replace (or get removed by) the poisons of the carrier.
- Traps: the same library effect can be added to several results; a defused item loses the effects of its trap; a trap refreshed from the library keeps its results tied to their effects.
- Injuries of actions: the torso of a creature is found; 0 heal days no longer heal at once.
- A copy of an effect put on a character starts its own time instead of keeping the start of its source.
- Traps: a result that leads to disarming did nothing on a rigged item or container; the trap now comes off. On a trap on the map a card now says what the disarm gave, and disarm difficulty 0 makes no roll there either.
- Traps: "Learns the trap" was ignored on a result that leads to another roll.
- Traps: closing the question about a rigged container or item skipped its avoid roll the next time it was opened.
- Traps: a rigged item set to stay unarmed was armed again when the one it caught took it; and "Unarmed" ticked on an item was lost when it was put on the map.
- Traps: after switching the kind of a trap, its trigger stayed one the new kind does not have, so a rigged item never went off when opened although its form said so (`triggerOf`).
- Traps: editing a message or an action no longer makes the region again, which could set the trap off on a token standing in it.

### Added

- Games: a bet of money and a game for honor stay when the game is played again, until somebody chooses "Změnit nastavení"; items are staked anew every time.
- Games: marked cards, loaded dice and the hand risked are kept when the game is played again, until the game is closed; "Změnit nastavení" sets them again.
- Copy and paste of a token brings everyone riding it or chained to it, still linked.
- Carrying chains: a character may sit on one who sits on another. Each picture is a quarter of the one below, the one at the bottom carries the weight of all, and dropping onto a stack asks whom to climb on. Getting down takes the whole stack off.
- Gear tab: an item dragged onto a container in the Containers section is stored in it.
- Macro `scripts/imports/remake-library-traps.js`: remakes the 22 library traps.
  - Each of the results that hurt has its own text and wounds: a critical failure is one worse wound, a failed disarm hurts the hands; places fit the trap (docs/TRAPS.md "Library traps").
  - Four new effects: je přilepen, leží na zemi, je otráven návnadou, je nadlouho oslepen zábleskem.
- A quiver (Toulec) takes only arrows and a bolt case (Pouzdro na šipky) only bolts, at most 10 pieces; ballista bolts fit neither. The kind is told by the name or `flags.scarmark.holds`.
- Macro `scripts/imports/rework-weapons-and-ammo.js` (Report only, then Apply with a JSON backup): quality grades of the melee weapons and matching thrown weapons, shields +5 defense, ammunition renamed and repriced with armor-piercing ticked, the blowgun and its dart deleted.
- Macro `scripts/imports/compendium-actors-to-world.js` (Report only, then Copy with a JSON backup): copies the actors of the system and world Actor compendiums into Actors, then deletes the world's Actor compendiums.
- The Add menu of a trap result no longer offers Change (an effect does the same); change actions already on a trap stay and can be edited.
- Trap effects are real effects of the trap, added from the effect menu and edited on the effect sheet; they go with the trap to the map and back.
- Injuries of actions have every field of an injury (healing, arrowhead, symptoms, contagion), locations by High, Mid and Low zone, a torso and both sides (two injuries). In a trap they are edited as injuries, not as actions. Poison and disease have no location.
- Debug macro `scripts/tools/debug-trap-editing.js`: the GM lets players edit every trap, and takes it back.
- Macro `scripts/imports/fix-library-traps.js`: writes the traps of the packs in the current shape with one message for each result, rewords 14 texts, sets what each trap is after a catch (the pit stays, the beartrap is unarmed, the flash powder is gone), and replaces the old copies carried by library characters and made by formulas.
  - Run by a player, it fixes the traps of their characters.

### Changed

- 1.6.2: verified for Foundry 14.371.
- 1.6.3: cleanup, unused files deleted: the returned stale copies scripts/css and scripts/templates, the README backups in css/, scripts/.DS_Store, the superseded sheet view code (foundry/view-mode.mjs, sheets/mobile-view.mjs, sheets/row-folds.mjs, css/base/responsive.css), helpers/skill-cache.mjs, rules/roll-targets.mjs, view/options.mjs and tests/consume.test.mjs (it tested a removed function).
- Trap form: each result is folded to one line that says what it does; the sheet remembers which are open. docs/TRAPS.md is rewritten: how to make a trap first, the rules in tables, the code last.
- Trap form: fields that do nothing are left out (who and pause of a rigged item; the test and results of a disarm with no roll); the difficulty of a skill test shows its penalty instead of a chance; what the two kinds do is an (i); the description on the trap's sheet is a text editor; hints and "How a trap works" are shorter and describe the current rules. Nothing stored changed.
- Trap code: one behavior is handled as one (`setOff` instead of a loop over rows), the settings a trap carries are listed once, unused code (`stops`, templates/item/gear/trap.hbs, eight lang keys) is gone.

## 1.6.1 - 2026-12-29

- Traps, reworked and tidied (docs/TRAPS.md is rewritten to the current rules). **Flow**: the spot roll no longer ends the trap on a plain success.
  - A critical success sees the trap in time and avoids it (and the character knows it); a success only notices it and the second roll follows; a miss catches the character, who sees the trap; a critical miss catches them badly and they do not see it.
  - The second roll (new `avoidTest`, Agility for a true trap, Dexterity for a rigged item): any success gets past the trap and the character knows it, a miss catches them and they see it, a critical miss catches them badly and they do not.
  - Disarming has its own test (`disarmTest`, Dexterity): a miss hurts, a critical miss hurts badly, a success gives the parts, a critical success the parts and a blueprint (a formula for making the trap).
  - **One behavior per trap**: the behavior has no name, no "how often", no spent flag and no off switch, there are no add and delete buttons, and the card says only the trap's name. An older trap keeps its first behavior on load.
  - **Messages are actions**: the notice and avoid messages are gone; the new triggers "the trap is noticed" and "the trap is avoided" (next to "the trap catches someone" and the four critical ones) take message actions, and the old messages become such actions on load.
  - **After it catches someone**: the trap stays armed, or it is spent: the trap is removed and only its parts stay, as a pile on its square (the old "removed" reads as spent; the "Spent" ticks of a trap and of a behavior are gone, and so is the query `removeTrapToken`).
  - **Rigged items**: only two triggers, "is inspected" and "is picked up"; seen by every player; asked "take it or disarm it" (or "open it or disarm it") once the character knows they are rigged; opening one by clicking it in an inventory triggers it like the edit button; what a character knows about one is in the flag `knownTraps`.
  - **Trap tab**: boxes for the trap, its difficulty (spot tier, tier, modifiers, tests), the flow (folded) and the behavior; a failed disarm is one card with the trap going off; the texts of the tab are rewritten to match.
  - The macro `scripts/imports/reword-library-trap-notices.js` writes the library traps in the current shape (Report only, then Apply).
- Traps, friendlier form (2026-12-29): the settings now read top to bottom - the trap (kind: a trap on the map or a trap in an item, when, who, after), then the three rolls Spotting, Avoiding and Disarming, each with a difficulty (a tier with its name and chance), a test and a modifier, then four results each (critical success, success, failure, critical failure).
  - Every result has its own route (nothing else happens, the trap catches the character, go on to avoiding or disarming, the trap is disarmed), a "learns the trap" tick, a message and, with "+ Add", any number of injuries, effects, changes, table rolls and macros.
  - The disarm roll has its own tier (`disarmTier`; older traps copy their `tier`).
  - New `after` choice "Unarmed" (`unarmed`: the trap stays on the map and does nothing until the GM unticks it; query `unarmTrap`).
  - The trap actor's sheet has an "Add all players" button for Known by.
  - The action triggers `noticed`, `avoided`, `spottedCrit`, `avoidedCrit`, `disarmedCrit`, `caughtCrit` are replaced by the twelve results (older traps are converted on load; run `reword-library-trap-notices.js` once to write the converted library traps back).
  - Snapshots (render, schema) were recaptured for this intended change.
- Trap form, layout (2026-12-29): its styles have a file of their own (`css/item/trap-form.css`). Each result takes two lines (name, route and "learns the trap"; message and "+ Add") plus the chips of its actions, the boxes no longer touch, the picture on the trap's sheet has a fixed size, and a radio that is not chosen can be seen in the dark theme (also on the patrol tab).

### Changed

- Trap tab (gear item, rigged container, trap actor): regrouped into boxes that say what they hold - Trap (after it goes off, kind, can be passed), Region (shape, size; not on a container), Difficulty (spot tier, tier, disarm and avoid modifiers) - instead of one "Region and disarming" box with unrelated fields.
  - Each behavior has its notice test and bonus on one row and its two messages (when noticed, when avoided) on the next; the tab hint is an (i) beside the legend, not a paragraph.
  - Nothing stored changed.
- Library traps: the new macro `scripts/imports/tidy-library-traps.js` (Report only, then Apply; safe to run again) gives the six newer traps (Lepící past, Otrávená návnada, Jáma s kůly, Ohnivá past s olejem, Padající kámen, Napnuté lano) parts from the parts compendium with the weight of those parts and a price instead of the placeholder weight 3 and price 80 (the values are proposals, they live in `PLAN` of the macro).
  - Replaces empty and generic notes, fills the six empty notice and avoid messages, stores the Perception notice test as blank (the same roll), and names every non-critical action by what it does ("Zranění: ...", "Efekt: ...", "Zpráva").
  - It also sets the spot tier and the tier of every library trap from one table (`TIERS`): the spring blade, the crossbow and the poison needle go to tier 4, the rest stay as they were (Zábleskový prášek gets its tier 0 written).
  - Modifiers, behaviors, critical actions and injuries are not touched.
  - Run it in Foundry as GM, then close the world and copy the pack folder `packs/gear` back.
- Apply-injury actions can say where the wound is: the new stored field `injuryPlace` ("shin:right", "head:", or a limb with the side `random` or `same`; empty by default, old actions are unchanged) with a Location roll-down in the Actions panel; `random` is drawn when the wound is made and `same` takes the side of the last wound the same run put on the same character. The schema snapshot has the new field and nothing else.
- Patrols: a guard that is prone stands where it is until it stands up and then patrols again; a guard that is asleep, unconscious or dead cannot patrol any more, its patrol is switched off (the GM switches it on again). Checked every tick.
- Apply-injury actions: the place "random" (any place of the body: one of the hit locations of the one hurt, drawn when the wound is made).
  - Falling into "Jáma s kůly" now gives the condition "spadl do jámy" (status prone, so a guard on patrol lies still until it gets up) and wounds a random place.
  - Its critical failure adds a second stake in another random place (`fix-library-trap-injuries.js` makes the effect and writes the pit).
- Library traps: `scripts/imports/fix-library-trap-injuries.js` (Report only, then Apply; safe to run again) gives the wounds of the 21 library traps (the four of `add-more-library-traps.js` too, which makes them the same way) their kind (piercing, edged, blunt, fire or poison) and place (a limb on a random side).
  - Makes the penalty of a critical failure of the avoid roll a worse wound of the same place or a wound the blow also reaches.
  - Adds the poison wound to the poison needle and a small wound on a critical failure to the net, the snare, the glue and the flash powder (docs/TRAPS.md "Wounds of the traps").
  - Copy `packs/gear` back after running it.
- Library traps: the new macro `scripts/imports/add-more-library-traps.js` (Report only, then Apply; safe to run again) adds four traps: Prachová nálož (powder charge, spot 3, tier 4, 3 squares, removed after it goes off), Dusivý kouř (choking smoke, spot 2, tier 2, 3 squares), Sesuv (rockslide, spot 2, tier 3, 4 squares, cannot be passed) and Nastražená truhlička (a rigged chest, the first library trap with kind "rigged" and the trigger "is inspected", spot 5, tier 3).
  - With parts from the parts compendium, and the two effects they need ("je sražen výbuchem", "je zasypán sutí", copies of "je sražen kládou" and "je zapleten v síti").
  - Weights, prices and parts are proposals (`PLAN` in the macro).
  - Copy `packs/gear` and `packs/character-effects` back after running it.

## 1.6.0-beta - 2026-12-16

### Added

- Traps (2026-12-16): the macro `scripts/imports/add-library-traps.js` adds the beartrap (Past na medvědy) when it is missing from the packs, and six outdoor library traps (Jáma s kůly, Padající kámen, Ohnivá past s olejem, Napnuté lano, Otrávená návnada, Lepící past), tier 1-3, each with its spot and avoid messages, injuries and the four critical moments; they go off once (spent when they catch somebody) like the other library traps. Report first, then Apply; safe to run again.
- Fishing macro (2026-12-16): `scripts/games/rybareni.js` is the Rybaření macro (Czech text, a world macro like the pub games, not installed by the system) brought up to the library.
  - A catch is now a real item copied from the pack Ryby (a fish keeps its Fresh effect), Drahocennosti / Drobné cennosti or Kejkle všeliké / Bezcenný brak into the fisher's inventory, not only a name in chat.
  - Fish and finds that are not in the library were renamed to ones that are (for example Ouklej, Okoun, Jeseter, Otlučený hrnek).
  - The baits Mrskající se žížala and Chlebová kulička are listed next to Slizoučký červ.
- Patrols (2026-12-16): in the list of guards a token with a random speed shows "od x do y" (two number fields, `speedMin` and `speedMax`) instead of a slider; the old switched-off slider showed the unused fixed speed (the default 0.2, the middle). The unused text `Patrol.speedRandomOn` is gone.
- Patrols (2026-12-16): the macro `scripts/imports/add-npc-patrol-styles.js` gives every NPC and animal of the actors compendium a stored patrol style by role (docs/PATROLS.md "Styles of the library NPCs"); run it in Foundry and save the packs.
- Traps (2026-12-16): a second tier. `spotTier` (0-5) is how hard the trap is to see (Perception x (6 - spotTier)); `tier` stays how hard it is to disarm and to dodge. Every trap rolls the spot roll first; a success reveals the trap to that character and their player only (`knownBy`, query `learnTrap`).
- Traps (2026-12-16): the token of a placed trap is no longer hidden in Foundry; it is drawn only for the GM, the one who placed it and whoever noticed it (`userSeesTrap`).
- Traps (2026-12-16): critical results. Four triggers on the Actions panel of a behavior: noticed, avoided, disarmed critically, and caught after a critical failure. The macro `scripts/imports/rework-library-traps.js` gives the 12 library traps tiers and these actions.
- Traps: the GM can add and take off who knows a trap on the sheet of a trap actor ("Na mapě": chips with a cross, and a select of the creatures of the scene and of the users; a user stands for their creatures: the GM's for the ones no player owns). The one who placed the trap is on the list from the start (and shown as "Položil"), and can be taken off. Nobody on the list sets the trap off.
- Traps: a box "Lze přejít, když o ní někdo ví" (`passable`, on by default; not on rigged containers) and a flag `placedBy` (the user who put the trap on the map).
  - Guards on patrol: one that knows a trap walks over it and it does not go off, or around it when the box is off (a pit with spikes); one that does not know it walks into it and the trap goes off by its own rules (its rolls are the trap's).
  - The snapshots of the schema and of the trap and gear item sheets were regenerated for the new field (additive only).
- Patrols: every token has its own route colour (since 2026-12-16 one of its own among the routes of the scene): its path on the map is drawn in it, and the list shows a dot of that colour after the name and colours the route icon with it.
- Patrols: the list of guards and the Hlídkování tab were redone (owner, 2026-12-16).
  - The list: button "Všichni stát" (every patrolling token), the eye, and per row the walking man, the token and name, a speed slider that works also while the token stands, a route icon (random wandering or the path; dead without locations), an alert icon (click goes Líně - Poctivě - Horlivě) and a gear for the tab.
  - The tab: Trasa has a Náhodně / Po trase switch (the locations are kept while it is on random), the locations as chips, the end of the path as a switch (tam a zpět / v kruhu / náhodně: any other location) and the circle diameter with one location; the speed slider is compact and has "Náhodná" (a random speed from - to for every leg); "Uvázán" is gone (a path of one location is the circle; a stored leash no longer holds a guard).
  - Everything else is in Hlídá, per alert level: the two cones side by side (angle slider, Dosah with - and +), the gaze and Zastávky (a checkbox; the chance and the length, one number = fixed, two = random from - to).
  - Every box has "Zkopírovat jinému tokenu" (path, movement, alert settings).
  - New stored fields only (docs/CONTRACT.md): `movement.speedRandom/speedMin/speedMax`, `stops.enabled`, per level `stops` and `gaze`, `path.random`; the schema snapshot was regenerated for them on purpose.
- Patrols: a path for a token. On the Hlídkování tab, "Trasa": "Add location" asks the GM to click on the map and puts a dot there (GM only, lettered A, B, C; drag it to move it, right click or the bin in the tab removes it).
  - One location keeps the token wandering in a circle of the given diameter around it; two or more make it walk between them, and with three or more the GM picks back and forth (a-b-c-b-a) or a circle (a-b-c-a-b-c).
  - A guard closes behind itself the doors it opened.
  - The token plans a route round walls and traps (A* over the grid, straightened) and opens doors on the way.
  - The locations belong to the token; "Copy to another token" then a click on each token on the map gives it a copy of the path (until Escape).
  - The dots show for controlled tokens, the one being edited and, with the eye, all.
- Gear tab: every category folds on a click on the arrow before its name and moves by dragging its name (no separate grip); the Containers section is a category too, empty categories stay last.
  - Categories can stand side by side: drag one to the left or right half of another standing alone (a dashed half shows where; the top and bottom edge put it above or below) and they form a pair, B | A, while the others keep the whole width.
  - Drag a category onto one that is in a pair (above or below it) and the two stack in that column, so a long list can stand tall beside two short ones, B | A / B | C.
  - Only the categories of a pair show the name, the quantity, the weight and Add. Taking the last one out of a column gives the other the whole width again.
  - A category you placed stays where you put it, also when it is empty (empty ones go last only until you move something).
  - The choice is the player's own for each character and is kept (user flag `gearLayout`, so it follows them to another browser).
- Patrols (GM only, docs/PATROLS.md): a creature, NPC or animal with Hlídkuje ticked gets the Hlídkování tab (movement, gaze, stops, awareness Líně / Poctivě / Horlivě with their cones, stop chance and reactions).
  - A token switched to patrol (token HUD, or the list of guards in the token controls) wanders the scene on its own on the active GM's client at its Move times a multiplier, around walls, locked doors, traps and other guards, opening closed doors when it may, within the scene and an optional leash; Nehmotnost goes through walls and traps without setting them off.
  - The list of guards in the token controls now shows every creature, NPC and animal token of the scene (Hlídkuje on the sheet only reveals the tab with the actor's default style); each token can be switched on and off there and has its own patrol style (the pen opens it; the first change copies the actor's style to the token), so tokens of one actor patrol differently.
  - The default speed is now half of Foundry's own token speed (a multiplier of 0.5 of the 6 squares per second of a dragged token), with the creature's Move as the other basis.
  - The list rows are looked up by token id and a failing click shows an error instead of nothing.
  - A guard standing a hair outside its leash (whole pixels) can no longer walk out of it.
  - A player token in its active cone pauses the game and halts the guard; in its passive cone the guard stops, waits, turns to look and walks there.
  - The GM can show the cones.
  - World setting Patrols switches it all off.

### Changed

- Traps (2026-12-16): the library traps are harder to spot and to dodge: `scripts/imports/rework-library-traps.js` raises the spot tier by 1 (the library tops out at 3) and sets an avoid modifier of -10 on every one; the new traps of `add-library-traps.js` are made so. Run the rework macro again to apply it to the packs; the disarm roll and the tiers are not changed.
- Patrols (2026-12-16): the list of patrols can be resized; the list of guards scrolls in the room that is left, the bar above and the roster below keep their size.
- Patrols (2026-12-16): "Hlídkuje" now means "may patrol" (the actor flag `patrolEnabled`), not "is walking". Only a ticked creature is a row of the list of guards (speed slider, route, alert), has the Hlídkování tab and the HUD button, and shows route markers; the list window has a roster at the bottom with every creature of the scene and a checkbox each (unticking stops it). Walking is switched in the list or on the HUD, as before. A token that already walked counts as ticked, so nothing disappears from existing scenes.
- Patrols: the routes (dots, lines, circles) are on the map, and can be dragged or removed, only while the list of guards is open (the left icon); the eye shows the cones only. "Add location" and "Copy path" on the tab open the list first.
- Patrols: the unused stored fields `system.patrol.canPatrol`, `movement.speedMode`, `movement.speedMin` and `movement.speedMax` are gone from the actor data (the schema snapshot is recaptured); the speed is the one slider `movement.speed`.
- Patrol list: the eye that shows the cones (and path markers) is in a bar above the list instead of in the header row, so it is always there; before, the header could lose it when the columns were laid out differently.
- Gear tab: a weapon, missile or armor piece in use no longer has the check mark after its name, a red tint or a bar on its row (the red icon is the only sign; the striped rows show as for any other row).
  - Its unequip / take off icon is the same plain icon in red instead of a crossed one (the Combat and Armor tabs keep the crossed icon).
  - Two categories side by side have no (i) (the tooltip of the row works on hover), and they stand side by side only in a tab 640 px wide or more (narrower, they stack as two whole-width bands with ordinary rows, which the width stages of the sheet then fold as usual).
- Hlídkování tab: the bounded numbers are sliders with their value beside them: both cone angles (0 to 360 degrees) and the head sweep (0 to 180) with a small wedge that shows the angle (the sweep's wedge is twice the number, since it is plus and minus), and the stop chance (0 to 100 %). Range, turning speed, stop seconds, leash radius and the reaction delay stay number fields (no upper limit).
- Patrol list: the pen (edit) button that did nothing is gone (a right click on a row still opens the patrol style of the token), and every row has a speed slider (greyed while the token does not patrol).
  - The speed is now always a slider from 0.01 to 0.4 times Foundry's token speed (or the creature's Move, by the style's basis; default 0.2), the same one on the Hlídkování tab: the two are connected, because both write the actor's style (or the token's own style), so all tokens of one actor share it.
  - The fixed / random choice and the range fields are gone from the tab (the stored values stay, unread).
  - The Hlídkování tab shows for every actor of a GM, with the defaults when nothing is stored (it was empty).
- Gear tab: the second column is now rows, so a category beside another no longer pulls every category into two columns (see Added).
- Item actions "on: someone next to you (or yourself)" (stored `selectedToken`): instead of the selected tokens, the user picks from a list of the character and the creatures standing next to its token, the same picker as giving a potion (`pickCreatureNear`, helpers/creature-pick.mjs).
  - A player can now use an item (a comb, a razor) on another player's character: an effect goes on through the active GM (query `potionApply`), a remove-effect action through `removeEffects`.
  - One pick per run: two actions of an item act on the same creature.
  - An injury on a creature the user does not own is still refused, and an item effect (on a weapon or armor) of somebody else's character too.
- Library: `scripts/imports/fix-missing-library-items.js` (Report first, then Apply) makes Černý prach a weighed substance (tag `powder`; 1 dávka = 0.02 kg, worth 15):
  - Its formula makes a lump of 0.08 kg (4 doses) from 0.06 kg Ledek, 0.008 kg Síra and 1x Dřevěné uhlí (no flasks).
  - Dělobuch and Ohňobuch II ask for 0.02 kg of it, Ohňobuch III for 0.04 kg, and their Lampový olej, Síra and Fosfor rows are in kg too (library weight x the old count), so the workbench can fill them.
  - Every other formula row that names a weighed item but counted pieces (240 rows in 136 formulas: Silný líh, the Bylinné směsi, Astrální prach, Lampový olej ...) gets the item's weighed tag and asks for its library weight x the old count in kg, with the "Výroba" line to match (Dýmovnice, Schemigův oheň).
  - And the 9 weighed herbs of 0 kg (Mák, Pelyněk, Vrbová kůra, Kostival, Mandragora, Kopřiva, Levandule, Měsíček, Rulík zlomocný) weigh 0.05 kg like the other herbs.
  - It creates the missing library item Černý prach (one dose) in Součásti a suroviny (Pro řemeslo / Světlo a podpal).
  - Links the formula's result to it.
  - And points the parts and formula results whose item moved to another pack (Rybářský vlasec, háček, splávek, Olověné závaží and Rybářský prut to Nářadí, Panenka to Kejkle všeliké) at the item where it is now.
- Compendiums: the pack Kejke všeliké is labelled Kejkle všeliké (typo).
- Narrow actor sheet: in the narrowest list form a row is the name and its icons on one line (the Notes, the kind of a formula and any other cell leave the row; before, the hidden Notes took the place of the icons and pushed them to a second line).
  - The tabs show icons instead of their names when the names do not fit in one row (`TAB_ICONS`, config/ui.mjs; the name is the tooltip), and become the menu button only when the icons do not fit either.
- Effect sheet: on gear, a weapon, a missile, a container or armor an effect may be about the character, not only about the item: it passes to the one who has the item (Transfer, ticked by itself when added from the library or switched to the character, not on a consumable). Effects saved before are not changed.
- Compendiums: Výtvory alchemické (`alchemical-creations`, empty) removed.
  - Součásti a suroviny sorted into folders (Zbraně, Zbroje and Pro řemeslo with subfolders), duplicates merged (one copy kept, Výbava keeps no ingredient copies), the raw ingredients tagged; Drahocennosti, Kejkle, Nářadí, Čáry máry and Alchymie sorted.
  - More items break up into parts; Kus látky of Výbava is Hadr, Rune (prázdná) is Prázdná runa; wine bottles pour into cups and an empty bottle.
- Compendiums: removed `gear-effects`, `wound-effects`, `armor-alterations`, `weapon-alterations` and `poisonings-combat` (the 11 combat poison effects are now in `character-effects` under the same ids); gear and wound effects save to `character-effects`, the alter action reads `weapon-effects` and `armor-effects`. "Součástky a látky" is "Součásti a suroviny"; new empty packs Nářadí a nástroje, Výtvory alchemické, Čáry máry.
- Injury notes of the library poisons and diseases are plain text (no `<p>`); an injury with HTML in its notes is cleaned when it loads.
- Injuries: "Zahojí se" chooses by time (days), when the effect ends, or only by a written condition (`healMode`, `healCondition`); only the days mode counts days.
- Effects: new keys "Rány určitého druhu" (`system.mods.wound.<cause|any>.woundLevel|heavyBleeding`): every wound of a cause, also ones gained later, gets a higher Wound Level or starts bleeding heavily.
- Poisonings: a poison put on a weapon now gives an injury on a failed Vitality test (the same injury item a swallowed poison is), not the "je otráven (v boji)" effect with its simulated Wound Level; the on-hit effect of a weapon can point at an injury item and its list offers the poison injuries.
  - Čaropal I-III are injuries of Wound Level 0 that go when their effect ends; Nepamatováček I-III, Tabula rasa and Psycheum are level 0 too and stay until taken off.
  - The animal venoms (Wound Level 1, 3, 5) are injuries the same way.
  - A target carries one injury per poison: a second failed test with the same poison adds nothing.
  - The poison injuries are named "Otrava: <poison>" without "(ústy)".
  - Data: run scripts/imports/poisons-as-injuries.js once (Report first); the old effects stay in their compendium unused (docs/POTIONS.md).
- Effects tab: the time column tells what is left of a timed effect in the largest unit that fits (2 h, 30 min, 3 d, 45 s; 1.5 h when no unit divides it), not in seconds; a switched-off effect shows its whole length; a permanent effect and combat rounds keep Foundry's label.
- Traps (docs/TRAPS.md): a tier 0-5 decides the disarm roll (Dexterity x (6 - tier), none at tier 0 or for the one who set it) and the avoid roll every trap rolls (Agility x (6 - tier)).
  - A disarm modifier and an avoid modifier.
  - A critical success gives the trap back, a success its parts, a rigged item only loses its trap.
  - A miss goes to the avoid roll, a critical failure sets it off.
  - The old disarm test and bonus, the avoid test of a behavior and the unused injury field are gone (the old disarm bonus becomes the disarm modifier).
- Traps: a new trigger "is inspected"; a container actor gets a Rigged tick (the GM's) and a GM-only Trap tab instead of its Actions tab (its "when inspected" actions are gone); opening a rigged container sets off its behaviors once per character, and "after" spends them or unticks Rigged.
- Wounds (injury sheet): the first line is Stupeň | Druh újmy | Vznikla, the second Zahojí se | its value (days, the condition, or the effect); a disease shows its notes as Příznaky, above Nákaza.
  - Vznikla is the world time the wound was put on the character (hh:mm dd.mm.yyyy, only kept, nothing reads it; old wounds have none).
  - Drtivé, sečné, bodné and ohnivé wounds add a line Závažnost | Místo | Osudná rána | Ošetřeno, sečné adds Silné krvácení and bodné Silné krvácení and Hrot v ráně; poison, disease and a wound with no kind have only those two lines (a tick that is set stays visible).
  - The wound has no Actions tab and no actions data any more (an old list is dropped when the wound loads; it was never run); effects added on its Účinky tab pass to the character, as on a trait.
- Apply-injury actions have a kind of injury (blunt, edged, piercing, fire, poison, disease); the injury sheet calls the field "Druh újmy" (was "Ráz").
- Potions: no Actions tab and no actions; the "Lze použít na" box is laid out as a column, "Popisek při použití", the kinds of injury are chips with a dropdown; the Effects tab has the library icons and a header on every list.
- Potions: a second dose on a wound the potion already changed at once asks first, like a second dose on a creature.
- Potions, Effects tab: each target is a titled list (Živý tvor, Zbraň, Zbroj, Věc z výbavy, Újma) with the section heading of the sheets, the column names once at the top and the Add link at the right end of the title.
  - Add opens the effect menu (a blank effect or a library effect, which becomes a line of that target) instead of adding a blank effect at once.
- The Containers section of the Gear tab lists the containers in the same order as the store dialog (by their sort order; it used to follow the order the items were made in).
- Names compared by the system (crafting ingredients, shop species, missing goods of a shop conversion, a new form's name, the one-at-a-time key of an effect, the effects a remove action takes off) all ignore case, extra spaces and the kind of dash, as the library sync always did.
- Taking a thing from a pile of dropped items goes through the same GM request as the Take button of a container sheet (`containerTake`; the `pileTake` query is gone).
- Code: shared helpers instead of copies - `askYesNo` for every yes/no dialog.
  - `TrapTabMixin` and one Trap tab template for the gear and container sheets, the effects-table partial also on the potion Effects tab, `offTheForm`, `findFolder`, `clampWoundLevel`, `holdingPieces`, one `takeOff` for the remove-effect actions, the GM relay answers `refusal`/`transferFailed` in helpers/gm-relay.mjs (the loot-gm re-exports are gone), `localizer` prefixes in 15 more files.
- The token label (armor, weapons and containers over a clicked token) is shown only to players; the GM gets none.

### Fixed

- Traps (2026-12-16): a trap set off another trap (the swinging log rang the bell wire): a trap token that lay in the region of another trap counted as "everyone". A trap token never sets off a trap now.
- Patrols (2026-12-16): in the list of patrols only the first checkbox of the roster worked (the redraw after the first tick replaced the checkboxes and their listeners were gone; they are bound on every render now).
  - A creature whose sibling token already walked showed as unticked in the roster while the sibling was a guard row; `patrolEnabled` now counts every token of the same actor on the scene.
- Patrols (2026-12-16): the colour of a route is kept. It used to be worked out from the route's place among the routes of the scene, so adding or removing one recoloured the others. It is now picked once, with the first location, and stored in the path (`color`); a copied path keeps its target's colour, and routes made before get their current colour written the first time the markers are drawn.
- Traps (2026-12-16): tests for what had none.
  - `tests/trap-trigger.test.mjs` runs the real dice and action code against fake documents (a trap catching, noticed, avoided, known, spent, once-only, with `after`, with an effect such as a foot injury, with critical triggers, disarming at every outcome, a rigged chest).
  - And `tests/trap-actors-gm.test.mjs` the GM side (who knows a trap a GM or a player puts down, who may spend, remove or pick one up).
  - `tryDisarm` is exported for them.
- Patrols (2026-12-16): a guard with Move 0 (a trap holds it fast, or it has no legs) no longer walks on the default basis, where Move used to be ignored; a walk in progress is cut where it stands. A stored speed of 0 stands still instead of creeping at the slowest speed.
- Patrols (2026-12-16): unticking Hlídkuje did not redraw the list of patrols (an unset flag arrives as `-=patrolEnabled`, which the redraw filters did not match): the flag is now stored as false. The sheet draws itself after the change and tells the GM when it fails.
- Traps (2026-12-16): the requests to the GM that spend a trap, take its token away or spend a rigged container carry the asking user, so the check of who may do it does not depend on Foundry naming the sender. A trap placed by a GM before the GM's entry was left out of `knownBy` still lists the GM there, so monsters walk through it: take the entry off on the trap's sheet.
- Traps (2026-12-16): the GM-side requests that spend a trap, take its token off the map or spend a rigged container refuse a player with no creature on the trap's scene (rigged: no character at all).
  - Picking a trap up refuses an unknown `mode`.
  - And a trap a GM puts down is no longer "known" by every creature without a player owner (monsters and patrol guards are caught by it; the GM can add the entry on the sheet).
- Patrols (2026-12-16): a guard switched off while a door was being opened no longer walks on afterwards (the tick that was waiting for the door went on with a guard already forgotten).
  - A guard opens only a door that is still closed, not one the GM locked meanwhile.
  - The window of a token's style is redrawn only when a style changes, not at every step of a patrolling token, and a write no longer draws it twice.
  - The Hlídkuje switch of the sheet header is wired once, not once per render of the tab.
  - The two ends of a random speed are saved in one update.
- Traps (2026-12-16): a trap's region is made again only when its shape, its size or the set and names of its behaviors change, not when a behavior is marked spent or a message or action is edited (the region used to be deleted while its own event was still being handled).
- Traps: the hint of the Trap tab no longer says the token is hidden.
- Regions (2026-12-16): the "stopped on" and "passed through" checks of a move no longer read the deprecated `event.data.segments` (Foundry v13, removed in v15). The pieces of a move are now cut with `token.segmentizeRegionMovementPath(region, movement.passed.waypoints)`; the old field is read only when an event carries no movement. `rules/region-actions.mjs` `passedWaypoints`, `helpers/region-triggers.mjs` `segmentsOfMove`.
- Patrols (2026-12-16): All stop and every other way of switching a guard off stop the token at once (the running move is cut where the token is) instead of letting it walk to the end of its segment; switching the patrols setting off does the same.
- Patrols (2026-12-16): routes of different tokens no longer share a colour: each token with a route gets a colour of its own among the routes of the scene.
- Patrols: a setting changed while a guard patrols (the speed, the route or its points, the doors, the stops, the gaze) now takes hold at once: the running walk is cut where the guard stands, a stop in progress is drawn again, and the next leg uses the new values. Before, a walk or stop already begun finished with the old ones.
- Patrols: the list of guards opened before any actor sheet had no grid (the icons and the slider stood under each other) because its row shell, a partial of the sheets, was not loaded yet; the window now asks Foundry to load it.
  - The route icon (wandering) and the lazy alert icon are no longer grey as if off.
- Patrols: choosing an alert level on the Hlídkování tab to edit it no longer makes the guard go by that level; the tab edits the level you pick, a dot marks the one the guard is on, and "Použít tuto úroveň" (or the alert icon in the list) switches it.
  - The reaction fields were left without a heading ("Odezva") and are labelled again.
  - The style window says "Vlastní styl" or "Styl aktéra" in short, the list marks a token with a style of its own, Pohyb and Hlídá say on hover whose style they are, and the icon-only controls of the list have names for a screen reader.
- Patrols: the style window of a token (right click in the list) saved the stops and gaze of the alert level on screen as the base of every level, so after changing the level the others showed the wrong stops; the stored style now keeps the movement-wide values and the level's are worked out when the guard walks (`effectiveSettings`). The list's speed slider is switched off while the token walks at random speeds.
- Patrols: switching on a token that already patrols no longer moves its leash centre to where it walked; a player-owned token that patrols is no longer an intruder for the guards (or for itself); two quick clicks no longer open two list windows, or two style windows of one token; the cones are drawn with calls that exist in Foundry 14's PIXI 8 as well as PIXI 7.
- Shop: a trade that fails halfway now takes the goods back as well as the coins (the copies made are deleted, the lowered or deleted stacks and the service count are restored); before, the customer kept goods that were also off the shop's shelf.
- Save to compendium: overwriting an item entry now also replaces its effects with the item's (before, the entry kept its old effects); a copy that could not be updated after an overwrite is named in a warning.
- Challenges: closing the "Play for" dialog with the x gives the challenge up instead of starting a solo game; a game resumed after a reload no longer answers "busy" to every round (a round open at the time of the save is closed); a player who quits instead of staking is recorded as withdrawn, not timed out.
- Undo of a delete: a restore that failed (an id was already taken) no longer deletes the item that was in the way; it takes back only what it created.
- Shop window: a trade request that throws no longer leaves the window busy for good.
- Patrols: a guard that fails again after being switched off and on is reported again, not only the first time.
- Gear tab: the Druh column of Plány a předpisy has the font of the other secondary columns (header bold, small, muted; rows small, muted); the name of a category is the handle for dragging (the grip icon is gone).
- Patrols: the list of guards and the sheet said the opposite of what a token did. The list now shows the state (the walking man lit = patrols, crossed and dim = stands) and has a card icon that opens the Hlídkování tab. Hlídkuje on the sheet is now the token's patrol switch (on an actor's sheet: of its linked tokens on the scene), and the Hlídkování tab is always there for the GM.
- Patrols: a guard whose token move Foundry did not finish (the update never answered) stood still for good until something else touched it; now it waits only until its step ends plus 3 s, then walks on from where its token stands, and the console says which token's move did not finish. `game.scarmark.patrols.status()` shows what every guard is doing.
- The effect sheet of a line of a potion for a weapon, armor, gear or a wound threw "picker.types.find(...) is undefined" and did not open: an effect on a potion is now about the kind of its line's target (the sheet offers that kind only), the toxicity and the creature lines about the character.
- Deleting a token-only (unlinked) actor with its tokens (a taken chest) removes only its own token; the shared delete used to remove every token of the base actor.
- The chain buttons of the token controls no longer throw "canvas.tokens is undefined" while the game is starting (the scene controls were drawn before a scene was shown).

### Internal

- Patrols: dead code - the leash helper of the runner (a path circle is all that is left of it), the `home` the director gave the runner and nothing read, the unused `speedText` of the tab view, the unused default of `path.random`, and the stale leash wording in the comments.
- Tests for what had none: undo of a delete, loading from and saving to the compendiums, the shop bargain, barter, open and trade-failure flows, the combat card runners (stun, fumble, shock, rounds, clash, gm updates, maneuver answers) and the patrol glue (hooks, tab, list, token editor, cones).
  - Known bugs found by the review are `todo` tests that assert the right behaviour (`node --test` counts them as todo, not failures); remove the `todo` option when the bug is fixed.
- One `actionTestName` (helpers/skills.mjs) replaces two copies of the test-name function; `shop-window` uses `wholeCount`; the unused `lookAround` field of the stopped patrol state is gone. Schema and render snapshots recaptured after the patrol speed default (0.2) and the `data-gear-section` attributes.

### Added

- Compendium Ryby (`fish`): river, lake and sea fish by size, and odd sea creatures (Mořské, Divné). Every fish is "Čerstvá" for 6 hours from when it comes to a character, then "Smradlavá", and the one who has it "Páchne" (Presence -1 per stinking item; a stack stinks as one).
- Docs: docs/LIBRARY_CONTENT.md says which way an item affects its owner for each kind of item, and how a timed effect starts, waits, runs out and is undone.
- Effects: the follower of an effect (flag `follower`) may be a list of effects, all put on when it ends; an item's effect with a follower starts counting when the item comes to a character, and keeps its time when the item is passed on or split. An item's character effect with Transfer ticked acts only while the item is carried (gear, weapon, missile, container; armor while worn, as before).
- Library: Drahocennosti has the folder Drobné cennosti (buttons, rings, old coins), Kejkle všeliké the folder Bezcenný brak, Výbava Lžíce, Vidlička, Kotlík, Trojnoha s hákem, Hrnek and Prázdná láhev (a 0.7 container that breaks into shards and a cork); Součásti has Hák, Kotvička, Korková zátka, Keramický střep and Ouško hrnku; a formula Kotvička s lanem for everyone.
- Compendiums Otravy (21 poison and animal venom injuries, moved out of Alchymie with the same ids, the old ones without a kind now have the kind poison) and Choroby (15 diseases as injuries, made from the effects of Nemoci, the "Nákaza: ..." text of each in its own field); the effects of Nemoci stay. The weapon poisons of the compendium point at Otravy; the macro scripts/imports/poisons-as-injuries.js also fixes the ones of a world.
- Injuries: a text field "Nákaza" (Contagion) next to the Notes of an injury of the kind disease (shown for any other kind once it is filled in); stored as `system.contagion`.
- Time panel: an undo button in the top left corner (GM only) takes back the last 3 moves of the time (the step buttons, Set date and time, Go to in the calendar): the time goes back and wounds that healed (also deleted ones), timed effects that started, ran out or were deleted, and items an effect took away come back; saved in the world, so it survives a reload. A combat round is not covered (docs/TIME-UNDO.md).
- Macro `convert-poisons-and-diseases` (scripts/imports): turns the poisons that are traits (names starting Otrava, Jed, Choroba, Nemoc) into injuries with the same id, makes the 15 effects of the diseases compendium into world injuries in the folder Nemoci (the effects stay), takes the Wound Level from the effect's Wound Level change, and removes the disease action of the Lapiduch. Report only / Apply, with a JSON backup.
- Potions (item type `potion`, docs/POTIONS.md): a potion, poison, narcotic, drink or pyrotechnic with its own sheet.
  - Tick what it can be used on (a living creature, a weapon, armor, gear, a wound); each target has its own lines on the Effects tab, each line an effect with its own duration, a wait before it starts, a text for the chat when it ends and one follower (another line of the potion, put on the target when it ends).
  - Toxicity stays a number and lowers Vitality for every dose, also a repeated one.
  - The Consume button asks what it is used on and picks the thing (a wound only from those the potion fits: causes and Wound Levels); a closed dialog or nothing to pick spends nothing.
  - A second dose of the same potion on the same target asks "do you really want to use another one?": on yes the dose is spent and only the toxicity takes hold.
  - Gear marked Consumable still works as before; nothing was converted (rules/potions.mjs, helpers/potion.mjs, data/item-potion.mjs, sheets/item-potion-sheet.mjs).
- The macro `scripts/imports/import-potions.js` makes the 137 potions, poisons, narcotics and drinks of Alchymie 2.0 (the guide "Průvodce lektvary") as items of the type potion in the world folder "Lektvary 2.0":
  - The effects of the gear version become the lines for a living creature, the eight poisons that go on a blade also get the poison of the blade as a line for a weapon, Hasipál, Kostihlaď and Mast pana Bolíto lower the Wound Level of a wound of their kind by one for good, Krunýřník is for armor, and the toxicity is set after the item is made so the system makes the toxicity effect itself.
  - Inks, tobacco and the pyrotechnics stay gear.
  - The same macro makes the 134 recipes that make a potion (the result is the finished potion with its toxicity effect) and, with the third button, saves potions and recipes to the system compendiums (alchemy, gear for drinks, formulas; the same-name entries of the old import are replaced after a JSON backup) (tests/potion-import.test.mjs).
- Injury causes: an injury can come from poison or disease as well as blunt, edged, piercing and fire (`INJURY_CAUSES`, config/vocab.mjs; names in `INJURY_TYPES`). Weapons, armor and the mannequin keep the four damage aspects (`DAMAGE_ASPECTS`).
- A change action about a wound can be limited to one cause of wound (the "kind of wound" under "about").
- The Add button of the Effects tab of an item with an Actions tab opens the effect menu (a blank effect and the effect compendiums) instead of adding a blank effect at once.
- The macro `scripts/imports/set-injury-kinds.js` fills in the kind of injury (Druh újmy) of the wounds of the Item compendiums and the world that have none:
  - An otrava is a poison, a choroba, nemoc, zánět or sněť a disease, and a bodná, sečná, drtivá or popálená rána its kind, by the names of the system's own wounds first and then by words.
  - It changes nothing else, leaves a wound whose name tells nothing and one that already has a kind alone (a mismatch is listed to check by hand).
  - And has Report only and Apply (JSON backup, packs unlocked and locked again).
  - The wounds on actors are not touched (tests/injury-kinds-macro.test.mjs).
- More alchemy macros in `scripts/imports/`: `export-alchemy-to-packs.js` (world to system packs), `reorganize-alchemy-packs.js` and `reorganize-gear-and-raw.js` (folders of formulas, Suroviny and gear), `copy-raw-from-gear.js`, `restore-alchemy-effects.js`, `fix-alchemy-effects.js` (Zbožník skills, wound actions of the healing items) and `add-sleep-and-cures.js` (the effect Spí, cure actions, tags). Each has a Report only mode.
- The empty compendium "Těžké otravy" (Poisonings (Severe), folder `packs/poisons`) is gone; poisons live in the alchemy pack.
- The diseases are standalone effects in the compendium "Nemoci" (tags illness, infection, plague), no longer trait items; what the item notes said (contagion, phases) is at the end of the effect text.
  - Drinks: a failed Vitality test after drinking adds the next drunkenness level on top of the ones the character has (they stack), a critical failure adds two (macros "Opilost +1" and "Opilost +2"), a critical success takes the drink's effect (and its toxicity) off again.
- Drunkenness (je uvolněný ... je v jiné dimenzi) and hangover (má kocovinu I-IV) are standalone effects in the compendium "Opilost a kocovina" again (tags alcohol and hangover), no longer trait items of the diseases compendium; the empty "Alcohol Effects" compendium is gone.
- The empty compendium "Scarmark Merchants" is gone; the system compendiums have Czech names (labels only, ids unchanged).
- Consuming: clicking the vial puts the effects of the item (and its toxicity) on the one who drinks, except those an add-effect action hands out.
  - A "when consumed, add effect" action now offers only the selected tokens (an older action keeps acting on the one who drinks), and "when consumed, remove effect" still offers self and selected tokens.
  - Macro `mok-a-krme.js` puts the ordinary food and drink in the folder "Mok a krmě" of the gear compendium.
- A stronger poison replaces a weaker one: an effect with a higher poison grade (mild, strong, fatal) removes the lower-grade effects of the same character when it is added (`supersededEffects`, `EFFECT_TAG_GRADES`).
  - A weaker one never removes a stronger one.
  - Macros `set-alchemy-effects-unique.js` (every alchemy effect "one at a time") and `add-warnings-and-vitality.js` (Nelegální/Návykové lines, a Vitality test after consuming poisons, narcotics and alcohol).
- A "send message" action can be marked "To the GM only": the text is whispered to the GMs and is not written in the shared card (for reminders such as "Eve drank X, add Y after the combat").
- Tags on effects, like the tags of items: chips on the effect sheet, a + menu of the vocabulary by axis (general tags last), a cross to take one off, and parents (a strong poison is also a poison, sleeping is also unconscious, a perfume is also grooming). An effect also counts as tagged with its statuses.
- A remove action can take off everything that carries a tag ("By tag" in its roll-down, stored as `tag:<tag>`): the effects of the target and the injuries or affliction traits that pass effects to it (the item goes with them, as a cure removes the sickness itself).
- The status Asleep (Spí): Move 0, melee attacks against it +30, no defense but Ignore, the turn is lost; its tag is "sleeping".
- The dialog that asks which wound a change action treats shows the Wound Level and whether it bleeds.

### Changed

- The workbench and formula sheet call what a craft needs but nobody spends (fire, water) "Podmínky" in Czech and "Conditions" in English instead of "Živly" / "Elements" (labels and help texts only, the code name stays `atHand` / `CRAFT_ELEMENTS`). Two new conditions to tick at the workbench: Světlo (light) and Tma (dark).
- The tag vocabulary has the two kit tags of the alchemy library, `herbalist-kit` and `alchemy-kit`, under Tool, with a line each in `docs/TAGS.md`.

## 1.5.8-beta - 2026-12-09

### Added

- Alchemy 2.0 follow-up macros in `scripts/imports/`: `change-potion-icons.js`, `delete-old-alchemy.js` (removes the world compendium of the old alchemy) and `translate-alchemy-2.js` (Czech game terms in the imported texts).
- One-time import macro `scripts/imports/import-alchemy-2.js` (Report only / Import, with a JSON backup): Alchemy 2.0 as world Items in folders, formulas, three roll tables and the blade poison effects in Weapon effects and Poisonings (Combat); it removes the five replaced items from the gear compendium.
- Sorting every table of a character sheet by a column: a click on a column header orders that table, a second click reverses it (no arrow on the header, it would widen the cell and break the columns).
  - It works in the skill categories (Skills, Combat, Esoterics), the combat lists (melee, missile, injuries), invocations and psionics, the Armor list, every section of the Gear tab, the plans and formulas, and the Containers section (a container moves with the containers nested in it).
  - Every column sorts except Notes and the icon column; numbers sort by value (also "1.5 kg", an unbreakable DUR as the largest), text by name with digits read as numbers, an empty cell is always last.
  - The order belongs to that one table, on the screen only: nothing is saved to the items, so the same weapon sorted in Combat stays where it was in Gear, and a player who only observes a character can sort too.
  - The sheet keeps the choice while it is open and puts it back after every redraw; it is gone when the sheet is closed.
  - The Effects tab (no column headers) and the Containers tab (blocks, not a table) have nothing to sort by.
  - `module/view/table-sort.mjs` (`isSortableColumn`, `sortKey`, `sortedOrder`), `module/sheets/table-sort.mjs` (`wireTableSort`), styles in `css/actor/gear.css`, hint `SCARMARK.Gear.sortHint`.
- Containers tab: a click on the name of a container folds it (its contents are hidden, an arrow before the name shows the state) and a second click unfolds it.
  - A container on this tab (its block and the pouch rows in it) no longer opens its sheet on a click at all, as every other row does: the pen icon edits it; what is stored in it still opens on a click (`row-clicks.mjs`).
  - On the screen only: the sheet remembers the folded containers while it is open and puts them back after a redraw. Pouches inside a container do not fold on their own.
  - `module/sheets/container-fold.mjs` (`wireContainerFold`), styles in `css/actor/gear.css`. No tooltip on the name.
- Games played for items: on a draw the staked items stay with their owners; every player who staked gets a dialog with who drew and what each staked, the game waits until all agree, then the players hand the items over themselves (`payPot`, helpers/challenges.mjs).
- Sejmi elfa (`scripts/games/sejmi-elfa.js`; picture, points, spread and number of shots in `scripts/games/sejmi-elfa/config.mjs`; also runs alone from `scripts/games/sejmi-elfa/macro.js`): every player takes 3 shots at a picture of an elf, all at once.
  - Each shot opens a window on the player's own client (new questions `aim` and `aimResult` of `game.scarmark.challenges`, user queries `challengeAim` and `challengeAimResult`): pick Ranged or Close Combat, click where to aim, and the roll (made on the challenger's client) sets how far from the aim the shot lands; the masks of the picture say what it hit.
  - Points by difficulty (eye 10 ... body 1, the rest 0), most points win.
  - The window stays the same for all three shots and the picture can be zoomed.
  - A player's shots go to the chat in one card after the last one, then the card of the results, then the payment, then one stake dialog (no separate "play again" question in games for money).
  - X leaves the game at once; `aimResult` may answer `quit`.
- A game of a challenge survives a reload: the challenger gets Continue/End at the next start and the game goes on where it stopped; accepted challenges and the pledges of invited players survive too.
  - Every shipped game saves its state (`api.saveState`) and its rolls, cards and shots before they are shown, and never stakes or pays twice.
  - Stored on each user's own User document (flag `challengesState`, helpers/challenge-store.mjs).
- Token look (`helpers/token-look.mjs`): click a token (a press and release without dragging; the same token again or any other click hides it) and a label over it shows what an onlooker would see.
  - Only players get it, on the tokens that are not theirs; the GM gets none.
  - Armor is one line per material - the "(...)" of the piece name - with its pieces after it ("brigandina: Paže, Nohy, Kyrys"; `outermostArmor`, rules/armor-layers.mjs).
  - Weapons and containers are shown without their "(...)" parts (`withoutParens`), weapons also without a trailing roman numeral (`withoutNumeral`).
- Workbench: an (i) at the right end of the tabs tells on hover how to use the window (one text for the craft tabs, one for the own-way tab).
- Workbench, several sets at once: a number field with - and + (1 to 99) next to the Outline roll-down (the Czech label Předpis is now Nárys).
  - The bench asks for ONE set (a tool is still one) and the other sets take the same kind of ingredients from the rest of the inventory when Craft is pressed; each set is its own craft test, all rolled together.
  - The help shows what all sets need and, when the inventory covers fewer sets than asked, says "Máš materiál pouze na výrobu Nx předmět"; the bench is not emptied when the number changes (`craftableSets`, `scaledRows`, `craftableBatch`; docs/RULES_INDEX.md).
- Formula rows may offer alternatives with `|` (`cloth+scrap|cloth+strip`): an item serves a row when it has every tag of any one alternative (`+` is still "all of them"). The formula Pochodeň now asks for `cloth+scrap|cloth+strip`, so a thread of cloth no longer serves as its rag. The tag field of a formula takes the `|` typed; the tag menu adds to the last alternative (docs/TAGS.md).
- Tag `thread` (a component, no parent) and the material tag `hair` (organic). The part Nit is now Nitě and carries `cloth` and `thread` (a row can ask for `cloth+thread`); new parts Vlasy, Koňská žíně and Žíně jednorožce (0.005 kg, the smallest weight of the library; each a bundle) carry `hair` and `thread`. Formulas that asked for the item Nit by name (bowstring, fishing line, wick, tent, blanket, sewing a panel ...) now ask for the tag `thread`. Koňská žíně is a part of the three saddles and of Uzda a otěže, Vlasy of Sada na převleky and both Panenka. Characters keep their old Nit items, which no longer serve a formula until they get the tag (docs/TAGS.md).
- Parts chains of string and cloth: the destroy ways Roztrhat and Rozplést (panel into strips, strip into cloth fibre, rope into twine, twine into thread, thread into fibre).
  - The parts Cloth fibre, Twine, Spike (the missing part of the Pickaxe and the Grappling hook) and Leather sac (cut into 2 leather panels; the waterskins fall into it and a cord).
  - A way for Wick; Trophy (Pelt) gives its Fur pelt; the containers fall into their leather, cloth and wood (the Barrel into planks and hoops).
  - What a destroyed item gives is worth and weighs at most the item (docs/TAGS.md, Value and weight of the parts).
- More parts and tags: the component tags bead and ring; the parts Bead, Silver band, Gold band, Ink, Iron spike and Small gem (parts of jewelry, measuring instruments, scrolls and maps, card decks, books of magic, vials and some tools); the material tag meteorite (a metal, level with steel) with the parts Meteorite blade, head and plate; the two Meteorite ore items carry ore + meteorite (docs/TAGS.md).
- New formulas: Weave thread, Twist twine, Braid cord, Braid hemp rope, Spin bowstring, Spin fishing line, Make wick, Sew cloth panel, Sew leather panel, Bedroll, Tent and Rope ladder; the Czech names are Spříst tětivu, Spříst rybářský vlasec, Splést šňůru, Splést konopné lano, Sešít kus látky, Sešít kus kůže and Vyrobit knot (docs/TAGS.md).
- Seven more traps (Lapací síť, Nastražená kuše, Čepel na pružině, Past ze střepů, Jedová jehla, Kyvná kláda, Zábleskový prášek) and four effects they leave (docs/LIBRARY_CONTENT.md).

### Changed

- Armor tab, the hit locations box: the two roll-downs of the GM (add, delete) are replaced by "+ Vložiti" and "- Odníti" in the frame of the box, at the top right on the line, as the title is at the left.
  - "+" opens a dialog with a roll-down of the locations the actor does not have yet and creates the one picked (a notice when there is none to add).
  - "-" switches deleting on: the tables and the parts of the figure are clickable, a click asks and deletes that location, a second click on "-" ends it.
  - The links stand in the legend of the box (`combat-section.hbs` takes an inline partial `legendActions`), so they are on the title line at its right end and the line runs between.
  - A part of the figure whose location the actor lacks (a deleted thigh, hand ...) is now dark and cannot be pointed at, a location with no armor is a part of the figure that can be clicked and named (`sheets/armor-locations.mjs`, `sheets/armor-doll.mjs`; `armorDoll` gives `slots`; the context no longer has `armorLocationChoices`; keys `ArmorTab.locationLabel`, `ArmorTab.nothingToAdd`).
  - A location with no armor that has neither a table nor a part of the figure (an animal's tail or wing, a second head) is listed by name while deleting, `armorDoll` gives `loose`; a click on its name deletes it.
- Containers tab: the icon that empties a container is named "Vybalit vše" / "Unpack all" (`SCARMARK.Container.unpackAll`), it puts everything the container holds back into the inventory; "Vyjmouti (navrátiti do výbavy)" stays for the icons that take one item or one pouch out. The weight ("used / capacity") of every container block stands in one column of the same width, centred, whatever icons the block has (the store icon is not always there); a pouch's weight is centred in its column too.
- The sorting of the Gear tab lists (now a single click on a header, not a double click) no longer rewrites the `sort` of the items.
  - It used to put the items in the new order for good, so the same weapon or armor piece moved in the Combat and Armor tabs too; it is now the same display-only sort as the other tables (see Added).
  - Removed with it: `sortUpdates`, `sortList`, `sortColumnOf`, `sortKeyOf`, `wireSectionSort`; `compareKeys` (rules/inventory.mjs) is exported for the new sort.
  - Nothing stored changes, items keep the `sort` they have.
- The tooltip of a container on the Containers tab shows the fill bar but no longer lists what it holds (it is on the screen). On the Gear tab and everywhere else it still lists the contents. `itemTooltip` takes `showContents` (default true).
- The "store in a container" icon is gone for a container that holds containers, on the Containers tab and in the Containers section of the Gear tab: it could go nowhere (`CONTAINER_NEST_LEVELS`). An empty container and a pouch still have it. New `canBeStored` (rules/inventory.mjs), flag `canBeStored` on `containerBlocks` and `containerRows`.
- Names of parts in the library items (Saddle, Journal, Book, Tent, Drum ...) follow the Parts compendium (Kus kůže, Pruh kůže, Kus látky, Pruh látky, Dřevěná deska, List pergamenu, Železný prut), so a destroyed item gets the library name.
- The betting dialog is drawn from `templates/dialogs/betting.hbs` (same look); the stylesheet `css/dialogs/betting.css`, whose unscoped `.sm-stake-*` rules had changed the live dialog, is removed.
- The wound migration runs at once on the active GM's client instead of after a fixed 3 seconds, and again when a GM becomes the active one (a user connects or leaves).
- The value of an item is always a whole number: a decimal is rounded down (`valueField`, data/shared-fields.mjs, on every typed, imported or worked-out value). Eight snapshots of measured parts in the `gear` and `formulas` packs that held a decimal value were rounded down (among them Svíce, Pochodeň, Černá svíce, Vosková destička, Vosk a pečeť, Křesadlo).
- What a destroyed item gives never weighs more than the item: a measured part (wax, tallow, ink, tinder) keeps its amount and the counted parts are scaled to the rest of the weight (Svíce, Černá svíce, Vosková destička, Inkoust a brk, Vosk a pečeť, Křesadlo).
  - Items that weighed nothing but gave parts that weigh now have a weight (the three Obrázek items and Úpis 0.02 kg, Provázek (10 stop) 0.03 kg).
- Workbench, Po svém způsobu: stacks of completely the same properties (name, picture, tags, value, weight, notes) are one line ("Nitě 9 / 12"; a number typed fills the stacks one after another); hovering over a line shows name, tags, value, weight and notes; a weighed item may be put in part (kg, 0.001 at least), and "Učiniti věc" makes the part from that part of the weight and, in proportion, of the value (`benchLines`, `spreadOver`, rules/crafting.mjs).
- Swindle and Animal Handling use Presence (`pre`) instead of Dexterity and Intelligence (config/skills.mjs); a creature or animal has no Presence, so they count 0 attribute for it, as Pickpocketing already does.
- Time panel: for a GM the Calendar button sits beside "Set date and time", the buttons that move the time back stand over Calendar and those that move it forward over Set date and time (two equal columns, `.sm-time-controls`).
  - The box takes the width of its content instead of a fixed 360px, and the compact panel keeps that width (it holds the buttons and the sky, moon and follow-scene rows invisibly, `.sm-time-ghost`, `.sm-time-reserve`); step buttons are as wide as their text.
  - A click anywhere on the panel (not on a control, not the end of a drag) switches between compact and full.
  - A scroll icon by the date shows the events of today in a tooltip (`eventsTooltip`, helpers/calendar-events.mjs) and the panel redraws when an event journal is made, changed or deleted (foundry/time-hooks.mjs).
- Calendar: the window opens 900px wide (820px at least); a day names up to three events (`NAMES_PER_DAY`, view/calendar-view.mjs) and the number of the rest sits at the right of the third row; the day cell is taller (4.9rem); the tooltip of a day lists every event, one per line, as written (`monthCells` `tooltip` is now the list of names).
- The button that leaves a game ("Přestat hrát" / "Ukončit hru" of a question and of the stake dialog) stands at the far left of the row of buttons (`order: -1`, css/dialogs/challenge-board.css; a question's request carries `leave`, rules/challenges.mjs `askRequest`).
- A game that is played again (Kostkový poker, Oko bere, Pět prstů) asks what it is played for again: after "Hrát znovu" the challenger gets the "Play for" dialog (honor, money, items) as at the start, and the stake and pot follow the new answer (`api.playForAgain`, helpers/challenges.mjs; the x of the dialog ends the game).
- Panna a orel: a stake into the pot at the start (as the other games); only the guesser is asked (Panna, Orel, Ukončit hru); the winner of the round asks next; the one who lost fewer rounds takes the pot; the list of results comes before the card of who won what (`api.round` takes `withdrawLabel`).
- Poháry Štěstěny posts one chat card per round; a round's win is paid before its loss is taken, so a promissory note is only for what the character still lacks (`betCard` takes `rolls`).
- Internal, no change for players: the melee and range attack declarations (helpers/combat/attack.mjs) take their dialog, the ammo or Spirit Capacity payment and the incoming-attack modifier from small named functions.

### Fixed

- Dragging an item out of a pouch (a container inside a container) onto another pouch, onto its heading or onto an item stored in it put the item into the outer container, as if it had popped out of all of them.
  - It now lands in the pouch under the pointer; a drop on the outer container goes there, and a drop on an item in its own pouch only reorders.
  - `inventoryDestination` (sheets/inventory-drop.mjs); the heading rows of a pouch carry `data-box-id` (templates/actor/parts/containers.hbs).
- The plans and formulas section of the Gear tab ("Plány a předpisy") had no text in its Add link ("Vložiti"), the Kind and Ingredients column headers, the edit and delete tooltips and the empty row: the lang keys were written without quotes in `templates/actor/partials/formula-section.hbs`. The render snapshots had `{undefined}` in those places.
- A player who loses more than the coins they have loses all of them and the rest becomes a debt with two promissory notes: the winner gets "Dlužní úpis - věřitel", the loser "Dlužní úpis - dlužník" (one for each winner when there are several, the debt shared out), both saying "<dlužník> jest povinen(povinna) níže zmíněné osobě částkou <sum>: <věřitel>".
  - Winners are paid what was really taken, not the whole stake (`payPot`; `iouItem`, `debtShares`, helpers/challenge-purse.mjs).
  - The bet card names who received a note (`betOwed`).
- Games that play for a pot (Kostkový poker, Oko bere, Pět prstů) post the list of results first and the card of who won and lost what last (it was the other way round): `showResults` before `payPot` in scripts/games/.
- The x of the question of a round leaves the game, like the Withdraw button (it was taken for running out of time: the game said "nobody answers" and a leaver did not rank last); `roundOutcome` reads the reason "withdrawn" of `ask`.
- Workbench: items of one name on a slot of the bench are one chip with their units added up ("3x Nitě", not three chips; `mergedChips`, rules/crafting.mjs), and the same sum is in the help ("9x Nit"); the line "You only have the materials to make Nx item" takes the whole width and wraps instead of being cut off.
- The workbench opened only after several clicks after a reload (its first opening read every item compendium). The formula library is now read a few seconds after the world is ready (`warmFormulaLibrary`, helpers/crafting.mjs, started in foundry/workbench.mjs).
- The blood drop of an injury no longer redraws the whole sheet (it twitched): only the header and the open tab are drawn, the other tabs when opened (`quietly`, sheets/actor-sheet-base.mjs).
  - Actor sheet listeners are wired only into the parts that were drawn again (`wireActorListeners`, sheets/actor-listeners.mjs), so a partial redraw does not stack a second set on the others.
- Update from library no longer wipes the actions of a character's item when its library item has none (`planItemRefresh`, rules/library-sync.mjs); a library item that has actions still replaces them.

### Removed

- Demonstration macros and development tools: scripts/macros/demo-*.js and the tools that installed, deleted and diagnosed them; scripts/imports/create-library-content.js, create-world-news-tables.js and import-history-events.js; scripts/tools/create-formula-items.mjs, create-part-items.mjs, refresh-parts.js and tag-items.js; artwork/mannequin/mannequin_old.png.
- Stale copies scripts/css and scripts/templates, and the leftover helpers/challenge-dialogs.mjs.test-backup.

## 1.5.7-beta - 2026-12-05

### Fixed

- Bets of challenges: a game macro made before the bet kind was stored (or with a stale one) lacked the "Play for" choice, the stake dialog and the bet card. A shipped game takes its bet kind from `CHALLENGE_GAME_FILES` (`betKindOf`, helpers/challenges.mjs), and the GM start rewrites a stale flag even when the macro text is unchanged (foundry/game-macros.mjs). The tiles of the betting dialog have a border and the coin boxes of the opponents dialog are a grid (css/dialogs/challenge-board.css).
- When the game files (`scripts/games/`) cannot be read at the start of the world, the GM is told ("The game files could not be read ...") instead of the games silently staying as they were; a question of a game (a bet) keeps to the longest time of a question (`CHALLENGE_ASK.max`), not of an invitation.
- The Add Wound button of "catch the blow on the armor" carries the side of the location, like the wound of a strike (both made by `woundDataOf()`).
- Putting on armor whose layer is taken showed the warning localized twice (a raw key); it is formatted once.
- The weight a carried character adds counts only gear that is really carried (`gearSummary`, `gearIsCarried`).
- The shop's item library (`libraryItems`) lets a world item win over a system item of the same name, and it and the tag list read only the compendiums of this system and of the world.
- An answer to a maneuver on a card from before the attempt was kept no longer throws.
- A gift whose answer never came (timeout, the other client failed) says "Giving failed: <reason>" instead of "declined".

### Changed

- Code clean-up (no change for players unless stated): `applyDerivedCombat` is split into `deriveEndurance`, `deriveLoad`, `deriveCondition`, `writeDerived` and `applySkillEsl` (new `skillModOf`, `eslOf`).
  - The actor sheet context is built by `prepareHeader`, `prepareSkills`, `prepareInventory`, `prepareWeight` and the combat row builders (sheets/actor-context.mjs).
- One `isGM` in the context of actor and item sheets replaces `canSyncLibrary`, `canRemoveSkills`, `canEditLocations` and `nerve.canEdit`; one `visibleFor` (sheets/sheet-layout.mjs) hides the GM-only and the unused tabs and parts of the gear and container sheets. The character, NPC and creature full snapshots now show the GM links of the Effects tab.
- Workbench, shop sheet and window, the Armor tab figure, row clicks, the search menu, the Actions panel rows and the settings are split into named pieces; the wound migration runs as the last awaited step of the ready hook; the game macros folder is made with `ensureFolder`.
- New partials templates/common/effect-header-links.hbs, behavior-selects.hbs and shop-stepper.hbs replace repeated markup; the weapon and missile sheets name their roll-down list `combatSkills`; the Spell and Invocation bodies lost the unused classes `spell-body` and `invocation-body`.
- Dead CSS removed (`.armor-box-none`, `.wb-extras`, `.wb-extras-list`, `.wb-tools`, `.wb-info`); the header row and tools column of the Effects list and Actions panel share one rule; css/README.md lists all 35 stylesheets in system.json order and the four `!important` exceptions.
- Bets: challenge-purse.mjs no longer writes console.log lines per bet; shops, barter and bargain share one start (`openSides`) and one refusal (`Refused`, `reasonOf`); `shopTrade` is split (`moveTrade`); one `wireShopCard` for shop cards and the workbench request card.
- Shared helpers instead of local copies: `tokensOf`, `ensureFolder`, `whisperGMsAnd`, `wholeCount`, `priceInPfennigs`, `purseTotal`, `stackCopyOf`, `stripHtml` (the activity log decodes an entity once; the tooltip decodes `&quot;` too), `foldAccents`, `loadRoom`, `isReligionSkill`, `psionicTarget` (rules/d100.mjs), `localizer`, `isActiveGM`, `movedBy`, `pickButton`, `itemCopyData` (a copy from the library no longer keeps `_stats`), `ownPacks`, `listEntries`; names are sorted by the language's collator.
- Challenge dialogs use `ownedTokenActor()` and `mayAsk()`; the stake arithmetic is in helpers/stake-math.mjs; combat dialogs use `readyWeapons()`, `offeredAims()`, `defenseWeapons()`, `warnCombat()` and `signed()`; the tooltip placement is the pure `tipPosition()`; `inTurn`, `askerOf`, `ownedCharacter`, `asPlayer` live in helpers/gm-relay.mjs and loot-gm `fail` is `refusal`.
- The item tooltip and the effect key picker are built from small functions; library sync, forms `runStep`, `containerTransfer`, craft, `makeItem` and the undo toast are split.
- The one-shot world migrations for 1.4.18 and older (scripts/imports/legacy, run-world-migrations.js and 14 more scripts) were retired; the content generators create-part-items.mjs and create-formula-items.mjs and the three macros of docs/macros moved to scripts/tools; assign-parts, tag-library-items and the stale mutation-check were retired.

### Removed

- Unused code: `rowFromItem`, `makeableFormulas`, `ingredientUnits`, `FLAGS.challengeGame`, `hasField`, `messageText`, rules/roll-targets.mjs, view/options.mjs; helpers only used in their own file are no longer exported.
- Packs LOG/LOCK/lost junk (5.7 MB to 3.9 MB), .DS_Store files and the two old audits; the golden test shows no permanent skip; added .gitignore.

### Added

- Tests: shopTrade, settleFor, catchBlow, mergeStacks rollback, stake math, tooltip position, carrying, groups, calendar events, giving, dialog keyboard, immediate effects, library helpers, the config contract, names, wholeCount, stripHtml, time and calendar views, Esoterics statistics, region moves, aimed strikes, stances, missing locations, heal days, arrowhead, unworn, loadRoom, derived skill pieces, actor context rows, row clicks, skill migration, `visibleFor`, css README; render snapshots of the animal, shop and trap actors, the effect sheet and the action and region items; tests/scripts.test.mjs also compiles scripts/tools. 1180 tests in all.

## 1.5.6-beta - 2026-12-02

### Added

- Nerve (Nervy): stored WIL minus stress points (`system.resources.stress`, set by the GM in the Nerve block of the Skills tab); a header bar shows it and a click rolls a Nerve test for frightening situations. The skill Rhetoric (Medový jazyk) on PRE, sunsign bonuses Libra +2, Leo +1, Gemini +1.
- Shops (GM sheet): "Add from the library" is the last row of the goods table, a shopkeeper description, a "Barter" tick, the greeting under the name.
  - A shop is open by hours of world time (from and to) and prices by percentage follow the species instead of the character.
- Shop window: coins as piles by value (payment takes from the person, then the container, then the nested one), quantity with + and -.
  - A proposed price with its own Bargain button.
  - And a Barter tab that sends the GM a trade proposal (Trade, Refuse, Alter the trade).
  - Bargaining is a chat card passed back and forth; an accepted card fixes the prices for the next trade.
  - The Item Piles merchant macro also copies goods in containers and tops up an existing shop.
- Challenge bets: every game posts the same cards ("kolo X", "hod", "sázka", "výsledek"); the dialog counts coins (Pfennig, Griwna, Gulden) and items; a loss beyond the coins makes a "Dlužní úpis" item. `betCard`, `stake`, `payPot`, `settle`, `moneyText` in the macro API, query `challengeSettle`.
- Games other than Poháry Štěstěny are played for honor (a tally), money (a fixed bet) or one item, picked by the challenger; a lost item moves to the winner.
  - The five games of scripts/games are made as Script macros by the active GM at world start and kept up to date by the flag `gameFile` (a hand-made macro of the same name moves to "<folder> (zálohy)").
- Rounds: `round` takes a question per player (`per`), `skip`, and multiple questions; a `groups` question is a board of tiles (css/dialogs/challenge-board.css). Poháry Štěstěny has a betting table dialog and settles each round; "Přestat hrát" leaves; Oko bere, Kostkový poker and Pět prstů ask "Hrát znovu?" (`api.showResults`).
- Workbench window: craft tabs with a roll-down of formulas, help line per ingredient and tool, a bench of slots (drop or roll-down), skill and modifier, elements and one Craft button; the own-way tab has a free bench, tools, a name, words, a roll and Send to GM. A Roll row in the formula sheet picks another skill. One break-up button for identical items.
- Gear tab: a "Blueprints and formulas" section; a measured amount model (oil, fat, wax, resin, powder, herb, ash, fibre, tinder, reagent, venom are weighed in kg; lumps merge, a split halves, destruction adds the measured parts); ingredient rows may ask for several tags joined with `+`; the Parts tab shows inherited tags as faded chips.
- Tags: a shared vocabulary with parents (metal, organic, mineral; `fuel`, `liquid`, `solid` are parents only), no typing on the Parts tab (chips and a searchable menu). 234 of 330 library gear items are tagged.
- Chat cards: a craft is one card and taking an item apart is one card; the character name is bold ochre.
- Wounds: location, side and impact type (`system.bodyPart`, `side`, `aspect`) on the injury sheet; fatal wound (Osudná rána) and arrowhead badges; female forms of texts about a character (`byGender`, `vitalStateKey`, `isFemale`); a wound made by a strike or an apply-injury action notes who caused it.
- Lists: one kind of list for weapons, missiles, invocations, psionics, armor and wounds (templates/actor/partials/list.hbs, `col-*` classes), folding in groups on narrow windows (`sm-fit-fold-1/2/3`), the ODL column shows the averaged durability.

### Changed

- Skills: every skill rests on one attribute (config/skills.mjs); the Skill Base is that attribute's stored value.
  - The cap of a stored level is the attribute x 5 (the SB column is now Cap; above it is marked, not clamped; the roll target stays capped at 95).
  - An attribute changed by an effect, fatigue, a wound or load moves its skills by 5 ESL per point; a manual change of the stored attribute never does.
  - A wound band below 50 % lowers PER too.
- Endurance, carrying capacity and Vitality come from the stored attributes only; a targeted change uses the effect key Carrying capacity (`system.mods.capacity`) or Endurance.
- The Parts tab of a gear item is GM only. Tags: `haft` is `handle`, waxes are `wax`; Dřevěné uhlí is removed from the Parts compendium; the Torch asks 0.05 kg fuel; the Lead bullet asks only the Fire element. The elements are Fire and Water (Forge left out, `CRAFT_ELEMENTS`).
- The trash icon of a gear item with parts: one click deletes (after 300 ms), a double click takes it apart.
- Armor durability is averaged over locations by `averageDurability` (rules/armor-wear.mjs) for the Armor tab, Gear tab, tooltip and sort; the Gear cell shows the average and is not an input. Only a location with armor has a box beside the mannequin.
- Wound list: the name column fits the longest name; the heavy bleeding column heads with a drop; the wound sheet reads "Dní do zahojení", Závažnost is derived, one Místo roll-down; Osudná rána replaces Kritický zásah everywhere. The wound line of a strike card is built by `woundLine`.
- Docs and tests: games of scripts/games are compile-checked by tests/scripts.test.mjs; tests/list-columns.test.mjs checks every list.

### Fixed

- A rider on a carrier keeps the view of its token (not hidden, only not drawn); a token whose actor has Move 0 cannot be moved by a player; a Riposte offers natural weapons too.
- A narrowing window: rows grew tall because a folded cell wrapped at every letter (css/base/mobile.css); lists dropped everything but the name at once (the Notes column takes the room that is left, `FIT_LIMITS.notes`); the character sheet blinked when a scrollbar came and went (`scrollbar-gutter: stable`).
- Checkboxes were drawn twice a pixel apart (pseudo-elements switched off, css/base/controls.css); dark effect icons turned into a black square on the light theme.
- The skill (i) no longer lists an empty attribute.
- The Gear tab search also scrolls to the found item (the sheet put the old scroll position back, `ScrollKeeper.cancelRestore`).

### Removed

- helpers/skill-cache.mjs, `TREATMENT_SKILL`, the CSS of `combat-stats-row`, `mend-heading`, `shop-desc`, sheets/mobile-view.mjs, sheets/row-folds.mjs, foundry/view-mode.mjs and the `combat-table` tables (`partials/table.hbs`, `markColumns`); the "not for sale" column and the Closed tick of shops; the free-text bet field; `withdraw` of `round`.

## 1.5.5-beta - 2026-12-02

The co-author's changes on top of 1.5.4-beta; his compendiums (the 1.4.18 state) are not taken.

### Added

- Adaptive actor sheets (sheets/adaptive-view.mjs, css/base/mobile.css): tabs become a menu, header stats go under the name, Notes and then numbers give way to an (i) tooltip, the Armor tab shows the figure alone when the boxes do not fit.
  - The client setting "Sheet view" can force the computer or the all-small view.
- Activity log in the browser console (filter "Scarmark |"): every item, actor, effect, token, combat and chat card created, changed (old -> new) or deleted, with the user (foundry/activity-log.mjs, rules/activity-log.mjs).
- Giving an item to a character somebody else owns: drag it onto their token or open sheet.
  - Their owner (the GM for an NPC) is asked and only on Accept the GM moves it (helpers/giving.mjs, rules/giving.mjs).
  - Skills, natural weapons and natural armor stay.
- Gear tags (Parts tab); item type Formula (tier, ingredients by tag, result, lowest skill, difficulty).
  - The workbench (hammer among the token tools) lists known formulas and blueprints, takes dragged items and crafts (success makes the item and spends ingredients, marginal failure changes nothing, critical failure spoils them).
  - "Send to GM" for anything no formula covers (a whispered card with spend, give, dismiss).
- Compendium Formulas (packs/formulas, 8 starter recipes: Torch, Sling, Snare, Deadfall, Fishing rod, Arrow, Bolt, Beartrap, Lead bullet).
  - Help shows what is missing and Break up buttons.
  - Elements Fire, Water, Forge claimed by the player (`atHand` on a formula).
  - 53 library gear items have parts (5 new parts); scripts/macros/crafting-test-kit.js gives the tagged parts and tools.
- The Gear tab search box (in the header row) finds every owned item including containers by name and tag; a click goes to the tab and row.
- Forms: other sheets for a character (a vampire and its human form).
  - A change moves attributes, skills, gear, natural weapons, wounds, traits, esoterics and effects and checks everything arrived first (helpers/forms.mjs, rules/forms.mjs).
  - Sheets are kept in the actor folder "01 Podoby".
  - The header has Add form (GM), a button per form and a remove mark.
- Challenges to a game: a dice button among the token controls opens the game picker (script macros of the folder "Hospodské hry"), the tokens to challenge are ticked and their owners invited (a GM for NPCs).
  - The API `game.scarmark.challenges` (`listGames`, `getSession`, `finishSession`, `ask`, `hasItem`, `round`, `roundNote`).
  - Settings "Challenge games folder" and "Challenge response time" (10 to 300 s, default 60).
  - A bet text shows in every invitation as `session.wager`; results post a ranked card; `ask` takes `multi`; user query `scarmark.challengeHas`.
  - See docs/CHALLENGES.md.
- Two ready games in scripts/games/: Kostkový poker and Oko bere (cheating items "Cinknuté kostky" and "Cinknuté karty" offered only to a holder). A game has no player count: the challenger may play alone.

### Changed

- The Burden (load steps) is no longer capped at 5: the most is the base AGL (`loadState` in rules/derived.mjs); the golden actor-derived fixture was recaptured.

### Fixed

- Changing form no longer ends in "ActiveEffect does not exist": the carried-effects sync runs once when the change is done and deleting already-deleted effects is no error (helpers/embedded.mjs).

## 1.5.4-beta - 2026-12-01

The co-author's changes on top of 1.5.3-beta.

### Added

- Solidify group (GM tool): Chain, Unchain and Solidify among the token controls and in the token HUD; only the leader moves a group; a solidified group shows members as small pictures on the leader; right click on a member gives an unchain and a crown button; token flags `groupId`, `groupLeader`, `groupMerged`.
- World news: the calendar's "Generate event" (GM) draws an event per country from two roll tables (plain text results, weighted) and sends it to chat; when a month passes, an event per country is told; settings `newsMonth`, `newsTables`; default tables made by scripts/imports/create-world-news-tables.js.
- The wound migration runs by itself at the first start of a world (the active GM; setting `woundsMigrated` after a run without errors).
- Helpers: `ForcedDeletion` wrapper (helpers/forced-deletion.mjs), token-tools, token-visibility, rules/removal.mjs.

### Changed

- Group chain and crown marks are 45 % of the token; a merged member is hidden through token visibility.

## 1.5.3-beta - 2026-12-01

### Changed

- Load (Burden) lowers only AGL, and so Move; it no longer lowers the ESL of skills and psionic talents (the owner's decision). Fatigue and wounds still do, 5 ESL per point.

## 1.5.2-beta - 2026-12-01

### Changed

- Heavy bleeding gives +1 Wound Level the moment it starts (lowers Condition only); every 5th combat round adds one more. The sheet has no field for these levels.

### Removed

- The Bandaged mark of a wound: every treatment needs a bandage ticked.

## 1.5.1-beta - 2026-12-01

### Changed

- Injury rows of the Combat tab: no bandage button (Treat stays); the drop switches heavy bleeding on and off; the days to heal can be typed in the row.
- Treatment and stabilising ask for the healer's Physician skill as a number, then list every aid to tick; only aids that do something for the wound count and no aid is taken from an inventory. The roll takes no effects of any actor.
- The kind and body part of a wound are read from the wound itself (stored, else name, note and the character's locations); they are asked only when nothing tells.

## 1.5.0-beta - 2026-12-01

The wound system rework. After the update run scripts/imports/migrate-wounds-1-5-0.js once (Report only, then Apply); until then wounds do not heal by time.

### Added

- Healing by time: every wound counts its days (1, 3, 7, 15, 30, 30) and the level follows downwards; the number can be overwritten; it waits while the wound bleeds or leaves the victim dying. The GM gets a card and a reminder after a Devastating wound.
- Treatment, stabilising, bandaging and leeches from the injury rows: a shared Physician roll (+10 per helper), required and optional aids, the outcome changes the days once.
- Catching a wound on the armor (a button of the strike card); a missile strike notes to check for an arrowhead; a wound remembers its aspect, body part and whether it is severed.
- An effect on an item can delete the whole item when it runs out.

### Changed

- Six Wound Levels: Superficial, Light, Moderate, Severe, Dire, Devastating; thresholds 1/4/7/10/13/17; trunk and head 1-6, limbs 1,1,2,3,4,5; new wound names; old armor locations converted on load.
- Vital wounds: out at 5, dying at 6 (head, neck, chest, belly, creatures too); amputation from 5; a severed neck kills; heavy bleeding from 4 (edged, piercing); Stun Test at 3-4.
- Heavy bleeding adds temporary Wound Levels (Condition only, gone when it stops). Every hit wears the armor (no 50 % chance).

### Removed

- The Mend Rate and the Mend Roll (field `mend`, CONFIG keys `mendRateMax`, `mendRates`, `mendLabel`, roll-modifier scope "mend").

## 1.4.21-beta - 2026-12-01

The co-author's version (based on 1.4.18-beta with the later review changes) merged with the owner's 1.4.20-beta and the archived old alchemy; the system compendiums are the owner's.

### Added

- Carrying: one token climbs on another (in a bag or riding); the carrier's owner answers on a chat card, refusal is an Agility contest; the passenger's weight and gear add to the carrier's Load; HUD buttons to get down and to shake off (helpers/carrying*.mjs). `system.weightOverride` replaces the default body weight of the token size.
- Parts of a gear item (Parts tab) and destroying it, by the way it is destroyed: trigger "when destroyed", action kind "destroy" (helpers/destroy.mjs, rules/parts.mjs).
- Action sets: several named sets per trigger; using or consuming the item asks which one (helpers/action-sets.mjs).
- Undo of a deletion from a character sheet: a toast with Undo and the restoring JSON in the console (helpers/undo-delete.mjs); a "save to compendium" button on item sheets.

### Changed

- Effects of items that are gone or not carried are also pruned at the start of a session and then once a minute.
- The world got the co-author's items, the tavern on the scene Most, macros, fog and chat messages; old `art/` paths became `art/scarmark/`. eslint knows `setInterval`.

### Removed

- 13 one-shot macros from scripts/imports that were copies of the files in legacy/.

## 1.4.20-beta - 2026-11-30

### Fixed

- Six scenes in the `scenes` compendium pointed at map files that do not exist (Pod statkem, Statek, Tiché místo, Městské uličky, Střed města, Most); each uses the path of the same scene in the owner's world, Most uses `battlemaps/road/Crossroads.jpg`.

### Added

- Macro scripts/imports/archive-old-alchemy.js (Report only, then Apply, with a JSON backup): moves the items of the alchemy and poisonings compendiums into the Items folder Stará Alchymie, keeps each poison effect on a physical trait, deletes every other copy and the four herb roll tables with their two macros. Applied by the owner 2026-12-01.

## 1.4.19-beta - 2026-11-30

### Changed

- Foundry's `Data/art` is shared with another system, so the `actors` and `scenes` compendiums point at `art/scarmark/(journal|maps|sounds|tokens)/` (209 paths). Another install needs its files under `Data/art/scarmark/`.

## 1.4.18-beta - 2026-11-30

The owner's rework of the combat maneuvers. Run scripts/imports/migrate-body-states-1-4-18.js once on a world; Hook is ticked on 42 weapons of the compendiums.

### Added

- Combat helper column "Actions": Catch breath (Fatigue -2), Stand up, Untangle, Break free (a maneuver of a grappled character against the holder).
- The GM's weapon box "Hook" (`flags.scarmark.hook`); Trip needs a weapon with Hook (ticked on Handaxe, Hatchet, Long Axe, Poleaxe, Glaive, Polehammer, Warhammer, Whip, Spiked Whip, Sickle).
- Actions have a "Load from compendium" icon (`loadActionFromCompendium`, rule `planActionRefresh`).
- The Store dialog offers only containers the item fits in, in the order of the Containers section (`containerTree`); a double click on a column header of an inventory list sorts by it (second click reverses); the item tooltip has badges (natural, polearm, hook, armor-piercing, not equipped, rigid, fireproof, not worn, trap); the time panel can be dragged (a double click on the clock docks it; `timePanel` setting `pos`).
- Looting: an unconscious body can be looted like a dead one (`LOOT_STATUS`).

### Changed

- Maneuvers have the Attacker's and Defender's Opportunity by the attack rule (`opportunity` in rules/outcome.mjs).
- Grappled, Entangled and Prone share one rule set and are never added up (the worst value counts): combat skills -20/-20/-30.
  - Other skills -20; STR, STA, DEX, AGL tests -20; Move none/none/half.
  - Attacks against +10/+10/+20; no Riposte; no Dodge while grappled; Dodge halved while entangled or prone, halved twice against missiles.
  - The statuses carry no effect changes any more.
- Maneuvers: Pin is gone, Grapple needs no free hand, Push is 1 m, Ram needs a 3 m run-up and a target with STR 20 or more stands firm, Entangle no longer blinds, Rapid fire only from a bow (`isBow`).
- Aiming: Mid 0, High and Low -10, a called part -20; Low got called parts; Disarm is not offered.
- Feint (-20), Power strike (1 Fatigue, -10, +2 Impact, Close and Unarmed only) and Rapid fire (-20 per shot) are choices of the attack dialogs.
  - Chain attack (-20 and 1 Fatigue per attack after the first, at most 3 a turn) replaces Rapid attack and the off-hand strike.
  - Defensive stance: attacks -20, Block and Dodge +20, no Riposte, Counterattack or Power strike.
  - Cover, Aimed fire, Aimed attack, Rapid attack and Two-weapon combat are no longer tactics.
- Containers tab: inner containers under a "Pouches, purses and other pockets" heading; Combat and Armor tab rows show icons only for Unequip and Take off.
  - Gear sections no longer show count and weight next to the category (`Gear.sectionTally` removed).
  - Items indented under their category; Notes column has a fixed width (`--sm-col-notes`) and other columns are centered.
- Item sheets: the Usage box of gear is one row (Trap, Consumable, Toxicity, Usable, Uses); the GM's Armor piercing, Polearm and Hook boxes sit in the Weapon box; the armor boxes Natural, Rigid, Fireproof are one row.
  - Inventory: guide lines per nesting level, sticky section headers with item count and weight, empty sections after Containers, shaded rows, right-aligned numbers.
  - Tooltips stay inside the sheet window; combat and armor rows have the Gear tab tooltip.
  - The calendar opens at a height that fits the screen.

### Fixed

- Unique effects given by owning an item (a "carried" or "owned" action): a second copy is refused silently, with no warning or "used" chat line (foundry/effect-unique.mjs `givenByOwning`).
- Search of the Add menus and roll-downs lost the click on a result because the form's submit redrew the sheet (`openSearchMenu` keeps its input and change events).
- The Effects tab trash can no longer wraps (`col-tools`, also on the Actions panel); the Load from library link of an actor's Effects tab is a keyboard button (sheets/a11y.mjs).
- Three clicks on a stack of identical items failed with "object is not extensible": every update that skips the capacity check gets its own options (`repack()` in helpers/inventory.mjs; also the rollback of a split and the use of a stack item).

### Removed

- Code review of 2026-11-30 (no change to rules, data, cards or sheets): helpers/skill-cache.mjs, a copy of new-arcane-skills.js, unused `normalize`, dead branches and options, `injuryRoll` trap leftovers, `.stat-roll`, LOOTING-PROGRESS.md and the old audits; finished one-shot scripts moved to scripts/imports/legacy/. Duplicates became one copy: `changesOf`, `isSuccess`, `isActiveGM`, `isPile`, `transferFailed`, `inUnlockedPack`, the combat dialog option lists, `controlledActor`, `esc`.

## 1.4.17-beta - 2026-11-30

The owner ran the migration in Foundry and confirmed it works; data change only when scripts/imports/migrate-armor-1-4-17.js has run.

### Added

- Armor boxes: Rigid helm, Natural armor (always on, never in the way; wears if it has durability) and Fireproof.
- scripts/imports/migrate-armor-1-4-17.js (Report only, Apply, with a backup): new names, layers, coverage, tier weights, the Stealth penalty as an effect of every brigandine, lamellar and plate piece, 27 exotic pieces, and the removal of nine kinds of pieces replaced on their owners.

### Changed

- Armor layers have names: 0 natural, 1 clothing, 2 under armor, 3 armor I (mail), 4 armor II, 5 outer; the sheet has a roll-down. From under armor up only one piece per layer, location and side is worn (Put on refuses and names what is in the way); a chest piece takes no place on the thigh.
- A wearing hit takes the outermost piece, and an outer piece takes the armor under it along; the chance stays 50 %. Stun Test: rigid helm +20, other head armor from under armor up +10, clothing and natural 0.

## 1.4.16-beta - 2026-11-29

### Changed

- Layer order from the body outwards: 0 natural, 1 cloth, 2 padded, 3 mail, 4 fur/leather/cuir bouilli, 5 rigid, 6 over everything (a surcoat); the Layer field takes 0 to 6 and the Armor tab has a row for it; a hit wears the highest layer first. Its migration macro was replaced by the one of 1.4.17.

## 1.4.15-beta - 2026-11-29

### Fixed

- The time panel could stay hidden (a client remembered it); it is always shown, the clock button no longer hides it.

## 1.4.14-beta - 2026-11-29

### Changed

- A weapon with Polearm ticked goes into no container ("That will not fit in there. What will you do with the shaft? Fold it up?"); one already inside stays.

## 1.4.13-beta - 2026-11-29

### Changed

- A container takes no more than its capacity; storing, dragging or raising a stack quantity beyond it is refused ("That will not fit in there any more, you greedy grabber!"). A pouch counts against the backpack it is in; over-full containers keep what they hold; chest actors on the map are not capped.

## 1.4.12-beta - 2026-11-29

### Changed

- The Gear tab has a Consumables section ("Ku spotřebě"); the Containers tab groups contents under the inventory categories and hides empty ones.

## 1.4.11-beta - 2026-11-29

### Changed

- Sheet tab order: Esoterics comes right after Skills.

## 1.4.10-beta - 2026-11-29

### Changed

- Weapons and missiles are equipped like armor is put on: the Gear tab has Equip ("Vyzbrojiti"), equipped ones sit on the Combat tab with Unequip ("Odzbrojiti").
  - Only equipped ones are offered in attacks, defenses, the combat helper and polearm maneuvers.
  - A natural weapon is always equipped and lives on the Combat tab.
  - A weapon that arrives starts unequipped; storing or not carrying it unequips; equipping takes it out of its container.
  - Weapons already owned stay equipped unless stored or not carried.

## 1.4.9-beta - 2026-11-29

The system needs no time module any more (Simple Calendar Reborn can be turned off).

### Added

- A calendar window (Calendar button of the time panel): a month with events, moon phases, season starts and the events of the selected day; the GM adds, changes and deletes events (journal entries in the folder "Calendar") and moves the world to the selected day. Simple Calendar notes work as they are; their folder is renamed "Calendar".

### Changed

- The "Chronicle" card reads the system's calendar; a non-repeating GM-only event is told to the GM alone.
- The time panel is docked top right beside the sidebar (compact and full versions, buttons for 10 minutes, 1 hour, 1 day both ways); the clock button among the token controls shows and hides it.
- import-history-events.js makes events of the system's calendar; no module is recommended.

## 1.4.8-beta - 2026-11-29

First two of three steps away from the time modules: SmallTime is no longer needed.

### Added

- A time panel: time, date, season with sunrise and sunset, moon; the GM moves time (1 and 10 minutes, 1 and 8 hours, 1 day) or sets it; each client remembers whether it is open and where.
- Scenes follow the time of day (a switch in the panel): sunrise and sunset by season (spring 6:00-19:00, summer 5:00-21:00, autumn 7:00-19:00, winter 8:00-17:00; dawn and dusk 4 hours); the moon lights the night (darkness 1 at new moon, 0.6 at full). While SmallTime is active the system leaves the darkness to it.

### Changed

- A combat round takes 60 seconds of world time. SmallTime is no longer recommended.

### Fixed

- 31 December of a leap year showed as 1 January (Foundry's calendar fault; the system uses its own calendar class).

## 1.4.7-beta - 2026-11-29

### Added

- Armor is put on and taken off: the Gear tab lists unworn armor with "Put on", the Armor tab lists worn armor with "Take off".
  - Only a worn piece protects, wears and lets its effects act (`system.worn`, true by default).
  - Armor that arrives starts off; stored or not carried comes off; natural armor is always on.
  - Of a stack one piece is put on; a chest or a pile has no Armor tab.
  - The Armor tab shows each piece's weight.

## 1.4.6-beta - 2026-11-29

### Changed

- Czech: bolts are "Šipka pro samostříl" (translate-descriptions-cs.js); "Compendiums" is ticked when its dialog opens.

## 1.4.5-beta - 2026-11-29

### Added

- scripts/imports/translate-macros-cs.js (Report only, Translate, Restore English): Czech names and texts of the world and Scarmark Macro compendium macros and folders. refresh-system-macros.js also updates the old copy of "Push a world compendium".

## 1.4.4-beta - 2026-11-29

### Fixed

- Drop a Candle / Torch / Lantern work for a player: the GM's client puts the token down (user query `scarmark.dropLight`, helpers/light-drop.mjs, `game.scarmark.dropLight`; a GM must be connected).
- Light Picker: a burning torch leaves the inventory also when a candle or lantern is lit; a second torch replaces it; Drop a Lantern takes one lantern, not the stack.

### Changed

- Light macros find items and actors by Czech or English name; Czech translation of NPC, token and folder names, crossbow terms ("Samostříl", "Šipka do samostřílu") and the Dropped actors.

## 1.4.3-beta - 2026-11-29

The Czech of this version has had no proofreading by a person.

### Changed

- lang/cs.json: the 61 texts still in English are Czech; the Push and Ram maneuvers say 1 m and 3 m; the Vitality description names Tuhý kořínek.
- translate-descriptions-cs.js also translates actor and token names, characteristics, descriptions, abilities, journals, roll tables, folders, scenes, regions, action entries, diseases, poisonings, effect names and the Arcane 2.0 rune staves and scrolls, sentence by sentence when needed.

### Added

- scripts/imports/refresh-system-macros.js (Report only, Apply): brings the old English copies of the system macros up to the command of scripts/macros/.

## 1.4.2-beta - 2026-11-29

### Added

- A historical event may have no year (the card shows name and link only); import-history-events.js has one more event (80 in all).

## 1.4.1-beta - 2026-11-29

Also holds everything in the 1.4.0 "Actions, effects and traps" list below.

### Fixed

- Historical events of the calendar are announced again (the start lines, setting, flag and texts were lost when another version was copied over): the GM's client posts one "Chronicle" card with the events of the day when the day changes; later years and skipped days are not announced.
- import-history-events.js reports whether the installed system announces events and has a Replace button.

## 1.4.0-beta - 2026-11-28

### Added

- Trap actors: a trap is an actor of its own (type `trap`) with its own token; in an inventory it is a gear item with Trap ticked.
  - Its settings are on the item's Trap tab and the actor sheet (data/shared-fields.mjs `trapFields`).
  - Dragging it onto the map makes a trap actor in the folder "Traps" with a hidden token and a Region centred on it (circle or square, 1-20 squares; helpers/trap-actors.mjs); the actor goes with its last token.
- Trap behaviors (any number; region behavior type `trap`): when (stepped on, stopped on, passed through, stepped off), who, how often (always, once), pause the game, a Notice and an Avoid test with bonus and message, and what happens when both fail: an injury and a list of plain actions.
  - After it goes off a trap stays armed, is spent (untick Spent) or is removed; the placer is not caught (Known by).
- A player double-clicks a seen trap token to disarm it: the disarm test puts the trap back in their inventory as its gear item; the GM's Pick up button does the same.
- NPC gender (roll-down in the header); an effect can have a female form of its name (`femaleName`, copy remembers `maleName`, renamed with the gender; rules/effect-forms.mjs, foundry/effect-forms.mjs); "Update from library", "Load from compendium" and "remove effect" know a copy by either form.
- Action window: long roll-downs pick from a searchable menu (`wireSearchPickers`); an "add effect" action can make a blank library effect (sheets/actions/action-pickers.mjs); the Actions panel shows what an action does and the trigger is the tooltip.
- A trap that goes off is one card (who, the notice and avoid tests with dice, messages, the "goes off" actions; `goOff`, `rollTestInto`, `runActions(..., { run })`); on a card the words come before the dice (`textFirst`) and the tooltip lists the tests for any run that rolled one.

### Changed

- Gear tab: every weapon, missile and armor piece is listed in its category, also the ready and worn ones. A piece in use has a marked row (bar, tint, check mark) and a crossed icon that puts it away (Unequip / Take off); one that is not in use has the plain icon (Equip / Put on); natural weapons and armor are not listed on the Gear tab at all (they stay on the Combat and Armor tabs). New icons: sword, bow and arrow, protective shield (also on the Combat and Armor tabs); the weapon and armor icons used before (the khanda, the shirt) are gone.
- The Fumble and Stumble buttons of the Combat tab roll the real tests (DEX or AGL x 5, with roll modifiers and forced outcomes "fumble" and "stumble"); a failed Stumble puts Prone.
- The trap dialog has no injury; an injury is an injury action of the behavior (the stored `injury` field stays, unused).
- Library content: the six saved regions and the "Trap!" action entry are deleted (regions compendium empty); Past na medvědy, Ježci proti jízdě, Oko na zvěř and Dýmovnice I are traps now, Drát se zvonci and Prkno s hřeby are new (scripts/imports/create-library-content.js).
  - Every effect of the compendiums has a Czech name (original in `flags.world.smCsOriginal`) and 20 character effects have a female form.
  - The library wiring (15 action entries, the actions of Razor, Comb, Soap, Bandage, services, blade poisons, fear, panic and Spirit Shock effects) is in the system compendiums.
  - Armor names: "běžný" is gone, "kvalitní" is "výtečný", "mistrovský" stays.

### Removed

- The old traps (the owner's decision): action kinds "create region", "set it off", "disarm the trap", "show the token", triggers "goes off" and "disarm attempt", the marker actors and the Placeables folder, "Knows the trap" (`game.scarmark.knowTrap`, know-trap.js), demo-traps.js, "after it goes off" of a region behavior. The old English alteration entries (Repair armor, Repair weapon, Sharpened).
