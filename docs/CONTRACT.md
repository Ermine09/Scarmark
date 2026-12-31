# Persisted contract

What saved worlds, modules and macros depend on. Never rename or remove a stored field, flag, id, query, pack, setting or exported API member, change its type or narrow its choices; add one only when the task says so, and add it here in the same change. Templates only display values but read context keys, field paths and helper names from this contract: check `templates/` before touching anything a template could read. Rules for working: [AGENTS](AGENTS.md).

Where the code is the authority: ids in `module/constants.mjs` (`FLAGS`, `SETTINGS`, `PACKS`, `EFFECT_PACKS`, `QUERIES`), stored fields in `module/data/`, and the stored shape of every data model in `tests/schema/schemas.json` (the schema snapshot test `tests/schema.test.mjs`; `npm run schema:capture` regenerates it, only for a deliberate, approved change).

## game.scarmark members

Set in the init hook (`module/scarmark.mjs`):

- `config` (the `SCARMARK` object), `convertMerchants`, `applyToTokens`, `listEffectLibrary`, `listActionLibrary`, `artifactRuneUse`, `rechargeCapacity`, `initiateAttack`, `declareMeleeAttack`, `initiateRangeAttack`, `declareRangeAttack`, `initiatePsionicTalent`, `skillTest`, `attributeTest`, `stunTest` (`rollStunTest`), `defaultArmorLocationItems`, `updateFromLibrary` (helpers/library-sync.mjs; the macro `scripts/macros/update-from-library.js` calls it), `migrateSkills` (foundry/skill-migration.mjs), `changeActionFromEffect`, `changeConversionProblem` (rules/change-action.mjs), `dropLight` (helpers/light-drop.mjs; the Drop a ... light macros call it).
- `challenges` (`challengesApi`, helpers/challenges.mjs: `listGames`, `getSession`, `saveState`, `finishSession`, `showResults`, `ask`, `aim`, `aimResult`, `round`, `roundNote`, `hasItem`, `stake`, `payPot`, `playForAgain`, `settle`, `betCard`, `moneyText`; see [CHALLENGES](CHALLENGES.md)).
- `patrols` (foundry/patrols.mjs `patrolsApi`, from foundry/patrol-director.mjs: `canPatrol`, `patrolEnabled`, `setPatrolEnabled`, `patrolSettings`, `patrolTokens`, `isPatrolActive`, `setPatrolActive`, `showCones`, `conesShown`, `status`, `speed`, `setSpeed`; see [PATROLS](PATROLS.md)).

Macro API of an action (`actor`, `speaker`, `item`, `actionCard`) and the hook `scarmark.actionCardCreated`: [MACRO_API](MACRO_API.md).

## CONFIG.SCARMARK keys

`CONFIG.SCARMARK` and `game.scarmark.config` are the same object. Keys, values and function results must stay the same:

- `attributes` (str, sta, dex, agl, wil, per, pre, int, spi with label and row), `characterOnlyAttributes` (["pre"]), `characterAttributeKeys`, `creatureAttributeKeys`, `legacyAttributeMap` (eye/hrg/sml -> per, voi/com -> pre, aur -> spi)
- `weightUnitsPerKg()` (1 when metricUnits is true, else 2)
- `FATIGUE_STEP` (2), `LOAD_STEP` (0.2), `LOAD_MAX_STEPS` (5), `LOAD_MAX_FACTOR` (2), `WOUND_ATTRIBUTES` (["dex", "agl", "per"]), `CONDITION_BANDS`, `SHOCK_THRESHOLD` (0.25)
- `vitalWounds` (head/neck/chest/belly and the creature ones: {5: "out", 6: "dying"}), `vitalWoundFor()`, `vitalStates` (out, dying, dead)
- `personalities` (lawAbiding, practical, opportunistic, corruptible, vicious)
- `skillCategories` (skill, combat, esoterics; the older physical, communication, craft, religion, magic are folded in by `migrateSkillCategory` and the legacy keys of `mods.skills`), `SKILL_PENALTY_PER_POINT` (5)
- `ESL_CAP` (95), `spellLevelPenalty()` ((level - 1) * 5)
- `sunsigns` (12), `months` (12, with sunsign), `traitCategories` (physical, psyche)
- `damageAspects` (blunt, edged, piercing, fire), `combatSkills` (close, ranged, unarmed, arcane), `weaponSkills` (close, unarmed), `missileSkills` (= combatSkills; kept as an alias for macros)
- `effectKeys`, `missileVelocities` (low, high), `rangedBlockShields()`
- `woundLevels` ([0..6])
- `injurySeverities` (superficial, light, moderate, severe, dire, devastating), `severityKey()`, `injuryTypes` (aspect x Wound Level 1-6: name, heavyBleeding, amputation), `injuryFor()`
- `armorLocations` (19 canonical types: aim weights, injury thresholds, risk flags), `legacyLocationMap`, `locationKey()`, `covers()`
- `fumbleTestLocations` ({hand: 1, arm: 3}), `stumbleTestLocations` ({thigh: 1, shin: 1})
- `STUN_WOUND_LEVELS` ([3, 4]), `STUN_TARGET` (50), `STUN_RIGID_BONUS` (20), `STUN_SOFT_BONUS` (10), `STUN_SOFT_FROM_LAYER` (2; rules/armor-layers.mjs `stunHeadBonus`), `STUNNED_DURATION` ({value: 1, units: "rounds", expiry: "turnStart"})
- `armorPiercingNames` (/bodkin/i)

## Identifiers (module/constants.mjs)

`SYSTEM_ID` is "scarmark"; everything derived from it follows (flags scope, pack ids, query ids, settings scope, sheet registration scope, template paths `systems/scarmark/...`). Sockets: none.

### Flags (all under the `scarmark` scope unless noted)

| Document | Flag | Holds |
|---|---|---|
| Macro | `gameFile` | the file in `scripts/games/` a game macro was made from (the system updates a macro that has it) |
| Macro | `betKind` | "free" (every player bets what they like) or "ante" (one bet the challenger sets); for a shipped game `CHALLENGE_GAME_FILES` (config/challenges.mjs) wins over the stored flag, which the GM start puts right |
| Macro (world scope) | `demoFile` | the file of `scripts/macros` a demo macro was installed from; no longer written, may still be on old world macros |
| User | `gearLayout` | see below |
| User | `challengesState` | see below |
| Actor | `shockGrit`, `armorCatch`, `lootLock`, `pile`, `placedTrap`, `placedBy`, `regions` | critical Shock Roll combat id; a wound was caught on armor this turn cycle; `{ userId, sessionId, openedAt, expiresAt }` on a body being looted; true on a pile of dropped items; true on a trap actor made by putting a trap on the map (deleted with its last token); uuids of the regions made for a container placed on the map |
| Actor | `forms`, `formStash`, `formPending` | on an original `{ forms: [{ actorId, carry }], active }` (`active` = id of the form holding the character, null when the original does), on a form `{ origin, carry }` (`carry` is a list of `FORM_AREAS` keys, never changes after the form is made); what a form owned of the fields it borrowed `{ path: value }`; `{ from, to, form, claimed }` while a change is under way |
| Actor | `inspectedTraps`, `knownTraps` | uuids of the rigged containers and items whose "is inspected" behaviors went off for this character (helpers/trap-trigger.mjs inspectTrap); uuids of the rigged containers and items this character knows are rigged (they saw through it, or were caught while seeing it): they are asked whether to open or disarm it |
| Item (injury) | `potionsApplied` | keys of the potions whose immediate lines changed this wound (rules/potions.mjs appliedKeys): a second dose asks first |
| Item, ActiveEffect | `formHome` | id of the actor the piece belongs to; stays when the character leaves |
| Combat | `lastFatigueRound` | last round combat Fatigue and bleeding were applied |
| Combat | `initiativeRounds` | the initiative already rolled, `{ [round]: { [combatantId]: total } }` |
| Injury item | `bleedStamp` | world time up to which bleeding outside combat is counted |
| Injury item | `bleedingSince` | `{ combat, round }`: when its heavy bleeding started in a running fight |
| Combat | `surprise` | combatant id of the surprise attacker of round 0 |
| Token | `attacked` | turn in which it last attacked |
| Token | `leftCombat` | `{ combat, round }`: joined round kept for rejoining |
| Combatant | `joinedRound` | first round it fought in; missing: 1 |
| ChatMessage | `maneuver`, `carry`, `craftRequest`, `shopBarter`, `shopBargain` | see below |
| Token | `carriedBy`, `carryMode` | id of the carrier token on the same scene; `bag` or `mount` (config/carrying.mjs `CARRY_FLAGS`) |
| Token | `groupId`, `groupLeader`, `groupMerged` | shared group id; id of the leader token; true on every member merged into its leader (config/group.mjs `GROUP_FLAGS`) |
| Token | `pasteOf` | `{ batch, id }` on a freshly pasted linked token, removed as soon as its links are rewritten (helpers/paste-stacks.mjs) |
| Token | `patrol` | `{ active, home: { x, y }, settings?, path? }` (`path`: `{ points: [{ x, y }], loop ("backForth", "circle" or "random"), diameter, random? }`, `random` = the token wanders freely and keeps its locations; the locations the GM set on the map, docs/PATROLS.md "Path"): whether the token patrols, the top-left it was switched on at (no longer used for a leash) and, once it has one, its own complete patrol style (same shape as `system.patrol`; docs/PATROLS.md "Settings of a token"); written by foundry/patrol-director.mjs `setPatrolActive` ([PATROLS](PATROLS.md)) |
| Scene | `timeDarkness` | whether the darkness follows the time of day (a scene without it takes `flags.smalltime.darkness-link`) |
| Region | `trapToken`, `editing` | uuid of the trap token whose region it is; uuid of the saved region entry this region is a working copy of |
| JournalEntry | `historicalEvent`, `calendarDate` | id of a historical event `"<year>-<month>-<day>"` (a year before the era negative; a second event of the date ends in `-2`); `{ year, month (1-12), day, yearly }` makes it a calendar event. An entry without `calendarDate` that carries `flags["foundryvtt-simple-calendar-reborn"].noteData` is an event by that data (months and days from 0, `repeats` 3 = yearly): keep reading it |
| TableResult | `attached` | `[{ kind: "effect" or "action", uuid, name }]` attached to a result (rules/table-attachments.mjs) |
| Item | `key` (`FLAGS.itemKey`), `armorPiercing`, `polearm`, `hook`, `entryNames` | stable rules key (slug such as "close-combat", "buckler", "torch-lit"); weapon and missile; weapon; weapon; `{ <action id>: <entry name> }` for alter and remove actions |
| ActiveEffect | `ownedByAction`, `carriedBy`, `librarySource`, `improvedBy`, `alteration`, `unique`, `immediate`, `effectType`, `removeItemOnExpiry`, `loseAction`, `stance`, `expireWorldTime`, `onHit`, `onHitTest`, `onHitEffect`, `onHitToxicity`, `charges`, `femaleName`, `maleName`, `trapSource` | see below; the name of the trap that put the effect on, shown as its source |
| Item and effect (world scope) | `flags.world.smCsOriginal` | `[{ path, text (the English original), written }]` written by the former translation macro; `rulesName` (rules/names.mjs) reads the entry with path "name" |

- User `gearLayout`:
  - The Gear tab layout of a player for each character (sheets/section-layout.mjs).
  - A JSON string of `{ [actorId]: { bands: [[[section id]]], folded: [section id] } }`.
  - A band is one stack, or two stacks side by side; a stack is a column of categories top to bottom.
  - An older `{ order, folded, right }` is still read and turned into bands.
  - Section ids gear, consumables, weapons, missiles, armor, runes, formulas, containers.
- User `challengesState`:
  - What of the challenges survives a reload of that user's client (helpers/challenge-store.mjs).
  - A JSON string of `{ sessions: { [id]: session snapshot with the game's `state` }, accepted: { [challengeId]: { userId, until } }, pledges: { [tokenUuid]: { coins, items, value, until } } }`.
  - Written whole at every change.
- ChatMessage:
  - `maneuver`: `{ maneuver, actorUuid, targetUuid }` (old cards carry `flags.world.smManeuver` and still work)
  - `carry`: `{ sceneId, riderId, carrierId, mode }`
  - `craftRequest`: `{ actorUuid, uses: [{ id, quantity, name }], done }`
  - `shopBarter`: `{ shopUuid, characterUuid, give, take, done: "" / "trade" / "refuse" }`
  - `shopBargain`: `{ shopUuid, characterUuid, userId, shopName, characterName, haggle, lines: [{ basket, id, quantity, name, list, offer }], turn: "gm" / "player", round, done: "" / "accept" / "refuse", used }` (an accepted one fixes the offered prices for the next trade)

ActiveEffect flags:
- `ownedByAction`: an "owned" action made the effect transfer to the owner. `carriedBy`: on an actor's effect `{ item, action, effect }`, what put it there (a "carried" action); deleted when the item is no longer carried.
- `librarySource`: uuid of the library effect it was copied from; copies that exist keep working. `improvedBy`: the source an alter action came from, so one source cannot alter an item twice. `alteration` ("repair" marks the entry that repairs). `unique`: no second copy on the same item or actor.
- `immediate`: rewrites the stored values once, nothing stays in Effects.
  - `effectType`: character, gear, weapon, armor or wound (`EFFECT_TARGET_TYPES`, config/actions.mjs).
  - `removeItemOnExpiry`: when it runs out, the whole item goes.
  - `loseAction`: the chat says the bearer's turn is lost.
  - `stance`: a defensive stance (`TACTICS`, config/maneuvers.mjs).
  - `expireWorldTime`: world time at which a consumed item's effect expires.
  - `follower`: the effect data (or a list of them) an effect hands over on the same holder when it ends (a potion's line, or an effect of an item such as a fish going fresh to stinking); an item's effect that has one starts counting when the item comes to a character.
- `onHit` (weapon: fires when the weapon wounds),
  - `onHitTest` ("skill:<name>" or "attribute:<key>").
  - `onHitEffect` (uuid of what the target gets on failure: a library effect, or an injury item of a poison, which is copied onto the target with its effects; helpers/combat/poison.mjs `putOn`).
  - `charges` (wounding hits left; empty = no limit).
  - `onHitToxicity` (`{ value, name }`: the toxicity of the poison a blade was coated with, put on the target before its test; rules/potions.mjs `coatWithToxicity`).
- `femaleName` (female form of the name on a library effect and its copies), `maleName` (on a copy in the female form: its male name, kept by the system; `MANAGED_FLAGS`, rules/library-sync.mjs).

Flags stored in existing worlds but not read by the code: item `armorRework`, `armorBase`, `armorTier`, effect `armorStealth`. Leave them alone.

Lang keys `SCARMARK.Status.tactic.<id>` are the stored names of the tactic effects (English only).

### Settings (scope `scarmark`)

| Key | Scope, type, default | Use |
|---|---|---|
| `metricUnits` | world, hidden, Boolean, false | weights and distances converted to metric |
| `woundsMigrated` | world, hidden, Boolean, false | set by the wound migration; wounds heal by time only when true |
| `skillsMigrated` | world, hidden, Boolean, false | old skill items moved to the skill list |
| `showHiddenDescription` | client, hidden, Boolean, false | the macro `toggle-hidden-description.js` flips it |
| `lockMovementOutOfTurn` | world, menu, Boolean, true | a player moves a token of a running combat only on its turn (foundry/turn-movement.mjs) |
| `patrols` | world, menu, Boolean, true | patrols run (foundry/settings.mjs; off stops every patrolling token, [PATROLS](PATROLS.md)) |
| `viewMode` | client, menu, String, "auto" | "auto", "computer" or "mobile" (sheets/adaptive-view.mjs) |
| `historyAnnounced` | world, hidden, String | the last day whose historical events were looked up |
| `newsMonth`, `newsTables` | world, hidden, String / Object `{ countries, events }` | last month a world event was told for (empty before the first look, which only stores the month); the tables the world news dialog used last |
| `timePanel` | client, hidden, Object `{ compact }` | the time panel of the client |
| `combatPanel` | client, hidden, Object `{ compact }` | the combat panel of the client |
| `timeUndo` | world, hidden, Object `{ moves: [{ at, from, state }] }` | the last 3 moves of the time with the wounds and timed effects before them, for the undo button of the time panel ([TIME-UNDO](TIME-UNDO.md)) |
| `challengeFolder`, `challengeResponseTime` | world, menu, String "Hospodské hry" / Number 10-300 default 60 | the folder whose script macros are the games; seconds an invited player has to answer |

`CONFIG.time.worldCalendarClass` is the system's subclass of the core calendar (foundry/calendar.mjs); `CONFIG.time.roundTime` is 60.

### Compendium packs

Pack ids `scarmark.<name>` as declared in `system.json` (table: [RELEASE](RELEASE.md#packs)). `PACKS`: `actions`, `tables`, `regions`. `EFFECT_PACKS`: `character-effects`, `weapon-effects`, `armor-effects` (where a saved effect goes first; a gear or wound effect goes to `character-effects`; the alter action offers the effects of `weapon-effects` and `armor-effects`).

The packs `gear-effects`, `wound-effects`, `armor-alterations`, `weapon-alterations` and `poisonings-combat` were removed on purpose (2026-12-11; they held no effects except the 11 of `poisonings-combat`, now in `character-effects` under the same ids). The Actor pack `race-sheets` holds the base sheets of the races; the pack `racial-traits` was removed on purpose (2026-12-30, natural weapons and armor are in `weapons` and `armor`). The pack `formulas` has no constant (the workbench lists its everyday formulas to every character). The pack "poisonings" lives in `packs/poisons`.

A world compendium of the same name adds to a system one. The effect name is unique across every effect compendium of system and world (foundry/effect-names.mjs refuses the rest). `Compendium.scarmark.skills.*` links do not resolve (the skills are the hardcoded list).

The library traps moved from `gear` to the pack `traps` (2026-12-30) and kept their ids, so an old link `Compendium.scarmark.gear.Item.<id>` to one of them no longer resolves. Also on 2026-12-30: food and drink moved from `gear` to the pack `food`, bags and cases to `bags`, and `gear-funny` was removed after everything in it moved to `gear`; the items kept their ids. The system packs `regions` (empty) and `diseases` (the same diseases are in `choroby`) were removed on 2026-12-30; `PACKS.regions` still names the world compendium a region is saved to.

Injury fields added 2026-12-11: `healMode` ("" days, "effect", "special": `HEAL_MODES`; only "" counts days) and `healCondition` (text for "special"). Effect keys added: `system.mods.wound.<cause|any>.<woundLevel|heavyBleeding>` (`WOUND_MOD_KEY_PREFIX`), read from the character's own effects by `woundRuleMods` into the effective stats of every wound of that cause (data/item-injury.mjs), also wounds gained later.

### User queries (`QUERIES`, run on the active GM's client)

Registered in `foundry/queries.mjs` (`registerScarmarkQueries`; the combat ones in `registerCombatQueries`, helpers/combat/gm-update.mjs; the challenge ones in `registerChallengeQueries`).

| Area | Queries (prefix `scarmark.`) |
|---|---|
| Combat | `approveMove`, `updateCombatItem` (updates `system.broken` and `system.quality` only), `spendOnHitCharge`, `removeEffects`, `spendRegionBehavior`, `pauseGame` |
| Carrying, forms | `setCarry` (GM side `applyCarry`), `changeForm` (GM side `applyFormChange`) |
| Looting, piles, chests | `lootStart`, `lootTake`, `lootEnd`, `dropItem`, `dropLight` (payload `tokenUuid`, `light`: candle, torch or lantern), `pileStart`, `chestTake`, `containerTake` (a pile by `tokenUuid`, any container actor by `actorUuid`). The GM side takes the sender from Foundry's query options and falls back to the `userId` of the request |
| Shops | `shopOpen`, `shopTrade`, `shopBarter`, `shopBargain`, `shopBargainAnswer` |
| Potions | `potionResist`, `potionApply` (below) |
| Giving | `giveOffer` (to the owner of the receiver; the answer is true or false), `giveItem` (to the GM after acceptance) |
| Regions, traps | `placeRegion`, `setTrap`, `spendTrap` (since 2026-12-29: the trap is spent: its token goes and its parts are left as a pile; it no longer marks anything spent), `takeTrap`, `learnTrap` (since 2026-12-16: a character noticed a trap, it goes into `knownBy`), `unarmTrap` (since 2026-12-29: a trap whose `after` is unarmed gets `system.unarmed`), `spendRiggedTrap` (with `unarm` it sets `system.trap.unarmed` instead of unticking Rigged) |
| Challenges | `challengeInvite`, `challengeAsk`, `challengeAim`, `challengeAimResult`, `challengeHas`, `challengeSettle` (below) |

- Potion queries:
  - `potionResist` (to the player of the creature a potion is poured into, or the active GM; payload `giver` (a name), `victim` (uuid); answer `{ fights, roll: { level } | null }`).
  - `potionApply` (to the GM: payload `uuid` of the actor, `effects` the effect data; immediate ones rewrite the actor, the others are created; also sent by `applyEffect` for an effect an item action puts on a creature the user does not own).
- Challenge queries:
  - `challengeInvite` (answer `{ accept, tokenUuid }`; payload also carries the bet `wager` and the other challenged characters `others`).
  - `challengeAsk` (answer `{ choice }`, or `{ choices: [index] }` for a question with `multi`; a betting question answers `stakes: [{ counts, items, value }]` or `quit`).
  - `challengeAim` (payload `tokenUuid`, `request` with `skills`, `size`, `tally`; answer `{ key, x, y }`, or `{}`).
  - `challengeAimResult` (payload `tokenUuid`, `shot`, `seconds`; answer `{ shown }`).
  - `challengeHas` (answer `{ has }`).
  - `challengeSettle` (payload `tokenUuid`, `take`, `items`, `give`, `receive`; answer `{ ok, taken, debt, given, lost, moved, received, iou }`).

The challenge session carries `wager` (text), `play` ("honor", "money", "items", "" for a free game), `ante` (pfennigs) and `tally`; sessions are not stored. A game result with `ranking` (`[{ tokenUuid, score?, detail?, place? }]`) is posted as a chat card of the class `challenge-results`.

### Folder names the system makes

Actors "Traps" (`TRAP_FOLDER_NAME`), Actors "Dropped items" (`PILE_FOLDER_NAME`), JournalEntry "Calendar" (`CALENDAR_FOLDER_NAME`; Simple Calendar's `_simple_calendar_notes_directory` gets a readable name), Macros "Hospodské hry" (setting `challengeFolder`).

## Hooks

Registered when the module loads (all in `module/foundry/` unless a path is given):
- Actors and items: `preCreateActor`, `preUpdateActor` (actor-hooks.mjs).
  - `createActor`, `createItem`, `deleteItem`, `preCreateItem`, `updateItem`, `dropCanvasData` (action-hooks.mjs).
  - `preCreateItem`, `preUpdateItem`, `preDeleteItem`, `updateItem` (item-hooks.mjs: clear a stale container, delete a stack saved at quantity 0, Usable unticked at 0 uses left, refuse a new skill item).
  - `preCreateItem`, `preUpdateItem`, `updateWorldTime` (injury-hooks.mjs, the healing clock).
  - `createItem`, `updateActiveEffect`, `updateWorldTime` (effect-expiry.mjs).
  - `preCreateActiveEffect` (effect-unique.mjs, effect-names.mjs, effect-forms.mjs), `preUpdateActiveEffect` (effect-names.mjs), `updateActor` (effect-forms.mjs).
  - `createToken`, `deleteToken`, `deleteActor`, `deleteItem`, `deleteActiveEffect` (drop-hooks.mjs: auto-cleanup of a pile).
  - `preUpdateToken` (turn-movement.mjs).
- Chat and UI: `renderChatMessageHTML`, `updateCombat` (chat-hooks.mjs); `createChatMessage` (activity-log.mjs); `getSceneControlButtons` (challenges.mjs, time-hooks.mjs, workbench.mjs, helpers/group-ui.mjs, helpers/carrying-ui.mjs); `renderRegionConfig` (region-config-hooks.mjs); `renderRollTableSheet` (table-hooks.mjs); `renderChatMessageHTML` for the workbench request card (workbench.mjs) and shop cards (helpers/shop.mjs).
- Time and scenes: `updateWorldTime`, `canvasReady`, `updateScene` (time-hooks.mjs); `updateWorldTime` (history-events.mjs: today in history and the month's world event).
- Patrols (foundry/patrols.mjs): `canvasReady`, `canvasTearDown`, `renderTokenHUD`, `getSceneControlButtons`; the list of guards (sheets/patrol-list.mjs) listens to `updateToken`, `createToken`, `deleteToken`, `canvasReady` while it is open.
- Helpers: trap actors `createToken`, `updateToken`, `deleteToken`, `updateActor`, `deleteActor` (helpers/trap-actors.mjs, the regions of trap actors).
  - Carrying `preUpdateToken`, `updateToken`, `deleteToken`, `refreshToken`, `renderTokenHUD`, `controlToken` (helpers/carrying*.mjs).
  - Forms `updateActor`, `preDeleteActor` (helpers/forms.mjs).
  - Groups `preMoveToken`, `moveToken`, `updateToken`, `deleteToken`, `refreshToken`, `renderTokenHUD` (helpers/group*.mjs).
- From the ready hook on: `controlToken` (helpers/combat-helper.mjs).
  - `renderApplicationV2` (maneuver dialog prefill, helpers/maneuvers.mjs; dialog keyboard, helpers/dialog-keyboard.mjs; hiding the item tooltip, helpers/item-tooltip.mjs).
  - `renderDialogV2`, `closeApplicationV2` (helpers/tactics.mjs).
  - The double click claims of looting and piles (helpers/loot-client.mjs through helpers/token-double-click.mjs).
  - `helpers/combat-helper.mjs` adds a keyup (T) listener on the window and wraps `MouseInteractionManager.prototype.can` and `.callback` (token double click); `dialog-keyboard.mjs` adds keydown and pointermove listeners and `item-tooltip.mjs` a pointermove listener on the document.
- Also: `getHeaderControlsApplicationV2` (region-config-hooks.mjs, table-hooks.mjs: the Save and Attachments buttons), `userConnected` (wound-migration.mjs), `renderSceneControls` (time-hooks.mjs, helpers/group-ui.mjs, helpers/carrying-ui.mjs: icons), `canvasPan`, `canvasTearDown` (helpers/token-look.mjs: hides the token label), `updateChatMessage` (sheets/shop-window.mjs, while a shop window is open).
- Emitted by the system: `scarmark.actionCardCreated` ([MACRO_API](MACRO_API.md)), `scarmarkRidersChanged` (overlay redraw).
- Update and create options set by the system's own moves: `scarmarkPatrol` (a token update that is a patrol's step, foundry/patrol-director.mjs), `scarmarkCarry`, `scarmarkForm` (a worn or equipped piece stays so, an item effect keeps its countdown), `scarmarkWear` (an update that puts armor on or equips: the hook that takes put-away armor off leaves it), `scarmarkGroup`.
- Region behavior types: `step` (`when`: stored keys `crossed` and `stopped` keep their names, also `passedThrough` and `steppedOff`; `events` holds `tokenMoveIn`, `tokenEnter`, `tokenMoveOut`; `migrateData` in foundry/region-behaviors.mjs adds missing ones) and `trap` (`events`, `row`: the id of the trap's behavior).

## Stored data paths (system.*)

The schema snapshot test (`tests/schema`, `npm run schema:capture`) is the authority for every stored field of every data model; do not duplicate the list here. Derived values (prepared on each load, not stored) are listed where sheets, templates and macros read them. Only the non-obvious paths follow.

Actor types: character, creature, npc, animal, container, shop, trap. Item types: trait, skill, gear, potion, weapon, missile, armorLocation, armor, container, injury, invocation, spell, psionic, formula, action, region.

Actors:
- character, creature, npc, animal: `attributes.<key>.base` (character and npc also `pre`).
  - `resources.*` (fatigue, stress, condition, move, spiritCapacity, willCapacity).
  - `weightOverride` (body weight in kg, null = the default of the token size, config/carrying.mjs `BODY_WEIGHT_BY_SIZE`).
  - `gender` ("", female, male; config/vocab.mjs `GENDERS`; npc too).
- Patrols (creature, npc, animal only): `system.patrol` (optional SchemaField, data/patrol-schema.mjs):
  - `movement` (speedBasis, speed from 0.01 to 0.4 and 0.2 by default, speedRandom, speedMin, speedMax, opensDoors, intangible, leash: enabled and radius - stored but no longer used or shown).
  - `gaze` (mode, sweep, sweepDegrees, turnSpeed).
  - `stops` (enabled, minSec, maxSec - empty means fixed, lookAround).
  - `awareness` (lazy, diligent, zealous).
  - `profiles` (per level: active/passive cone angle and range, stopChance, reactions with id and params, and optionally its own `stops` and `gaze` of the same shape, which override the movement-wide ones while the guard is on that level).
  - Defaults from config/patrols.mjs.
  - Token flag `patrol`: `{ active, home: { x, y }, settings?, path? }` (on/off, where it was switched on (stored, read by nothing), the token's own style, its locations).
  - World setting `patrols` switches the feature on/off.
- Skills: `system.skills.<key>` = `{ level, faithPoints, notes }` (keys from the hardcoded list `SKILLS`, config/skills.mjs, never renamed; the entries of languages also have a `label`, keys start with "language-": "language-other" and "language-<random id>").
  - The derived `system.skillList` holds one record per stored skill shaped like a skill item (id and key = skill key, type "skill", name, rulesName, img, `flags.scarmark.key`, system: category, esotericKind, attribute1-3, sunsignBonuses, level, faithPoints, notes, sb, esl).
  - The item type `skill` stays for old items and ones kept for their own effects (shown "(old)"); a new skill item is refused.
  - Vitality is Skill Base x 5, not read from storage.
- Derived on character-like actors: `attributes.<key>.effective`, `mods.*` (see change keys below),
  - `rollMods` and `rollMods.always` (accumulators, built in `prepareBaseData`, never stored).
  - `fatiguePenalty`, `skillPenalty`, `endurance`, `wl`, `heavyBleed`, `condition {value, max, pct, band, vital, penalty}`.
  - `load {kg, capacity, max, pct, steps, overMax, passengers}` (`passengers` only when there are any: a passenger adds body weight plus carried gear), `burden`, `move`, `gearSummary`.
- container actor: `maxCapacity`, `description`, `movable` (a player who can open it may take it, helpers/chests.mjs), `isTrap` (Rigged, the GM's tick) and `trap` (the trap fields, edited on the GM-only Trap tab). Since 2026-12-11 it has no `actions` (the Actions tab is gone).
- shop actor: `barter` (the Barter tab), `keeper.description`, `hours { from, to }` ("HH:MM" in world time, empty = always open; the older `closed` tick is stored but not read), `speciesPercents` (percentages by species; `characterPercents` stay as stored); the coins of a trade are named by value (`coins: { value: count }`).
- trap actor: `shape` (circle, square), `size` (1-20 grid squares),
  - `after` (stays, unarmed, spent; `TRAP_AFTER`; since 2026-12-29 the old "removed" reads as spent, `migrateTrapSettings`; unarmed is new).
  - `unarmed` (boolean, new: the trap does nothing until the GM unticks it).
  - `kind` (trap, rigged; `TRAP_KINDS`).
  - `tier` (0-5: the avoid roll).
  - `disarmTier` (0-5, new: the disarm roll; an older trap's copy of `tier`, `migrateTrapSettings`).
  - `spotTier` (0-5, since 2026-12-16: noticing it).
  - `disarmModifier`, `avoidModifier`, `avoidTest` and `disarmTest` (since 2026-12-29: "attribute:<key>" or "skill:<name>", empty is Agility, or Dexterity for a rigged item, and Dexterity; the old `disarm` and `disarmDifficulty` migrate).
  - `behaviors` (by id; since 2026-12-29 exactly one, the others of an older trap are dropped on load: `when`, `who`, `pause`, `notice` (`test`, `difficulty`), `results` (new: for each of the twelve slots `spotCs` ... `disarmCf`, `{ then, learn }`; `TRAP_RESULT_DEFAULTS` when missing), `actions`; the old `name`, `disabled`, `frequency`, `spent`, `notice.message` and `avoid.message` are no longer stored, the two messages become message actions `message-<slot>`; the action triggers `noticed`, `avoided`, `spottedCrit`, `avoidedCrit`, `disarmedCrit`, `caughtCrit` and `goesOff` of an older trap are converted to the twelve result triggers on load, `OLD_TRIGGERS` in rules/trap-actors.mjs, one copy of an action under each result it stood for (copies get the id `<id>-<slot>`); an injury is an apply-injury action).
  - `description`, `knownBy` (actor uuids, and user entries `User.<id>` since 2026-12-16: the creatures of that user).
  - `passable` (since 2026-12-16, default true).
  - `source` (the gear item it was made from).
  - The old trap-level `spent` is no longer stored.
  - The gear item fields `system.isTrap` and `system.trap` hold the same trap fields; `system.isTrap` is in the compendium index of items (foundry/documents.mjs).

Items:
- gear: `tags` (lower case strings, edited as comma separated text on the Parts tab; crafting matches ingredients by them; vocabulary and parents in [TAGS](TAGS.md)), `parts`, `partData`, `usable`, `uses` (the uses ONE item has left, -1 = unlimited; `migrateData` in data/item-gear.mjs turns the old `usedUp` checkbox into 1 or -1), `isTrap`, `trap`, `rune`, `artifact.*`.
- armor: `quality` (what an unworn location has; -1 = permanent natural armor, 0 = destroyed), `originalQuality` (0 = not set), `coverage[]` `{ type, side, wear }` (side "" = both, "left" or "right"; `wear` an integer of 0 or more: durability that location has lost), `layer` (0-5: natural, clothing, under armor, armor I, armor II, outer), `natural`, `rigid`, `fireproof`, `worn` (default true; rules/armor-worn.mjs `armorIsOn`; anything that creates armor on an existing actor creates it off). Anything that rewrites the coverage list must keep each entry's `wear`.
- weapon, missile: `equipped` (default true; rules/weapon-ready.mjs `weaponIsReady`; created unequipped on an existing actor; follows the rules of armor `worn`), `quality` (0 = not breakable on a weapon), `impact.<aspect>` (-1 = aspect not available).
- armorLocation: `injury.<t1|t4|t7|t10|t13|t17>` thresholds, `side` ("", "left", "right").
- injury: `woundLevel` (0-6),
  - `woundedAt` (world time the wound was made, set when it is put on a character; shown as hh:mm dd.mm.yyyy and read by nothing else).
  - `vital` ("", out, dying, dead).
  - `healDays` (null = those of a fresh wound of the level), `healStamp`, `bleedWl`, `devastating`, `treated`, `leeched`, `arrowhead`, `aspect`, `bodyPart`, `severed`.
  - `contagion` (text, "Nákaza": how a disease spreads; shown on the sheet for the kind disease, and for any kind once it is filled in; added 2026-12-12, old wounds have "").
  - No `actions` (the old list is dropped when a wound loads).
  - Derived `severityKey`, `daysLeft`.
- formula (config/crafting.mjs): `tier` (everyday, handicraft, alchemy), `ingredients[]` `{ id, tag, item, quantity }` and `tools[]` `{ id, tag, item, bonus, required }` (`tag` is a spec: `+` between tags asks for all of them, `|` between alternatives for any one, [TAGS](TAGS.md); `item` names a required item), `atHand[]` `{ id, tag }` (`tag` is a key of `CRAFT_ELEMENTS`: the elements that must be at hand), `result { name, quantity, source }`, `resultData` (the kept data of the result item), `minSkill`, `difficulty` (-100 to 100).
- action (an entry of the action compendium; lives only in a compendium or the Items directory, never on a character): `system.actions`.
- `injuryPlace` of an apply-injury action (since 2026-12-17, empty by default, so old actions change nothing): where the wound is, "<location type>:<side>" ("shin:right", "head:"); the side may also be `random` (drawn when the wound is made) or `same` (the side of the last wound of the same run on the same character), config/actions.mjs INJURY_SIDE_RANDOM, INJURY_SIDE_SAME; the place `random` alone is any place of the body of the one hurt (INJURY_PLACE_RANDOM).
- Every item with actions: `system.actions`, a list of `{ id, name, disabled, kind, test, alteration, message, messageForms, effect, macro, rollTable, injuryName, woundLevel, heavyBleeding, vital, injuryCause, injuryPlace, injuryNotes, on, targetItem, when, source, sourceId, outcomeOf, outcome, about, changes }`.
  - `kind`: the action kinds in `ACTION_KIND_FUNCTIONS` (helpers/actions/kinds.mjs: includes `change`, `injury`, `table`).
  - `source`/`sourceId`: uuid of the entry the action was copied from and its id there ("" for a hand-made one; "Update from library" reads them).
  - `outcomeOf`/`outcome`: the id of the test action of the same list an action waits for (`when` "outcome") and the outcome (`cs`, `ms`, `mf`, `cf`, `success`, `failure`; `ACTION_OUTCOMES`).
  - `about` (`ACTION_CHANGE_ABOUT`: character, pickSkill, pickAttribute, gear, weapon, armor, wound) and `changes` (a list of `{ key, type, value }`: the only list field of an action, data/shared-fields.mjs `actionsField`).
  - `messageForms`: a message with a male and a female form divided by `|` (`GENDER_FORMS_SEPARATOR`).
  - Triggers include `taken` ("Taken from the map"), `carried` ("While carried": gear, weapon, missile, armor and container items, add-effect actions only) and `goesOff` (only on the Actions panel of a trap's behavior).
- Item `value` (every item type that has one): a whole number, a decimal is rounded down when the data is cleaned (`valueField`, data/shared-fields.mjs).
- Derived `system.effective` on gear, missile, container (`{ weight, value }`), injury (`{ woundLevel, heavyBleeding }`), weapon and armor (weight, value; armor also `quality`); `totalWeight` and `totalValue` are made from it.
- Region item: see data/item-region.mjs; shared trigger fields (when, who, frequency, pause) in `regionTriggerFields`.

The chat card of a run with a chain carries the attribute `data-sm-chain` (JSON, what each action of the chain did; read by the card tooltip; helpers/actions/cards.mjs `postRun`). Chat card button data: `data-catchblow` `{ victim, location, pieces: [{ id, after }] }`; maneuver buttons `data-sm-maneuver="<answer id>"` (a card posted before keeps a number there and its buttons say they are gone).

## Active Effect keys, statuses, helpers

- Change keys: the keys of `SCARMARK.effectKeys` (`system.mods.*`: meleeAttack, meleeDefense, missileAttack, incomingMelee, incomingMissile, skills.skill/combat/esoterics/psionic, injury, endurance, capacity, move, condition, burden, outnumbered, defense, impact; and `system.resources.fatigue`), plus `system.attributes.<key>.base` and `system.mods.skill.<Skill Name>` (Add = bonus, Override = sets ESL; matched by lower-cased name). The older category keys physical, communication, craft, religion, magic still count.
- Roll modifiers: `system.rollMods.<scope>` (scopes `all`, `allAttributes`, `allSkills`, `attack`, `defense`, `stun`, `fumble`, `stumble`, `shock`, `mend`, `spell`, `invocation`, `psionic`, `dodge`, `block`, `riposte`, `counterstrike`, `attribute.<key>`, `skill.<Skill Name>`; `ROLL_MOD_KEY_PREFIX`, `ROLL_MOD_GROUPS`, config/vocab.mjs); forced outcomes `system.rollMods.always.<success|failure>.<scope>` (value 1; 0 or less switches off; `ROLL_OUTCOME_KEY_PREFIX`, `ROLL_OUTCOMES`).
- Item change keys: `system.itemMods.weight`, `system.itemMods.value` (gear, missile, container, weapon, armor), `system.itemMods.woundLevel`, `system.itemMods.heavyBleeding` (injury); `ITEM_MOD_STATS`, config/actions.mjs.
- The placeholder `@pick` (`PICK_REF`) in `system.mods.skill.@pick`, `system.rollMods.skill.@pick`, `system.attributes.@pick.base`, `system.rollMods.attribute.@pick` (`PICK_KEYS`, rules/effect-picks.mjs): replaced by the skill or attribute the player picks when the effect goes on a character.
- Change types: multiply, add, at most (downgrade), at least (upgrade), override (V14 `type`, or the older numeric `mode` 1 to 5; `CHANGE_MODE_TYPES`, `ITEM_MOD_DEFAULT_PRIORITY`, config/actions.mjs).
- A skill reference (change keys `system.mods.skill.<ref>` and `system.rollMods.skill.<ref>`, action `test` "skill:<ref>", effect flag `onHitTest`, spell `magicType`, invocation `religion`) is a key or a name; both are compared as slugs (rules/names.mjs `refersTo`).
- Status effect ids (helpers/statuses.mjs): prone, grappled, pinnedDown, entangled, stun. Pinned down sets `system.mods.move` to 0; Prone, Grappled and Entangled carry no changes (the system reads their ids).
- Handlebars helper names (helpers/handlebars.mjs): `eq`, `concat`, `round1`, `num`, `percent`.
- Rules keys of the medical aids (`flags.scarmark.key`): bandage, suture-set, splint, strong-spirit, arrow-tongs, healer-kit, surgeon-kit, volrslieb-leech. Armor piece keys of the library: `sm-cuir-full-legs`, `sm-leather-mantle`, `sm-surcoat`, `sm-<unicorn|wyvern|dragon|elven|dwarf>-<piece>`.

## Migrations still wired

These keep old data loading; they run in memory (`migrateData`) or once at ready.
- armor: `system.locations` and `system.locationConditions` -> `system.coverage` (data/item-armor.mjs; a both-sides entry of a type with sides is split into a left and a right one by `splitBothSides`, rules/locations.mjs).
- character, npc, creature, animal: `migrateLegacyAttributes` (data/migrations.mjs; EYE/HRG/SML -> PER average, VOI/COM -> PRE average, AUR -> SPI; only fills missing keys; creatures without PRE).
- skill, psionic: `migrateSkillAttributeKeys` (attribute1-3 through `legacyAttributeMap`, "mor" -> "wil").
- armorLocation: thresholds t1, t5, t9, t13, t17 -> t1, t4, t7, t10, t13, t17 (rules/strike.mjs `updatedThresholds`); letter codes in injury.t1-t17 (e.g. "K4") -> numbers, empty -> 0 (data/item-armor-location.mjs). Location type keys: `legacyLocationMap`, `locationKey()`.
- gear: `usedUp` -> `uses` (data/item-gear.mjs).
- injury: a disease without `symptoms` has its `notes` moved there, and the notes left empty (2026-12-12, data/item-injury.mjs).
- region behaviors: the third event is added to old behaviors (foundry/region-behaviors.mjs). An old action of a removed kind counts as an unfinished add-effect action.
- world, at ready: `migrateSkillsOnce` (foundry/skill-migration.mjs; also when an actor is created; `game.scarmark.migrateSkills` runs it again), `migrateWoundsWhenActiveGM` (foundry/wound-migration.mjs) and the macro `scripts/imports/migrate-wounds-1-5-0.js` (wound names, saved thresholds, diseases and drunkenness as traits, medical aids; switches healing by time on).

## Behavior others rely on

### Armor wear

`system.quality` is what an unworn location has (the original in `system.originalQuality`; -1 is Natural armor, 0 is worn out everywhere) and `system.coverage[].wear` what a location has lost.

A hit wears the highest-layer covering piece at the struck location by 1 (helpers/combat/strike.mjs, rules/armor-wear.mjs `wornAt`); a piece protects a location while `durabilityAt` is not 0.

A repair puts `quality` back to the original and every wear to 0; a durability modifier changes `system.effective.quality`, which counts at every location, and an immediate durability effect rewrites `system.quality`.

A block without a weapon (melee only) can name one of the defender's body locations (an armorLocation item): a blow the block turned aside lands there as an ordinary strike.

### Traps

A trap is an actor of its own type with its own token (config/traps.mjs). In an inventory it is a gear item with Trap ticked (`system.isTrap`, settings in `system.trap`, edited on the item's Trap tab).

Dragged onto the map (helpers/trap-drop.mjs) the GM makes a trap actor in the Actors folder "Traps" (flag `placedTrap`, deleted with its last token) with a token (not hidden for Foundry since 2026-12-16: only the GM, the placer and whoever noticed it see it, `userSeesTrap`; tokens placed before are still hidden for everyone but the GM until the GM unhides them) and one unit of the item goes (`setTrap`).

The GM's client keeps a Region around each trap token (flag `trapToken`): one `trap` region behavior, storing only the id of its row; the region is made again when the token moves, the trap's shape or size change, or it no longer names the trap's behavior.

A behavior goes off on the client of the one who moved the token (helpers/trap-trigger.mjs): `when` and `who` as a step behavior; not for an unarmed trap or an actor in `knownBy`.

`goOff` rolls the spot roll, and each roll ends in one of four results (`trapSlot`): the route of that result (`results.<slot>.then`: end, caught, avoid, disarm, disarmed; forward only) says what follows, `learn` whether the character learns the trap, and the actions whose `when` is the slot are run on the one card (`momentActions`).

Then `after` applies when the trap caught somebody.

A player's double click on a visible trap token is a disarm attempt: the user who placed it (flag `placedBy`) and disarm tier 0 disarm with no roll, else the disarm roll (Dexterity or `disarmTest`, against `disarmTier` plus `disarmModifier`) has its four results; with no roll the trap comes back as its gear item (`pickedUpItemData`), a critical success gives its parts and a blueprint (`blueprintData`), a success its parts (`trapPartsData`), a rigged item (`kind` rigged) only the item without the trap, a miss or critical miss sets it off at once with the actions of `disarmMf` or `disarmCf` (the GM's Pick up button on the trap's sheet gives the item as before).

A rigged container actor (`system.isTrap`, `system.trap`; the GM-only Trap tab) and a rigged gear item set off their behaviors with `when` "inspected" when a player opens the sheet, once per character (flag `inspectedTraps` on the character, helpers/trap-trigger.mjs `inspectTrap`).

### Actions and outcomes

- An action can wait for the outcome of a test action of the same list ("when: after a test", then "test:" and "is:"). It is done right after that test is rolled, in the same run and card; a test among those actions hands on its own outcome, at most `PIPELINE_MAX_DEPTH` (20) deep (rules/pipeline.mjs, helpers/actions/pipeline.mjs). An action has one "when", so a chain is a tree and a ring never starts; the panel lists a chain as a tree and says when an action never runs.
- A run always runs its full course: an action that throws is logged, the user is told, and the next goes on (`runOne`, helpers/actions/shared.mjs). A run posts one card: the verb once, then results and test blocks in order, the actions of a chain indented (view/action-card.mjs `runCardPieces`); a card with a chain shows it in a tooltip.
- A copy of an entry keeps its chains (`actionsFromEntry`, rules/actions.mjs; rules/library-sync.mjs gives `outcomeOf` the id of the copy of the test); a single action dragged or saved on its own loses the test it waited for.
- An entry of the action compendium lives only in a compendium or the Items directory (foundry/action-hooks.mjs refuses to put one on a character); the Add link of the Actions panel copies its actions into the document (helpers/action-library.mjs); each copy remembers its entry (`source`, `sourceId`), so it can be made identical again. The pack `actions` is shipped with the library entries when the world loads.

### Alterations, saving, item sheets

- The alter action offers the Active Effects of `armor-effects` and `weapon-effects` (world compendiums of the same name add to them). An alteration is an effect of type weapon or armor: it changes the stats of its kind (`ITEM_MOD_STATS`) as a modifier or, when immediate, once. Repair is an entry flagged `alteration` = "repair": an armor piece goes back to `originalQuality`, a weapon is no longer broken (rules/armor-care.mjs).
- The Save button (floppy disk, between the switch and the bin) of every action row and effect row opens helpers/save-to-compendium.mjs: it lists the unlocked world compendiums of the right kind, defaults to `actions` for an action and to `defaultEffectPack` for an effect (`weapon-effects` on a weapon, `armor-effects` on an armor piece, `character-effects` elsewhere), and offers to make the usual compendium when the world has none. A saved effect leaves out its origin and its `librarySource` and `ownedByAction` flags.
- The Details tab of every storable item type (gear, armor, weapon, missile, container) is `item-basics`, the fields of the type, then the notes. Its first row and the aspect numbers are always one row of four columns, never wrapped.
