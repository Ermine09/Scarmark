# Instructions for AI coding assistants

Read this file before changing anything. Other docs: [README](README.md) (reading order), [CONTRACT](CONTRACT.md) (what is stored and must never be renamed), [RELEASE](RELEASE.md), [RULES_INDEX](RULES_INDEX.md) (mechanic -> files -> test), [tests/README](../tests/README.md).

## Working rules

1. **Look first.** Find the mechanic in [RULES_INDEX](RULES_INDEX.md), then `grep -rn name module tests`. Read what already does something close before writing anything. Say in one sentence what you will change and what you will reuse. For anything the user sees (a list, an icon, a field, a window, a button) read [VISUAL-STANDARDS](VISUAL-STANDARDS.md) too and follow it.
2. **Reuse, do not copy. Hard rule: before you write a function, a template partial, a CSS rule or a helper, search for one that already does the job (the table below, `grep -rn` the verb and the noun in `module/`, `templates/`, `css/`) and use or extend it.**
   - Write a new one only when nothing fits, say in the report what you searched and why nothing fit, and put the new piece next to the ones that do and in the table below.
   - The same thing done twice (two painters of one icon, two lists, two dialogs for one choice) is a defect to fix, not a pattern to follow.
   - One formula or rule value lives in one place (the table below, `module/config/` for values, `module/rules/` for calculations).
3. **Smallest change that solves the real problem.** Fix the cause, not the symptom. No refactors, renames or "improvements" the task does not need. No dead or commented-out code, no speculative options, no new dependency (runtime or dev).
4. **Never break what is stored.** Saved worlds depend on [CONTRACT](CONTRACT.md): never rename or remove a stored field, flag, id, query or pack; add one only when the task says so. The same inputs must give the same numbers, chat output and sheet display.
5. **Ask when a rule reads two ways.** Put both readings and your recommendation in front of the owner and wait. Never guess a game rule and never build the bigger reading first.
6. **Prove it.** Every behavior change gets a test (include odd inputs: empty, missing, old data). Run the checks under "Tests and commands". A failing check is information: never regenerate a snapshot or edit a golden fixture to make it pass.
7. **Keep the docs alive in the same change.** A change is not done until the docs match the code.
   - Before finishing, `grep -rn oldName docs README.md AGENTS.md module/config/README.md css/README.md` for every name, number or behavior you changed and fix each hit.
   - Update what applies: [CONTRACT](CONTRACT.md) (new stored field, flag, query, setting, pack), [RULES_INDEX](RULES_INDEX.md) (new or moved mechanic), the repository map below, [SMOKE_TEST](SMOKE_TEST.md) (what to try in Foundry), [OPEN-FINDINGS](OPEN-FINDINGS.md) (add what stays open, remove what you fixed), CHANGELOG.md (a line under `## Unreleased`), the comments of the code you touched.
   - Fix any stale statement you see, even when it is not yours; delete what is obsolete.
8. **Review your own diff** as a reviewer: anything written twice, anything unused, a comment or doc now wrong, a lang key for every new text, every user string escaped.
9. **Careful with what cannot be undone.** Do not delete, overwrite, commit, push or publish without being asked; look at what you are about to replace first. Back up before wide changes.
10. **Report format.** What changed, where (files), which docs you updated (or why none), which checks you ran and what they said, and what you could not verify. Anything that needs Foundry itself (sheets, dialogs, hooks, chat buttons) is said so; its manual check is in [SMOKE_TEST](SMOKE_TEST.md). Do not say it works when you only know it compiles.

Language: the owner and players may write to you in Czech; answer in the language you are written to. Everything that stays in the repository is English (code, identifiers, comments, docs, commit messages). Text a player reads goes in `lang/en.json` (Czech in `lang/cs.json`, see [RELEASE](RELEASE.md#translations)).

Text style everywhere: hyphen `-` only (no en or em dash), straight quotes, sentence case in headings and labels, no hard wrapping (one paragraph or list item per line).

## Need X, use Y

| You need | Use | Where |
|---|---|---|
| A chat card (frame, line, test block, buttons, prompt, rule, titled block); post it | `cardHtml`, `cardLine`, `testBlock`, `testCard`, `cardButtons`, `cardPrompt`, `cardBlock`, `cardList`, `cardSep`; `speak`, `sayText`, `say`; actor names `actorName`, `cardText` | helpers/chat.mjs |
| A text about a character with a male and a female form | `byGender(actor, key, femaleKey)` (female key = male key + `F`, both in the lang files), `isFemale`, `vitalStateKey` | helpers/i18n.mjs, rules/effect-forms.mjs, rules/wounds.mjs |
| Escape text for HTML (every document or user string; never add another escape helper; do not escape text stored in a document) | `esc`, `escAttr` | helpers/escape.mjs |
| Strip HTML from a stored text | `stripHtml(html, { blocks })` | rules/html.mjs |
| The text of a full lang key; the keys under one prefix | `localize`, `localizer(prefix)` | helpers/i18n.mjs |
| Keyboard and screen reader access of the icon links of a window (call at the end of `_onRender`) | `makeAccessible(root)` | sheets/a11y.mjs |
| A toast | `warn`, `fail(what, key, error)` | helpers/notify.mjs |
| The icon of a two-state action (climb / get down, chain / unchain): one icon, crossed out while the state is on; a token control; in a template | `stateIconClasses`; `paintToolIcon`, `addTokenTool`; `{{stateIcon icon state}}` ([VISUAL-STANDARDS](VISUAL-STANDARDS.md)) | rules/state-icon.mjs, helpers/token-tools.mjs, helpers/handlebars.mjs |
| Read a dialog field; a sheet field that is not part of the form (its change must not save the sheet) | `fieldValue`, `fieldNumber`, `fieldChecked`, `fieldValues`; `offTheForm(field, onChange)` | helpers/form-fields.mjs |
| Who an item is used on: the character or a creature next to its token (the "selectedToken" target of an action, a potion poured into someone); the picker with the item on top | `pickCreatureNear(actor, item, question)`; `pickForItem`, `pickerHtml` | helpers/creature-pick.mjs, helpers/potion-dialog.mjs |
| Pick one of a list; pick by buttons; pick an item of a character | `pickOne`, `pickButton`, `pickItemToAlter` | helpers/alterations.mjs |
| Ask yes or no (never a DialogV2.confirm of your own) | `askYesNo({ title, text, html, yes, no })` (text escaped, true only on yes) | helpers/confirm.mjs |
| Read a compendium (a world compendium of the same name adds to the system one); list entries `{ uuid, name, img }`; sort by name; the packs of a document type | `mergedEntries`, `listEntries`, `ownPacks`, `packEntryUuid`, `isCompendiumUuid`, `compareNames`, `libraryGroups` | helpers/packs.mjs |
| Write into a locked compendium; whether a sheet may fill in a document | `writeUnlocked`; `inUnlockedPack` | helpers/packs.mjs |
| Do what only a GM may, or change what belongs to somebody else (one function does the work on both paths; the GM side checks with `documentFor`) | `doOrAskGM` (the owner does it), `gmDoes` (whether it was done), `gmAnswers` (its answer), `isActiveGM` (the one client that acts on a hook every client sees); the GM queries are registered in `registerScarmarkQueries` | helpers/gm-relay.mjs, foundry/queries.mjs |
| The GM user ids (and one more user) for a whisper; the tokens of an actor; delete an actor with its tokens | `gmIds`, `whisperGMsAnd`; `tokensOf`; `deleteWithTokens`, `deleteTokensOf` (a synthetic actor: only its token) | helpers/gm-relay.mjs |
| Find or make a folder | `ensureFolder(type, name, { topLevel })`, `findFolder` (find only) | helpers/folders.mjs |
| A whole count; a price in pfennigs; the total of a purse | `wholeCount`, `priceInPfennigs`, `purseTotal` | rules/money.mjs |
| Fold accents and case; a slug; compare two names (case, spacing, dash kind) | `foldAccents`, `slug`; `nameKey` (never a hand-written trim/lowercase compare; `normalizeName` in helpers/packs.mjs is the same) | rules/names.mjs |
| Whether an item is what the rules look for, whatever its name (never look an item up by its name) | `keyOf`, `refersTo`, `isArmorPiercing`, `isPolearm`, `hasHook`; a stored reference in a roll-down: `offeredRef` | rules/names.mjs, view/skill-refs.mjs |
| Find a skill of an actor by name; the skills of an actor, the picker list | `findSkillByName`, `skillsOf`, `listSkills`, `skillName` | helpers/skills.mjs |
| The current world time, the calendar math | `currentWorldTime`, `worldNow`, `monthInfo`, `setWorldDate`, `advanceTime` | helpers/world-time.mjs |
| Shops: coins as piles by value, the tooltip model of a good, barter and bargain cards, the hours, the one start and refusal of the GM side | `coinPiles`, `spreadCoins`, `isOpenAt`, `dealDelta` (pure); `coinsOf`, `shopOpen`, `shopTrade`, `openSides`, `Refused`, `reasonOf`; `shopBarterPropose`, `wireBarterCard`; `shopBargainPropose`, `shopBargainAnswer`, `wireBargainCard`; `appliedDeals`; `wireShopCard`, `shopButtons`; `itemTooltipModel` | rules/money.mjs, rules/shop.mjs, helpers/shop-gm.mjs, shop-barter.mjs, shop-bargain.mjs, shop-deals.mjs, shop-cards.mjs, item-tooltip.mjs ([SHOPS](SHOPS.md)) |
| Undo a move of the world time (the GM's button in the time panel); keep a sweep by time off while it runs; every holder of timed effects | `recordTimeMove`, `undoTimeMove`, `undoDepth`, `isUndoingTime`; pure `isTimeDriven`, `planUndo`, `withMove`; `effectHolders` | helpers/time-undo.mjs, rules/time-undo.mjs, helpers/characters.mjs ([TIME-UNDO](TIME-UNDO.md)) |
| Take over the double click on tokens | `claimTokenDoubleClick` | helpers/token-double-click.mjs |
| Let a player move items they do not own through the GM (looting a corpse, a pile, a movable chest): one request at a time per body, every move a `containerTransfer` | `inTurn`, `askerOf`, `ownedCharacter`, `asPlayer` (the wrapper every request uses), `refusal`, `transferFailed` (all gm-relay.mjs); `isPile`; requests `requestLootStart/Take/End`, `requestDrop`, `requestPileStart`, `requestChestTake`, `requestContainerTake` (a pile by tokenUuid, any container actor by actorUuid), `takerCharacter` | helpers/gm-relay.mjs, loot-gm.mjs, piles.mjs, chests.mjs, characters.mjs |
| Delete a pile once it is empty or its last token leaves | `isDropActor`, `deleteIfEmpty`, `registerDropHooks`; rule `isEmptyDropActor` | foundry/drop-hooks.mjs, rules/piles.mjs |
| Give an item to a character somebody else owns | `blockedFor` and the `giveOffer`/`giveItem` handlers | helpers/giving.mjs, rules/giving.mjs |
| Roll a test into a run that is not the actions of an item; keep going in the same card | `rollTestInto`, `newRun`, `addCard`, `postRun`; `runActions(item, trigger, { run })` | helpers/actions/rolls.mjs, shared.mjs, cards.mjs, view/action-card.mjs |
| Do one action of any kind, or all of a kind in a run | `oneActionOf`, `kindRunner`, `ACTION_KIND_FUNCTIONS` (the order of a run) | helpers/actions/kinds.mjs |
| Actions that wait for a test outcome (Outcomes) | `waitingFor`, `chainOf`, `chainOrder`, `testsToWaitFor`; `followUpOf`, `runOne`, `traceAction`, `failedAction` | rules/pipeline.mjs, helpers/actions/pipeline.mjs, shared.mjs |
| Which actions a trigger sets off, and on whom | `actionsFor`, `actionTargets` | rules/actions.mjs, helpers/actions/shared.mjs |
| Add to the chat card of an action run (macro API `actionCard`) | `createActionCard`, `withAppended` | helpers/actions/action-card.mjs, view/action-card.mjs |
| Read a value by its dotted path | `getPath` | rules/path.mjs |
| Effect flags of this system; the change list (data or document) | `effectFlags`, `withEffectFlag`; `changesOf` | rules/effect-flags.mjs |
| Apply a change list to a number; a derived stat with the changes of its key; the load room | `applyItemMods`, `changeOf`, `statChangesOf`; `derivedStatOf`, `loadRoom` | rules/item-mods.mjs, rules/derived.mjs |
| The change action: the effect it makes, the stats a row offers, the change-row buttons | `changeEffectData`, `isChangeAction`; `changeStatGroups`; `offeredChanges`; `onAddActionChange`, `onDeleteActionChange` | rules/change-action.mjs, view/effects-view.mjs, sheets/actions/action-panel.mjs, sheets/actions/change-rows.mjs |
| The library effect of a name; whether a name is taken | `libraryEffectsNamed`, `libraryEffectOf` (helpers/effect-names.mjs); pure `entriesNamed` | helpers/effect-names.mjs, rules/effect-names.mjs |
| Save, load, sync library actions and effects | `saveActionToCompendium`, `saveEffectToCompendium`, `defaultEffectPack`; `loadEffectFromCompendium`, `loadActionFromCompendium`, `readActionEntry`; `planActionRefresh`, `effectRefresh`, `planItemRefresh`, `updateFromLibrary`, `syncChildrenOf`, `ownCopiesOf`, `reportFor`, `countReport` | helpers/save-to-compendium.mjs, load-from-compendium.mjs, action-library.mjs, library-sync.mjs, rules/library-sync.mjs |
| The tooltip of an effect or action row (HTML for a dialog; the hover; add a source to `SOURCES`) | `effectTooltipHtml`, `registerItemTooltip`; `effectTooltip`, `actionTooltip`, `changeRows`; placement `tipPosition` | helpers/item-tooltip.mjs, view/item-tooltip.mjs, helpers/tooltip-position.mjs |
| An Add menu on a sheet (search field, blank entry first, entries by compendium); a roll-down that picks from the same menu | `openAddMenu`, `openSearchMenu`, `wireSearchPickers`; `libraryGroups`; `filterGroups` | sheets/effect-menu.mjs, helpers/packs.mjs, view/add-menu.mjs |
| An Add button of an item list on an actor sheet, offering the compendium items that fit | `addItem(nameKey, data, library)`; `listItemLibrary`, `copyLibraryItem`, `itemCopyData`, `itemEntryMatches` | sheets/actions/item-rows.mjs, helpers/item-library.mjs, view/add-menu.mjs |
| Ask the player about an effect "of your choice" before it goes on a character | `placeEffect` (called by `applyEffect`); pure `picksOf`, `withPicks`, `itemKindOf` | helpers/effect-picks.mjs, rules/effect-picks.mjs |
| The shown name of a status effect; a defender's Dodge; what Grappled, Entangled and Prone do | `statusName`; `dodgeAgainst`; `bodyState`, `attributeStateMod` | helpers/statuses.mjs, helpers/combat/lookup.mjs, rules/body-states.mjs |
| Put an Injury on an actor (Add Wound button, apply-injury action); name a wound by its place; keep a Wound Level in range | `createInjury`, `woundDataOf`, `nameWoundByPlace`, `placeRename`, `clampWoundLevel` (rules/wounds.mjs); what follows `conditionAftermath` | helpers/combat/wounds.mjs |
| A bonus or penalty to the target of a d100 roll that an effect gives | `actorRollBonus`, `attributeRoll`, `skillRoll` | rules/roll-mods.mjs |
| The tables a roll-table action can roll; effects and actions attached to table results | `listRollTables`; `attachedRunActions`, `attachedDocument`, `attachEntry`, `tableAction`, `addAttachmentsControl` | helpers/roll-tables.mjs, rules/table-attachments.mjs, helpers/table-attachments.mjs, helpers/actions/tables.mjs, foundry/table-hooks.mjs |
| Spend one use of an item; lower a quantity; split one unit off a stack | `spendUse` (rule `afterUse`); `setItemQuantity`, `splitOneUnit` (rules `isUsedUpStack`, `splitOneQuantity`) | helpers/item-uses.mjs, rules/uses.mjs, helpers/inventory.mjs, rules/inventory.mjs |
| Containers in the order of the Containers section; the nesting rule; may a container be stored at all (the store icon) | `containerTree`; `canStoreInto`, `canBeStored`, `movedOf`, `CONTAINER_NEST_LEVELS`, hook `refuseDeepNesting` | rules/inventory.mjs, helpers/inventory.mjs, config/items.mjs |
| Fold a category of the Gear tab, move it to another place, beside another or under another (bands of one or two stacks; per player and character, kept in the user flag `gearLayout`) | `readLayout`, `writeLayout`, `normalizeBands`, `bandsFromOrder`, `arrangeBands`, `toggleFolded`, `dropKind`, `dropOnSection`, `dropOnBand`; `wireSectionLayout` | view/section-layout.mjs, sheets/section-layout.mjs |
| Sort a table of a sheet by a column (click on the header; per table, on the screen only, kept by the sheet, never saved to the items) | `isSortableColumn`, `sortKey`, `sortedOrder`; `wireTableSort` | view/table-sort.mjs, sheets/table-sort.mjs |
| Add and delete the hit locations of the Armor tab (the "+" and "-" in the frame; the dark parts of the figure) | `wireLocationControls`, `removeLocation`, `locationOfSlot`; `wireArmorDoll` | sheets/armor-locations.mjs, sheets/armor-doll.mjs |
| Fold a container of the Containers tab (click on its name; on the screen only, kept by the sheet) | `wireContainerFold` | sheets/container-fold.mjs |
| A saved region and putting one on the map | `regionConfigOf`, `regionDataAt`, `placeRegion`, `saveRegionToCompendium`, `addRegionAction`, `editRegionEntry`; `dropItem`, `onTokenCreated`; a behavior that went off `markRegionSpent`, pause for everyone `pauseForAll` (helpers/combat/gm-update.mjs); sheet `ScarmarkRegionItemSheet` | helpers/combat/gm-update.mjs, rules/regions.mjs, helpers/regions.mjs, helpers/actions/regions.mjs, helpers/save-to-compendium.mjs, foundry/drop-hooks.mjs, foundry/region-config-hooks.mjs, helpers/piles.mjs, sheets/item-region-sheet.mjs |
| A trap on the map (trap actor): put down, region, going off, spending, taking away, picking up, disarm; its settings form | `requestSetTrap`, `requestTakeTrap`, `spendTrap` (a spent trap: token gone, parts left as a pile, `leaveParts` in helpers/piles.mjs), `unarmTrap` (a trap that stays unarmed), `spendRiggedTrap` (a rigged container or item that is spent loses its trap, or with `unarm` stays unarmed), `isTrapActor`, `registerTrapHooks`, `handleTrapEvent`, `inspectTrap` (the "is inspected" trigger), `registerTrapDisarm`; pure `goesOff`, `behaviorRows`, `inspectedRows`, `spendsAfterCatch`, `momentActions`, `resultOf`, `unarmsAfterCatch`, `triggerOf`, `trapMultiplier`, `disarmNeedsRoll`, `disarmAward`, `trapPartsData`, `migrateTrapSettings`, `trapRegionShape`, `trapBehaviorsData`, `placedTrapSystem`, `pickedUpItemData`, `sourceOf`, `isTrapRowPath`, `trapBase`, `isTrapData`, `markerCorner`; form `trapFormContext`, `TrapTabMixin` (the Trap tab of a gear item and a container actor), `onTrapRender`, `buildTrapForm` | helpers/trap-actors.mjs, trap-trigger.mjs, rules/trap-actors.mjs, sheets/trap-form.mjs, view/trap-view.mjs |
| A character carried by another (riders): who rides whom, mount or dismount (GM relay), the weight a passenger adds | `ridersOf`, `allRidersOf`, `carrierOf`, `ancestorsOf` (riders chain), `mayCarry`, `setCarry` (GM `applyCarry`), `passengersOf`, `carriedKgOf`, `movedBy`; rule `bodyWeightKg`, `carriedWeightKg` | helpers/carrying.mjs, rules/carrying.mjs, config/carrying.mjs |
| Copy and paste of riding or chained tokens: the others come along, links point at the copies | `registerPasteStacks` | helpers/paste-stacks.mjs |
| Tokens chained as a group (chain, leader, solidify, release); who is in a group | `lockTokens`, `dissolveGroup`, `setLeader`, `clearLeader`, `mergeGroup`, `unmergeGroup`, `releaseToken`, `groupOf`, `leaderOf`, `isLeader`, `isMerged`; rule `followMoves` | helpers/group.mjs, rules/group.mjs, config/group.mjs |
| Crafting: tags, formulas, workbench, craft test, the request to the GM | `parseTags`, `expandTags`, `isMeasuredItem`, `isMeasuredRow`, `lumpOf`, `afterTaking`, `mergedLump`, `splitLump`, `tagSpec`, `hasSpec`, `derivedTags`, `generalTags`, `ingredientOffers`, `mergedChips`, `craftableBatch`, `benchLines`, `spreadOver`, `matchIngredients`, `matchTools`, `toolText`, `breakSources`, `mayTry`, `craftOutcome` (rules); `knownFormulas`, `craft`, `requestToGM`, `wireRequestCard`, `librarySnapshot`, `breakableViews`, `elementsText` | rules/tags.mjs, rules/measured.mjs, rules/crafting.mjs, helpers/crafting.mjs, sheets/workbench.mjs, sheets/formula-form.mjs, foundry/workbench.mjs ([TAGS](TAGS.md)) |
| One character with several sheets (forms) | `changeForm` (GM `applyFormChange`), `addForm`, `removeForm`, `formsContextOf`, `originalOf`, `formsOf`, `activeIdOf`, `sheetsOf`; sheet actions `FORMS_ACTIONS`; rules `validCarry`, `areaOfItem`, `pathsOf`, `itemsToMove`, `itemsToClaim`, `effectsToMove`, `effectsToClaim`, `changeSteps` | helpers/forms.mjs, sheets/actions/forms.mjs, rules/forms.mjs, config/forms.mjs |
| What a potion does when used (the targets, the lines, the repeat question, the follower) | `usePotion`, `runFollower`, `lineEffectData`, `woundFits`; repeat dose `isRepeatDose`, `appliedKeys`, `potionKey` | helpers/potion.mjs, rules/potions.mjs |
| The armor an onlooker sees over a clicked token | `outermostArmor`, `registerTokenLook` | rules/armor-layers.mjs, helpers/token-look.mjs |
| The wooden mannequin on a sheet | `Mannequin`, `nextFrame` (sheets/mannequin.mjs); hit map `mannequinMap`; `slotOf`, `slotLocation`, `coverageFigure`; `toggleCoverage`, `missingLocations`; `armorLocationItem`; constants `MANNEQUIN_*` (config/ui.mjs); artwork `artwork/mannequin/<slot>.png` | sheets/mannequin.mjs, sheets/armor-doll.mjs, view/mannequin.mjs, view/armor-view.mjs, rules/locations.mjs, helpers/actor-setup.mjs |
| Challenges to a game: the dice button, the games folder, invitations, sessions, questions, results, the money of a bet | `challengeToGame`, `listChallengeGames`, `getSession`, `finishSession`, `ask`, `hasItem`, `challengesApi`, `registerChallengeQueries`; `stake`, `payPot`, `settle`, `settleFor`, `moneyWords`, `betCard`; stake arithmetic `startCounts`, `coinsOfTile`, `valueOfTile`; `installGameMacros`; pure rules in rules/challenges.mjs | helpers/challenges.mjs, challenge-dialogs.mjs, challenge-purse.mjs, stake-math.mjs, foundry/challenges.mjs, game-macros.mjs, rules/challenges.mjs, config/challenges.mjs ([CHALLENGES](CHALLENGES.md)) |
| A part of an item sheet's Details tab | partials `item-basics`, `aspect-grid`, `skill-row`, `weapon-durability`, `notes-field`, `description-field`, `artifact-fields`; sheet and context: `visibleFor` hides GM-only and unused tabs and parts; the context flag for GM-only controls is `isGM` | templates/item/partials/, sheets/item-layout.mjs, sheets/sheet-layout.mjs |
| Repeated markup in a template | partials in templates/actor/partials/ (listed in `PART_PARTIALS`, sheets/sheet-layout.mjs), templates/item/partials/ (`itemPartials`, `itemSheetParts`), templates/common/ (`effect-header-links`, `behavior-selects`, `shop-stepper`, `shop-barter-list`); `tabsConfig`, `partsConfig` | sheets/sheet-layout.mjs, sheets/item-layout.mjs |
| A rule value (number, list, key prefix) | the constant in module/config/ | module/config/README.md |

## Repository map

One bullet per folder: purpose and entry file. The per-file listing is `ls`; where each mechanic lives is [RULES_INDEX](RULES_INDEX.md).

- `system.json` - manifest: version, packs, languages, `compatibility`, the `styles` list (its order is the CSS cascade).
- `module/scarmark.mjs` - entry: init and ready hooks, calls the register functions of foundry/ and helpers/ in order. `module/config.mjs` assembles `CONFIG.SCARMARK`; `module/constants.mjs` holds the persisted ids ([CONTRACT](CONTRACT.md)).
- `module/config/` - pure rule values (see [README](../module/config/README.md)); entry `index.mjs`.
- `module/rules/` - pure calculations; entry `index.mjs`.
- `module/view/` - pure view models and formatting for sheets and chat cards.
- `module/data/` - Foundry data models (schemas, preparation, `migrateData`); shared field builders in `shared-fields.mjs`.
- `module/helpers/` - workflows: rolls (`dice/`), combat (`combat/`, GM queries in `combat/gm-update.mjs`), actions (`actions/`, entry `item-actions.mjs`, run order in `actions/kinds.mjs`), chat, inventory, shops, looting and piles, crafting, challenges, carrying, groups, forms, traps. `gm-relay.mjs` is the owner-or-GM relay.
- `module/sheets/` - ApplicationV2 sheets and windows; bases `actor-sheet-base.mjs` and `item-sheet-base.mjs`; `actions/` holds the data-action handlers and the reusable Actions panel (`action-panel.mjs`).
- `module/foundry/` - lifecycle: settings, document registration, hooks, GM query registration (`queries.mjs`), time and calendar, effect expiry, migrations at ready.
- `templates/` - Handlebars: `actor/` (parts, partials), `item/<type>/` and `item/partials/`, `common/`, `dialogs/`.
- `css/` - stylesheets, see [css/README](../css/README.md). `lang/` - `en.json` and `cs.json`. `icons/`, `artwork/` - pictures (`artwork/mannequin/`: 502 x 1482 px, one picture per part).
- `packs/` - LevelDB compendiums, see [RELEASE](RELEASE.md#packs).
- `scripts/games/` - the shipped game macros of the challenges (made into world macros by `installGameMacros`; not linted or run by the tests). `scripts/macros/` - world macros pasted or imported into a world; the header of each file says what it does, a `.json` next to one is its Foundry export. `scripts/imports/` - only the wound migration, which `foundry/wound-migration.mjs` fetches and runs once per world. `scripts/tools/` - the trap-editing debug macro and the player character export. `scripts/` is not linted; `tests/scripts.test.mjs` only checks that every macro compiles.
- `tests/` - see [tests/README](../tests/README.md). `eslint.config.mjs` enforces the pure folders.

## Folder rules

| Folder | May | May not |
|---|---|---|
| `module/config/` | hold game-rule VALUES | Foundry globals |
| `module/rules/` | pure functions: inputs in, result out | Foundry globals, `Math.random` (pass random numbers in), document reads or writes |
| `module/view/` | pure view models and formatting | Foundry globals |
| `module/data/` | schemas and preparation; call rules for calculations | |
| `module/helpers/` | workflows: rolls, dialogs, document updates, chat; call rules for calculations | |
| `module/sheets/`, `templates/` | display; get values from data models, rules or view | compute a game value |
| `module/foundry/` | init, hooks, settings | |
| `module/constants.mjs` | persisted identifiers only | |

Purity is enforced by lint for `module/rules/**`, `module/config/**`, `module/view/**`: no Foundry globals (`game`, `foundry`, `ui`, `canvas`, `CONFIG`, `Hooks`, `Roll`, `ChatMessage`, `Actor`, `Item`, `ActiveEffect`, `fromUuid`, `fromUuidSync`, `Handlebars`), no `Math.random`, no imports from `../data/`, `../helpers/`, `../sheets/`, `../foundry/`. Do not weaken or disable these rules. Lint also fails on undefined and unused names.

Before any mechanic change: read [RULES_INDEX](RULES_INDEX.md), find the authoritative function, check all consumers (sheets and templates too), preserve behavior unless the task asks to change it.

Rules that hold everywhere:
- Never duplicate a formula or rule value; never hardcode a rule number outside `module/config/` (the known exceptions are listed under "Known duplicates" in [RULES_INDEX](RULES_INDEX.md); when you move one, remove it there).
- Text a player reads goes in `lang/en.json`.
  - `tests/lang.test.mjs` fails on a key that is used and missing, or present and unused, and on text written in the code instead of a lang key.
  - The check parses the source (espree for JavaScript, handlebars for templates) and decides by where a string sits, not by its length; the surfaces and the few exact strings that stay English are listed in `tests/support/lang-checks.mjs`; `node tests/tools/lang-scan.mjs` prints the findings without running the tests.
  - Stored data (names and notes written onto injury items) stays as it is.
- A world macro of `scripts/macros/` is pasted into a world that may run an older system than its lang keys. Every macro that uses a key starts with `if (!game.i18n.has("<one of its keys>")) return ui.notifications.error(...)` naming the version it needs; that sentence is the only text in a macro that is not a lang key. `tests/macro-compat.test.mjs` runs every macro against an empty lang file.
- No import cycle (`npm run check:cycles`).

## Tests and commands

Install once: `npm ci`. Node 20 or newer.

| Command | What | Writes files |
|---|---|---|
| `npm test` | all `tests/**/*.test.mjs`: unit, schema, render snapshots, golden, lang | no |
| `npm run lint` | `eslint module tests` (scripts/ not linted), also enforces the pure folders | no |
| `npm run check:cycles` | import cycles in module/ | no |
| `npm run golden` | the golden fixtures alone ([tests/golden/README](../tests/golden/README.md)) | no |
| `npm run lang:sync` | report keys of `lang/cs.json` out of step with `en.json` (exit 1 when any) | no; `-- --write` adds missing keys to `lang/cs.json` with the English text |
| `npm run render:capture` | regenerates `tests/render/snapshots` | **yes - never unprompted** |
| `npm run schema:capture` | regenerates `tests/schema/schemas.json` | **yes - never unprompted** |

- Run one test file: `node --import ./tests/support/foundry-stub.mjs --test tests/helper-rules.test.mjs`.
- If `npm run lint` cannot run (the eslint binary lost its exec bit), use `node node_modules/eslint/bin/eslint.js module tests`.
- `tests/schema.test.mjs` fails when a data model builds a different schema than `tests/schema/schemas.json`; `tests/render.test.mjs` fails when a template or partial changes the HTML of an actor sheet part. Only a deliberate, approved schema or markup change may regenerate them, and a capture must be reviewed line by line. Never edit the `expected` or `input` values in `tests/golden/*.json`; if a golden comparison fails, stop and report the mismatch (only `tests/golden/adapters.mjs` may change, to point at moved code).
- Before finishing run `npm test`, `npm run lint`, `npm run check:cycles`, and look for code you wrote twice and exports nothing uses.
- What Node cannot cover (sheets, dialogs, hooks, chat buttons) is checked by hand in [SMOKE_TEST](SMOKE_TEST.md).
- Maintainer tools needing the gitignored `tests/golden/local/` (a full real-data export) are not part of `npm test`; see [tests/README](../tests/README.md).

## How a list folds

Every list of rows on an actor sheet is one shell, `templates/actor/partials/list.hbs`, on a CSS grid whose tracks are `--sm-cols` on the modifier class of the list (`gear-section--melee`, `--injury`, ...) in `css/actor/lists.css` (inventory sections: `css/actor/gear.css`). A header cell, a row cell and a track are one column; `tests/list-columns.test.mjs` counts them.

In a narrowing window `sheets/adaptive-view.mjs` puts stage classes on the sheet root: `sm-fit-fold-1` (hides `.col-notes` and `.col-places`), `sm-fit-fold-2`, `sm-fit-fold-3`, `sm-fit-gear` (two tracks: every cell but `col-name` and `col-actions` leaves the row, so the icons and the (i) stay on the line of the name).
- `fold-2` goes in the second step, `fold-3` in the third. A folded cell stays in the row (`visibility: hidden`, no padding), so the order of cells never changes.
- Its track must be `var(--sm-w2, <width>)` or `var(--sm-w3, <width>)`: `css/base/mobile.css` sets those to `0px` at that stage. A track without the variable leaves a hole.
- Notes and places have no fold class: they are the first step, hidden by their own class.
- The folding order of a list is the order of its stage classes: change the classes, not the JavaScript.
- A click on a header cell sorts the table by that column (`sheets/table-sort.mjs`): the cells of a row are read by position, so a header cell and a row cell must stay one column (`tests/list-columns.test.mjs`), and a new list needs no code to sort. Notes (`col-notes`) and the icons (`col-actions`) never sort.

To add a column: write the header cell and the row cell with the same class (`col-num` for a number or short text; `col-name`, `col-notes`, `col-places`, `col-actions` are fixed), add its track to the list's `--sm-cols` in `lists.css`, add `fold-2` / `fold-3` to both cells and the matching `var(--sm-w2, ...)` to the track if it should fold, then run `npm test`.

## Glossary

- WQ, DUR, AQ: the Durability of a weapon, missile or armor piece (stored field `quality`; armor also `originalQuality` and a `wear` per coverage entry, rules/armor-wear.mjs). Use "Durability" in new text.
- SL: stored skill level. ESL: Effective Skill Level = SL + Zodiac Sign bonus and mods + the attribute shift (effective - stored attribute) x 5 (`skillEslOf`, `attributeSkillShift` in rules/derived.mjs; psionic talents still take the flat `skillPenaltyOf`). SB: Skill Base, the rounded average of the three attribute bases of a skill (`skillBase`); the cap of the stored level is SB x 5 (`skillCapOf`). Nerve: stored WIL minus stress points (`nerveOf`). ASL and DSL: Attack and Defense Skill Level of a weapon (`weaponAsl`, `weaponDsl`, `missileAsl` in helpers/combat/lookup.mjs).
- WL: Wound Level, per injury and as a total (`system.wl`).
- cs, ms, mf, cf: the four d100 outcome levels (`outcomeLevel`, rules/d100.mjs): critical success, success, failure, critical failure; a roll that is a multiple of 5 is critical. `isSuccess`, `isFailure` group them.
- Opportunity: the opening a good result gives one side for an extra Long Action (helpers/combat/result-lines.mjs).
