# Rules index

Where each game mechanic lives: one line per mechanic with its files and its tests. Paths are relative to `module/`; tests are in `tests/` (`golden/` = tests/golden/ fixtures, see tests/golden/README.md; `render` = snapshots under tests/render/snapshots). Rule values live in `config/` (the authoritative numbers, see module/config/README.md); the pure calculation is in `rules/` (all re-exported by `rules/index.mjs`); `data/`, `helpers/`, `sheets/` and `foundry/` hold thin readers and workflows around it. No line numbers on purpose: search for the file or function. Keep this index in step with any move or new mechanic (docs/AGENTS.md).

Detailed docs: docs/SHOPS.md (shops), docs/TAGS.md (tags and crafting), docs/CHALLENGES.md (games), docs/MACRO_API.md (macros), docs/CONTRACT.md (persisted names), css/README.md (styles).

## d100 tests and targets

| Mechanic | Files | Tests |
|---|---|---|
| Target cap at 95 (`capTarget`, min only) | config/penalties.mjs, rules/d100.mjs | golden/cap-target.json |
| Outcome level cs/ms/mf/cf, critical = multiple of 5 | config/tests.mjs, rules/d100.mjs | golden/outcome-level.json, rules.test.mjs |
| The d100 roll and its chat card | helpers/dice/shared.mjs (rollD100Test, addFatigue), helpers/chat.mjs | chat-cards.test.mjs, test-title.test.mjs |
| Skill test | helpers/dice/tests.mjs, helpers/modifier-prompt.mjs, sheets/actions/profile.mjs | roll-mods.test.mjs |
| Attribute test (effective attribute x multiplier) | config/tests.mjs, helpers/dice/tests.mjs, sheets/actions/profile.mjs | roll-mods.test.mjs |
| Modifier field of the roll dialogs | helpers/modifier-prompt.mjs | modifier-prompt.test.mjs |
| Psionic target and fatigue | rules/d100.mjs (psionicTarget), helpers/dice/esoterics.mjs, sheets/actions/esoterics.mjs | helper-rules.test.mjs |

## Actor derived stats

All computed by `data/base-actor-schema.mjs` applyDerivedCombat (called from prepareDerivedData of the actor data models), which calls the pure functions of `rules/derived.mjs` and `rules/inventory.mjs`. Golden for all: golden/actor-derived.json, and the real-data samples golden/compendium-actors-sample.json and golden/compendium-items-sample.json.

| Mechanic | Files | Tests |
|---|---|---|
| Fatigue penalty (-1 to every attribute per 2 Fatigue) | config/penalties.mjs, rules/derived.mjs | golden/actor-derived.json, derived-rules.test.mjs |
| Endurance (average of stored STR, STA, WIL) | config/penalties.mjs, rules/derived.mjs | golden/actor-derived.json, rules.test.mjs |
| Wound Level total, heavy bleeding count | rules/derived.mjs, rules/healing.mjs | derived-rules.test.mjs, wounds-healing.test.mjs |
| Worst vital state, Condition value | config/wounds.mjs, rules/derived.mjs | derived-rules.test.mjs |
| Condition band, DEX/AGL penalty, percent, token bar | config/penalties.mjs, rules/derived.mjs, helpers/combat/wounds.mjs | derived-rules.test.mjs, rules-safety.test.mjs, condition-bar.test.mjs |
| Effective attribute (base - fatigue - load - wound penalty) | config/penalties.mjs, rules/derived.mjs | derived-rules.test.mjs |
| Load, burden, AGL loss, capacity in kg | config/penalties.mjs, foundry/settings.mjs (weightUnitsPerKg), rules/derived.mjs | rules.test.mjs, derived-rules.test.mjs |
| Move (effective AGL, token bar) | rules/derived.mjs (moveResourceOf), data/base-actor-schema.mjs | golden/actor-derived.json |
| Effects on derived stats (Endurance, Condition, Burden, Move, ESL) | config/vocab.mjs (EFFECT_KEYS), rules/derived.mjs (derivedStatOf), rules/item-mods.mjs | effect-targets.test.mjs, item-mods.test.mjs, derived-combat-pieces.test.mjs |
| Gear weight summary and carried check | rules/inventory.mjs, data/base-actor-schema.mjs, data/actor-container.mjs | rules-safety.test.mjs, golden/compendium-actors-sample.json |
| Item total weight and value (x quantity) | rules/inventory.mjs, data/item-gear.mjs, data/item-weapon.mjs, data/item-missile.mjs, data/item-armor.mjs, data/item-container.mjs | golden/compendium-items-sample.json |
| Sunsign from birth month | config/vocab.mjs (MONTHS, SUNSIGNS), data/actor-character.mjs, rules/derived.mjs (sunsignBonusOf) | golden/actor-derived.json |
| Skill Base | data/shared-fields.mjs, data/item-skill.mjs, data/item-psionic.mjs, rules/derived.mjs (skillBase) | golden/skill-base.json |
| Skill cap (Skill Base x 5), over-cap mark | config/skills.mjs, rules/derived.mjs, rules/skills.mjs | derived-rules.test.mjs, skill-list.test.mjs |
| Attribute shift of a skill | config/skills.mjs, rules/derived.mjs (attributeSkillShift) | derived-rules.test.mjs |
| Nerve (stored WIL - stress) and the Nerve test | config/penalties.mjs, rules/derived.mjs (nerveOf), helpers/dice/shared.mjs, helpers/dice/tests.mjs | derived-rules.test.mjs |
| Skill ESL (level + sunsign + category mod + skill mod - skill penalty; Override) | config/penalties.mjs, config/vocab.mjs, rules/derived.mjs, helpers/combat/lookup.mjs | golden/actor-derived.json, rules.test.mjs, rules-safety.test.mjs, derived-combat-pieces.test.mjs |
| Legacy attribute migration | config/attributes.mjs, data/migrations.mjs | golden/compendium-actors-sample.json |
| Data defaults and limits (durability, layers, class, circle, capacity) | config/items.mjs, config/penalties.mjs, data/*.mjs | schema.test.mjs (tests/schema/schemas.json) |
| Form limits of the number inputs | config/items.mjs (FORM_LIMITS), sheets/actor-sheet-base.mjs, sheets/item-sheet-base.mjs | render |

## Esoterics

| Mechanic | Files | Tests |
|---|---|---|
| Spell target (ESL - (level - 1) x 5) | config/esoterics.mjs, rules/esoterics.mjs, helpers/dice/esoterics.mjs | golden/esoteric-targets.json, rules.test.mjs |
| Invocation target (ESL - circle x 5) | config/esoterics.mjs, rules/esoterics.mjs, helpers/dice/esoterics.mjs | golden/esoteric-targets.json, rules-safety.test.mjs |
| Invocations a character may add (common and of its religion skills) | config/esoterics.mjs, rules/esoterics.mjs, rules/skills.mjs (isReligionSkill), sheets/actions/esoterics.mjs | rules.test.mjs |
| Spell fatigue and invocation FP cost by outcome | config/esoterics.mjs, rules/esoterics.mjs, helpers/dice/shared.mjs | rules-safety.test.mjs |
| Esoterics statistics (Spirit Capacity, faith points per religion) | view/esoterics-stats.mjs, sheets/actor-context.mjs | derived-combat-pieces.test.mjs |
| Esoteric description card | helpers/esoteric-card.mjs, sheets/actions/esoterics.mjs | - |
| Artifact and rune use cost, capacity | config/items.mjs, helpers/artifact-use.mjs | artifact-use.test.mjs |
| Magic missile shots (spirit capacity / spell class) | rules/combat.mjs, sheets/actor-context.mjs | combat-rules.test.mjs |
| Vitality is computed (Skill Base x 5, in the sheet header) | config/skills.mjs, rules/skills.mjs, view/actor-view.mjs | skill-list.test.mjs |
| Languages (any number, all answer to Language - Other) | config/skills.mjs, rules/skills.mjs, helpers/skills.mjs, view/actor-view.mjs | skill-list.test.mjs |
| Fixed skills (general, combat, the seven Arcane; never added or removed) | config/skills.mjs, rules/skills.mjs, view/actor-view.mjs, sheets/actions/profile.mjs | skill-list.test.mjs |
| Skill categories and esoteric kinds (arcane, religion) | config/skills.mjs, config/vocab.mjs, rules/skills.mjs | skill-categories.test.mjs |
| Skill migration (old skill sets and keys) | foundry/skill-migration.mjs, data/migrations.mjs | skill-migration.test.mjs |
| Finding a skill by name or key | helpers/skills.mjs (findSkillByName) | skill-list.test.mjs |

## Wounds, shock, healing

| Mechanic | Files | Tests |
|---|---|---|
| Shock target (2 x Condition percent, capped at 95) and the Shock roll | config/combat.mjs, config/penalties.mjs, config/tests.mjs, rules/wounds.mjs, helpers/dice/wounds.mjs, helpers/dice/shared.mjs | golden/esoteric-targets.json, rules.test.mjs, rules-safety.test.mjs |
| Shock request threshold (Condition at or below 25 %) | config/penalties.mjs, helpers/combat/wounds.mjs | combat-update.test.mjs |
| Shock grit (no more shock requests after a cs Shock roll) | constants.mjs (FLAGS.shockGrit), helpers/dice/wounds.mjs, helpers/combat/wounds.mjs | - |
| Mend roll (endurance x mend, Wound Level delta by outcome) | config/esoterics.mjs, rules/d100.mjs, rules/esoterics.mjs, helpers/dice/wounds.mjs, sheets/item-injury-sheet.mjs | helper-rules.test.mjs, rules-safety.test.mjs |
| Injury severity key | config/wounds.mjs, rules/wounds.mjs, data/item-injury.mjs | rules.test.mjs, rules-safety.test.mjs |
| Healing by time (days per wound, Wound Level follows) | config/wounds.mjs, rules/healing.mjs, helpers/healing.mjs, foundry/injury-hooks.mjs, foundry/wound-migration.mjs | wounds-healing.test.mjs |
| Treatment (shared Physician roll, aids, stabilising, bandaging, leech) | config/treatment.mjs, rules/treatment.mjs, helpers/treatment.mjs, sheets/actions/combat.mjs, sheets/actor-listeners.mjs | wounds-healing.test.mjs |
| Heavy bleeding outside combat (by world time) | config/combat.mjs, rules/healing.mjs, helpers/bleeding.mjs, helpers/statuses.mjs, foundry/injury-hooks.mjs | bleeding.test.mjs |
| Combat round fatigue and bleeding | config/combat.mjs, rules/initiative.mjs, helpers/combat/round.mjs, foundry/chat-hooks.mjs | combat-round.test.mjs, initiative.test.mjs |
| Combat tracker sword and bench, surprise round, attack mark, held moves | helpers/combat/tracker.mjs, helpers/combat/turn.mjs, foundry/turn-movement.mjs, rules/turn-movement.mjs | turn.test.mjs |
| Combat panel under the clock, with the player's "You are bleeding" line | sheets/combat-panel.mjs, sheets/floating-panel.mjs, view/combat-panel-view.mjs, templates/dialogs/combat-panel.hbs, css/foundry/combat-panel.css | combat-panel.test.mjs |
| Initiative: roll each round, turn order, order card | config/combat.mjs, rules/initiative.mjs, helpers/combat/combatant.mjs, helpers/combat/initiative.mjs, foundry/chat-hooks.mjs | initiative.test.mjs |
| Status effect penalties (pinned down, stun) | config/statuses.mjs, helpers/statuses.mjs | statuses.test.mjs |
| Body states Grappled, Entangled, Prone | config/statuses.mjs, rules/body-states.mjs, data/base-actor-schema.mjs, helpers/combat/forced-tests.mjs, helpers/combat/lookup.mjs | maneuvers.test.mjs |
| Timed effect duration and expiry | config/time.mjs, rules/time.mjs, foundry/effect-expiry.mjs, helpers/effect-library.mjs, helpers/consume.mjs | rules.test.mjs, effect-expiry.test.mjs, effect-library.test.mjs |
| Consumable toxicity (lowers Vitality while the effects last) | config/items.mjs, rules/toxicity.mjs, foundry/toxicity-effect.mjs, data/item-gear.mjs | toxicity.test.mjs |
| Effect library (Add menu of the Effects tab) | helpers/effect-library.mjs, helpers/effect-names.mjs, sheets/effect-menu.mjs | effect-library.test.mjs |

## Combat

| Mechanic | Files | Tests |
|---|---|---|
| Melee ASL and DSL, missile ASL | config/combat.mjs, helpers/combat/lookup.mjs, helpers/combat/attack.mjs, rules/combat.mjs, sheets/actor-context.mjs | derived-combat-pieces.test.mjs, golden/defense-target.json |
| Range band of a missile attack | config/combat.mjs, rules/combat.mjs, helpers/combat/attack.mjs | combat-rules.test.mjs |
| Called shot (aim zone and aim part) | config/combat.mjs, rules/combat.mjs, helpers/combat/dialogs.mjs | attack-card.test.mjs |
| Chain attack, Feint, Power strike, Rapid fire | config/combat.mjs, rules/attack-options.mjs, rules/names.mjs, helpers/combat/dialogs.mjs, helpers/combat/attack.mjs | maneuvers.test.mjs |
| Outnumbered defense penalty | config/combat.mjs, rules/combat.mjs, data/base-actor-schema.mjs, helpers/combat/lookup.mjs | golden/outnumbered.json |
| Defense target (dodge, block, situational mods, cap) | config/combat.mjs, helpers/combat/resolve.mjs, helpers/combat/dialogs.mjs, rules/combat.mjs | golden/defense-target.json, rules.test.mjs |
| Ranged block (which shields block missiles) | config/combat.mjs, config/vocab.mjs, rules/combat.mjs, helpers/combat/lookup.mjs | rules.test.mjs |
| Attack against defense outcome (who strikes, tie, TA, Opportunity) | config/combat.mjs, rules/outcome.mjs, helpers/combat/resolve.mjs, helpers/combat/result-lines.mjs | golden/resolve-outcome.json, combat-rules.test.mjs |
| Strike dice (cs 3, ms 2) | config/combat.mjs, rules/strike.mjs, helpers/combat/strike.mjs | golden/resolve-outcome.json |
| Hit location roll | config/locations.mjs, rules/strike-helpers.mjs, rules/strike.mjs, helpers/combat/strike.mjs | golden/strike.json, helper-rules.test.mjs |
| Which armor is worn (put on, carried, not in a container) | rules/armor-worn.mjs, helpers/combat/armor.mjs, helpers/armor-wearing.mjs, foundry/item-hooks.mjs, foundry/worn-effects.mjs | armor-worn.test.mjs |
| Which weapons are equipped | rules/weapon-ready.mjs, helpers/combat/lookup.mjs, helpers/weapon-equipping.mjs, foundry/item-hooks.mjs | weapon-ready.test.mjs |
| Worn armor protection per location and aspect | config/locations.mjs, rules/locations.mjs, rules/combat.mjs, helpers/combat/armor.mjs, sheets/actor-context.mjs | golden/armor-protection.json |
| Armor coverage entries (type and side) | config/locations.mjs, rules/locations.mjs, data/item-armor.mjs, sheets/item-armor-sheet.mjs, view/armor-coverage.mjs, view/armor-view.mjs | location-sides.test.mjs, mannequin.test.mjs |
| Armor wear per location | rules/armor-wear.mjs, rules/armor-care.mjs, rules/combat-update.mjs, view/armor-view.mjs, view/actor-view.mjs | armor-wear.test.mjs, armor-condition.test.mjs, golden/strike.json |
| Armor wear on every hit, armor-piercing | config/combat.mjs, rules/armor-layers.mjs, rules/strike.mjs, helpers/combat/strike.mjs | golden/strike.json |
| Armor layers (one piece per layer, location and side) | config/items.mjs, rules/armor-layers.mjs, helpers/armor-wearing.mjs | armor-layers.test.mjs |
| Armor durability and condition | config/items.mjs, data/item-armor.mjs, view/actor-view.mjs | armor-condition.test.mjs, armor-durability.test.mjs |
| Catching a blow on the armor | config/combat.mjs, rules/armor-layers.mjs, helpers/combat/strike.mjs, helpers/combat/round.mjs | catch-blow.test.mjs |
| Block with armor or a body location (no weapon) | helpers/combat/resolve.mjs, helpers/combat/strike.mjs | block-with-armor.test.mjs |
| Block result and weapon clash, break test | config/combat.mjs, rules/outcome.mjs, helpers/combat/clash.mjs, helpers/combat/gm-update.mjs | combat-rules.test.mjs, combat-update.test.mjs |
| Impact bonus for close or unarmed strikes | config/combat.mjs, rules/strike-helpers.mjs, helpers/combat/strike.mjs | golden/strike.json, helper-rules.test.mjs |
| Impact to Wound Level | config/locations.mjs, rules/strike.mjs, data/item-armor-location.mjs | golden/strike.json |
| Injury type, heavy bleeding, amputation | config/wounds.mjs, rules/wounds.mjs, helpers/combat/strike.mjs | golden/strike.json |
| Vital wound (out at 5, dying at 6) | config/wounds.mjs, rules/wounds.mjs, rules/derived.mjs | golden/strike.json, rules.test.mjs |
| Forced fumble and stumble (trigger and test) | config/locations.mjs, config/tests.mjs, rules/strike-helpers.mjs, helpers/combat/forced-tests.mjs | golden/strike.json, helper-rules.test.mjs |
| Stun (trigger at head WL 3-4, stun test) | config/wounds.mjs, rules/armor-layers.mjs, helpers/combat/forced-tests.mjs | golden/strike.json, rules.test.mjs |
| Non-combat located injury (a fall, the Injury button) | helpers/combat/strike.mjs, sheets/actions/combat.mjs | injury-action.test.mjs |
| Wound card buttons (Add Wound with its side) | helpers/combat/strike.mjs, helpers/combat/card-buttons.mjs, helpers/combat/chat-wiring.mjs, helpers/wound-place.mjs | catch-blow.test.mjs |
| Combat poison on a weapon | rules/poison.mjs, helpers/combat/poison.mjs | poison.test.mjs |
| A client changes a combat item it does not own (GM query) | rules/combat-update.mjs, helpers/combat/gm-update.mjs, foundry/queries.mjs | combat-update.test.mjs |
| Combat helper dialog (which items attack, in which group) | config/combat.mjs, rules/combat-helper.mjs, helpers/combat-helper.mjs, helpers/combat/combatant.mjs | combat-helper.test.mjs |
| Combat actions of the sheet (attack, defend, shock, mend) | helpers/combat-actions.mjs, helpers/combat.mjs, sheets/actions/combat.mjs | sheet-actions.test.mjs |

## Actions, effects and regions

| Mechanic | Files | Tests |
|---|---|---|
| Item actions per trigger (used, consumed, inspected, carried, hit, region, placed, taken, goes off, destroyed) and per kind | config/actions.mjs, rules/actions.mjs, rules/uses.mjs, helpers/item-actions.mjs, helpers/actions/run.mjs, helpers/actions/kinds.mjs, foundry/action-hooks.mjs | action-kinds.test.mjs, action-runs.test.mjs, item-uses.test.mjs |
| The action panel of an item sheet | sheets/actions/action-panel.mjs, sheets/actions/action-menu.mjs, sheets/actions/change-rows.mjs, sheets/item-action-sheet.mjs | actions-panel.test.mjs |
| Action chat card (one card per run, results and test blocks in order) | config/actions.mjs, view/action-card.mjs, helpers/actions/cards.mjs, helpers/actions/action-card.mjs, helpers/item-tooltip.mjs | action-cards.test.mjs, pipeline.test.mjs |
| Action outcomes (an action waits for a test outcome, a chain) | config/actions.mjs, rules/pipeline.mjs, helpers/actions/pipeline.mjs, helpers/actions/shared.mjs, helpers/action-tests.mjs | pipeline.test.mjs |
| Who an action acts on (self, selected, within N tiles, the scene) | config/actions.mjs, rules/actions.mjs, helpers/actions/shared.mjs, helpers/actions/messages.mjs | action-targets.test.mjs, actions-panel.test.mjs |
| Message action and male and female forms | config/vocab.mjs, rules/actions.mjs, rules/forms.mjs, helpers/actions/messages.mjs, data/actor-character.mjs | gender-forms.test.mjs |
| Macro action and the Action Card API (docs/MACRO_API.md) | config/actions.mjs, helpers/actions/macros.mjs, helpers/actions/action-card.mjs, view/action-card.mjs, helpers/macros.mjs | action-card-api.test.mjs, macro-action.test.mjs, macro-compat.test.mjs |
| Roll table action | config/actions.mjs, rules/actions.mjs, helpers/actions/tables.mjs, helpers/roll-tables.mjs, helpers/actions/entries.mjs | table-action.test.mjs |
| Effects and actions attached to roll table results | constants.mjs (FLAGS.attached), rules/table-attachments.mjs, helpers/table-attachments.mjs, sheets/table-attachments.mjs, foundry/table-hooks.mjs | table-attachments.test.mjs |
| Apply injury action (kind, location and side of the wound: `injuryDataOf`, `splitActionPlace`, `resolveInjurySide`) | config/actions.mjs, config/wounds.mjs, rules/actions.mjs, helpers/actions/injury.mjs, helpers/combat/wounds.mjs | injury-action.test.mjs |
| Test action (a test inside an action) and roll actions | helpers/actions/rolls.mjs, helpers/action-tests.mjs | action-runs.test.mjs |
| Remove action (take effects, statuses or items off) | rules/removal.mjs, helpers/actions/removal.mjs, helpers/remove-effects.mjs | remove-action.test.mjs |
| Alter action (rewrite or repair a chosen item, stacks) | rules/rewrite.mjs, rules/armor-care.mjs, helpers/actions/alter.mjs, helpers/alterations.mjs, helpers/rewrite.mjs | alter-action.test.mjs, rewrite-and-picks.test.mjs |
| Change action (rewrite once, nothing stays behind) | config/actions.mjs, rules/change-action.mjs, helpers/actions/effects.mjs, view/effects-view.mjs, view/item-tooltip.mjs | effect-targets.test.mjs, action-kinds.test.mjs |
| Action sets (a bundle of entries) and action entries | rules/actions.mjs, helpers/action-sets.mjs, helpers/actions/entries.mjs | action-sets.test.mjs, action-entries.test.mjs |
| Action compendium (pack `actions` plus a world pack of the same name) | constants.mjs (PACKS), config/actions.mjs, helpers/action-library.mjs, helpers/packs.mjs | action-library.test.mjs, packs.test.mjs |
| World compendium of the same name adds to the system one | constants.mjs, helpers/packs.mjs | packs.test.mjs |
| Chat card parts (frame, title, line, test block, buttons) | helpers/chat.mjs | chat-cards.test.mjs |
| Effect types (character, gear, weapon, armor, wound; ongoing or immediate) | config/actions.mjs, rules/effect-flags.mjs, view/effects-view.mjs, sheets/effect-sheet.mjs, view/effect-sheet-view.mjs | effect-sheet.test.mjs |
| Change types (set, add, multiply, at least, at most) and item modifiers | config/actions.mjs, rules/item-mods.mjs, data/item-*.mjs, rules/inventory.mjs | item-mods.test.mjs, effect-sheet.test.mjs, effect-targets.test.mjs |
| Immediate effects (rewrite the stored values once) | config/actions.mjs, rules/rewrite.mjs, helpers/rewrite.mjs | effect-sheet.test.mjs, rewrite-and-picks.test.mjs |
| Effect forms (a feminine form of an effect name) | rules/effect-forms.mjs, foundry/effect-forms.mjs | effect-forms.test.mjs |
| Effect names and library effects (one name, one library effect) | constants.mjs (EFFECT_PACKS), rules/effect-names.mjs, helpers/effect-names.mjs, foundry/effect-names.mjs | save-to-compendium.test.mjs, effect-key-label.test.mjs |
| Save to a compendium (effects, regions, items) | helpers/save-to-compendium.mjs, helpers/load-from-compendium.mjs | save-to-compendium.test.mjs |
| Update from library (copies made identical to their parents) | config/items.mjs, rules/library-sync.mjs, helpers/library-sync.mjs, helpers/item-library.mjs, scripts/macros/update-from-library.js | library-sync.test.mjs, library-helpers.test.mjs |
| Effects "of your choice" (the player picks a skill or attribute) | config/actions.mjs, rules/effect-picks.mjs, helpers/effect-picks.mjs, helpers/alterations.mjs | rewrite-and-picks.test.mjs, effect-targets.test.mjs |
| Unique effects | constants.mjs (FLAGS.unique), rules/effect-unique.mjs, foundry/effect-unique.mjs | effect-unique.test.mjs |
| Roll modifiers (an effect adds to a roll target) | config/vocab.mjs, rules/roll-mods.mjs, helpers/actions/rolls.mjs, data/base-actor-schema.mjs | roll-mods.test.mjs |
| Forced outcomes (an effect makes a roll succeed or fail) | config/vocab.mjs, rules/roll-mods.mjs, helpers/dice/shared.mjs, view/effect-sheet-view.mjs | forced-outcome.test.mjs |
| Effect keys and labels of the Active Effect picker | config/vocab.mjs, view/effects-view.mjs, view/format.mjs | effect-key-label.test.mjs |
| Effects tab grouping | view/effects-view.mjs | view-models.test.mjs |
| Effect expiry (sweep on world time); the countdown of an item's effect that ends its item or has followers (a fish going off) starts when the item comes to a character | config/time.mjs, rules/time.mjs, foundry/effect-expiry.mjs, rules/potions.mjs (keptFollowers) | effect-expiry.test.mjs, potions.test.mjs |
| Carried effects (the effect of a carried item acts while it is carried: a "carried" action, or an effect of the item that transfers, `isOfItemNotCarried`); which items may hold a character effect for the owner (`TRANSFER_ITEM_TYPES`, `transfersToOwner`, view/effects-view.mjs) | helpers/carrying.mjs, foundry/worn-effects.mjs, foundry/item-hooks.mjs | carrying-rules.test.mjs, armor-worn.test.mjs |
| Repair (armor back to its original durability, weapon not broken) | config/items.mjs, rules/armor-care.mjs, helpers/actions/alter.mjs | item-mods.test.mjs, alter-action.test.mjs |
| On-hit effects of a weapon (poisoned blade, charges); the poison a failed test gives is an injury item or a library effect | constants.mjs (FLAGS.onHit), rules/poison.mjs, helpers/combat/poison.mjs, helpers/effect-library.mjs `listPoisonInjuries` ([POTIONS](POTIONS.md#poisonings-are-injuries)) | poison.test.mjs |
| Maneuvers as contests, refused defenses, lost turns | config/maneuvers.mjs, config/statuses.mjs, rules/maneuvers.mjs, helpers/maneuvers.mjs, helpers/combat/round.mjs | maneuvers.test.mjs, maneuver-cards.test.mjs |
| Tactics (Defensive stance) and common combat actions | config/maneuvers.mjs, helpers/tactics.mjs, helpers/combat-actions.mjs | maneuver-cards.test.mjs |
| Movement out of turn | constants.mjs (SETTINGS.lockMovementOutOfTurn), rules/turn-movement.mjs, foundry/turn-movement.mjs | effect-targets.test.mjs |
| Stack with quantity 0 is deleted (money, the last arrow) | config/items.mjs, rules/inventory.mjs, helpers/inventory.mjs, foundry/item-hooks.mjs | stack-removal.test.mjs |
| Region behavior (Stepped on, Stopped on, Passed through, Stepped off) | config/regions.mjs, rules/region-actions.mjs, foundry/region-behaviors.mjs, helpers/region-triggers.mjs, sheets/region-behavior-sheet.mjs, view/region-behavior-view.mjs | region-behaviors.test.mjs, rules-gaps.test.mjs |
| Saved regions and placing one (item type region, "place a saved region" action) | constants.mjs, config/regions.mjs, rules/regions.mjs, data/item-region.mjs, helpers/regions.mjs, helpers/actions/regions.mjs, foundry/region-config-hooks.mjs, sheets/item-region-sheet.mjs, view/region-sheet-view.mjs | regions.test.mjs, region-behaviors.test.mjs |
| Trap actors (a gear item with Trap ticked becomes a trap on the map; tier, disarm and avoid rolls, pick up; a rigged container or item goes off when inspected, docs/TRAPS.md) | config/traps.mjs, rules/trap-actors.mjs, data/actor-trap.mjs, helpers/trap-actors.mjs, helpers/trap-trigger.mjs, helpers/trap-drop.mjs, sheets/actor-trap-sheet.mjs, sheets/actor-container-sheet.mjs, sheets/trap-form.mjs, view/trap-view.mjs, foundry/region-behaviors.mjs | trap-actors.test.mjs, container-actions.test.mjs, render |

## Challenges to a game

Details: docs/CHALLENGES.md (players and GM), docs/GAME_MACROS.md (writing a game), docs/MACRO_API.md (`game.scarmark.challenges`).

| Mechanic | Files | Tests |
|---|---|---|
| Which macros are games (the games folder, shipped games in scripts/games) | config/challenges.mjs, rules/challenges.mjs, helpers/challenges.mjs, foundry/game-macros.mjs | challenges.test.mjs |
| Players, invitations (one per owner, GM for unowned tokens), time to answer, questions to a player | config/challenges.mjs, rules/challenges.mjs, helpers/challenges.mjs, foundry/challenges.mjs | challenges.test.mjs |
| What a game is played for (free bets, honor, money, items) and the bet kind of a game | config/challenges.mjs, rules/challenges.mjs, helpers/challenges.mjs (betKindOf, stake, payPot, settle) | challenges.test.mjs, challenge-settle.test.mjs |
| Stake arithmetic and the purse of a bet | helpers/stake-math.mjs, helpers/challenge-purse.mjs, helpers/challenge-dialogs.mjs, helpers/betting-view.mjs | stake-math.test.mjs, challenge-settle.test.mjs |
| A game survives a reload (saved state, accepted challenges, pledges) | helpers/challenge-store.mjs, helpers/challenges.mjs (saveState), helpers/challenge-dialogs.mjs, helpers/challenge-purse.mjs | challenges.test.mjs, challenge-settle.test.mjs |
| Sejmi elfa (aiming game; its own folder with config, rules and macro) | scripts/games/sejmi-elfa.js, scripts/games/sejmi-elfa/, helpers/challenges.mjs (aim, aimResult) | sejmi-elfa.test.mjs, sejmi-elfa-macro.test.mjs, sejmi-elfa-imports.test.mjs |

## Time and calendar

Overview in README.md; checks in docs/SMOKE_TEST.md.

| Mechanic | Files | Tests |
|---|---|---|
| The calendar of the world (Gregorian, leap year every 4 years, year 0 included) | rules/time.mjs, foundry/calendar.mjs, helpers/world-time.mjs | sky.test.mjs |
| Season, sunrise and sunset, moon phase, scene darkness | config/time.mjs, rules/sky.mjs, helpers/world-time.mjs | sky.test.mjs |
| The time panel, moving and setting the time (GM) | config/time.mjs, view/time-view.mjs, sheets/time-panel.mjs, helpers/world-time.mjs, foundry/time-hooks.mjs | sky.test.mjs |
| Undo of a move of the time (the button of the time panel): what is saved before a move, the plan that gives it back | config/time.mjs, rules/time-undo.mjs, helpers/time-undo.mjs, helpers/world-time.mjs, sheets/time-panel.mjs ([TIME-UNDO](TIME-UNDO.md)) | time-undo.test.mjs |
| The time left of an effect in the Effects tab, in the largest unit (`effectDuration` helper) | rules/time.mjs `effectEndTime`, view/time-view.mjs `lengthLabel`, helpers/world-time.mjs `effectDurationText`, helpers/handlebars.mjs, templates/item/partials/effects-table.hbs | effect-duration.test.mjs |
| A combat round takes world time | config/time.mjs, scarmark.mjs | sky.test.mjs |
| Calendar events (a journal entry with a date) and the Chronicle card of a new day | rules/history.mjs, helpers/calendar-events.mjs, foundry/history-events.mjs | history.test.mjs, calendar-events.test.mjs |
| The calendar window | rules/history.mjs, view/calendar-view.mjs, sheets/calendar-window.mjs, helpers/world-time.mjs | history.test.mjs |
| World news (the Generate event dialog, monthly announcement) | helpers/world-news.mjs, sheets/world-news-dialog.mjs, foundry/history-events.mjs | - |
| Activity log (what happened, per day) | config/activity-log.mjs, rules/activity-log.mjs, foundry/activity-log.mjs | activity-log.test.mjs |

## Forms, carrying, groups

| Mechanic | Files | Tests |
|---|---|---|
| Forms (one character, several sheets) | config/forms.mjs, rules/forms.mjs, helpers/forms.mjs | forms-rules.test.mjs, forms-engine.test.mjs |
| Carrying (riders): body weight, passenger weight, getting on and down | config/carrying.mjs, rules/carrying.mjs, helpers/carrying.mjs, helpers/carrying-ui.mjs, helpers/carrying-overlay.mjs, data/base-actor-schema.mjs | carrying-rules.test.mjs, carrying-group.test.mjs |
| Solidify group (chain, solidify, leader; GM tool) | config/group.mjs, rules/group.mjs, helpers/group.mjs, helpers/group-ui.mjs, helpers/group-apply.mjs | group.test.mjs, carrying-group.test.mjs |
| Potions: the targets, the lines, the delay and follower of a line, a repeated dose, the wound a potion fits | helpers/potion.mjs (usePotion, runFollower), rules/potions.mjs (potionKey, enabledTargets, linesFor, followerOf, woundFits, heldFrom, delaySeconds, lineEffectData, followerData, startedFollower, startUpdate), config/potions.mjs | potions.test.mjs |
| Token label (what an onlooker sees of a token: armor by material, weapons and containers without "(...)") | helpers/token-look.mjs, rules/armor-layers.mjs (outermostArmor, withoutParens, withoutNumeral), rules/weapon-ready.mjs (weaponIsSeen, containerIsSeen) | armor-layers.test.mjs, weapon-ready.test.mjs |
| Token tools (double click, visibility, selection helpers) | helpers/token-double-click.mjs, helpers/token-tools.mjs, helpers/token-visibility.mjs | row-clicks.test.mjs |
| View mode (adaptive sheet layout) | config/view-mode.mjs, rules/view-mode.mjs, sheets/adaptive-view.mjs | view-mode.test.mjs |
| Giving an item to a character somebody else owns | config/giving.mjs, rules/giving.mjs, helpers/giving.mjs, helpers/trap-drop.mjs, sheets/inventory-drop.mjs | giving-rules.test.mjs, giving-targets.test.mjs |
| GM relay (a player asks the GM to do what they may not; queries) | helpers/gm-relay.mjs, foundry/queries.mjs | gm-relay.test.mjs |

## Inventory, containers and the combat helper

| Mechanic | Files | Tests |
|---|---|---|
| Item weight, container capacity and fill, chest layout, nesting (`canStoreInto`; `canBeStored` decides whether the store icon shows) | config/items.mjs, rules/inventory.mjs, helpers/inventory.mjs, view/inventory-view.mjs, view/actor-view.mjs | inventory.test.mjs, inventory-sort.test.mjs, container-nesting.test.mjs |
| A container takes no more than its capacity; a polearm goes into no container | rules/inventory.mjs, rules/names.mjs, helpers/inventory.mjs, foundry/item-hooks.mjs | container-capacity.test.mjs |
| Container content weight and over capacity (Containers tab) | rules/inventory.mjs (containerLoad, containerFill), view/actor-view.mjs, view/inventory-view.mjs, sheets/item-container-sheet.mjs | rules.test.mjs, inventory.test.mjs |
| Container actions (open, store, take out) | helpers/inventory.mjs, sheets/actions/gear.mjs | container-actions.test.mjs |
| Split a stack (double click), merge stacks (triple click) | config/items.mjs, config/ui.mjs, rules/inventory.mjs, helpers/inventory.mjs, sheets/row-clicks.mjs | inventory.test.mjs, row-clicks.test.mjs |
| Move items into containers and between actors | config/items.mjs, rules/inventory.mjs, helpers/inventory.mjs, sheets/inventory-drop.mjs, sheets/actor-sheet-base.mjs | inventory-transfer.test.mjs, inventory-drop.test.mjs |
| Fold, order, side-by-side and stacked bands of the categories of the Gear tab (the player's own, kept in a user flag) | view/section-layout.mjs, sheets/section-layout.mjs | section-layout.test.mjs |
| Weapons and armor in use marked on the Gear tab, Equip / Unequip and Put on / Take off as one crossed icon | sheets/actor-context.mjs (prepareInventory), templates/actor/partials/gear-section.hbs | actor-context.test.mjs |
| Sort of a table of a sheet by a column (display only, per table); fold of a container on the Containers tab | view/table-sort.mjs, sheets/table-sort.mjs, sheets/container-fold.mjs, rules/inventory.mjs (compareKeys) | table-sort.test.mjs |
| Item search (the Add menu, gear search) | rules/item-search.mjs, view/add-menu.mjs, sheets/gear-search.mjs, helpers/item-library.mjs | item-search.test.mjs, add-menu.test.mjs |
| Item tooltip (a container's contents list is left out on the Containers tab: `showContents`) | view/item-tooltip.mjs, helpers/item-tooltip.mjs, helpers/tooltip-position.mjs | item-tooltip.test.mjs, tooltip-position.test.mjs |
| Used up items, uses left, light sources | rules/uses.mjs, helpers/consume.mjs, helpers/light-drop.mjs | item-uses.test.mjs, light-drop.test.mjs |
| Undo of a deletion (toast and tray) | helpers/undo-delete.mjs, helpers/forced-deletion.mjs | stack-removal.test.mjs |
| Combat helper dialog (which items attack, in which group) | config/combat.mjs, config/vocab.mjs, rules/combat-helper.mjs, helpers/combat-helper.mjs | combat-helper.test.mjs |

## Looting, piles and chests

| Mechanic | Files | Tests |
|---|---|---|
| Looting a body (double click a token at Condition 0 or unconscious; the GM holds the lock and does every take) | config/loot.mjs, rules/loot.mjs, helpers/loot-client.mjs, helpers/loot-gm.mjs, sheets/loot-window.mjs | loot.test.mjs |
| Dropped items become a pile (a container actor in the folder "Dropped items") | config/piles.mjs, rules/piles.mjs, helpers/piles.mjs, helpers/trap-drop.mjs, foundry/drop-hooks.mjs, helpers/folders.mjs | piles.test.mjs, drop-hooks.test.mjs |
| Taken from the map (the actions of a picked up item run as the taker) | config/actions.mjs, rules/actions.mjs, helpers/taken.mjs | piles.test.mjs |
| While carried (the effect of a "carried" action lasts while the item is carried) | config/actions.mjs, rules/actions.mjs, helpers/actions/effects.mjs, foundry/action-hooks.mjs | action-runs.test.mjs |
| Carriable chests (a container actor becomes a container item) | helpers/chests.mjs, sheets/actor-container-sheet.mjs, data/actor-container.mjs | piles.test.mjs |
| Light sources dropped (candle, lantern, torch) | helpers/light-drop.mjs, scripts/macros/drop-a-*.js | light-drop.test.mjs |

## Crafting and the workbench

Tags, formulas and the workbench window: docs/TAGS.md.

| Mechanic | Files | Tests |
|---|---|---|
| Tags of items (parse, normalise, parents, measured tags, alternatives of a row) | rules/tags.mjs, rules/measured.mjs | tags.test.mjs, measured.test.mjs |
| Value of an item is a whole number (rounded down) | data/shared-fields.mjs (valueField), rules/measured.mjs (wholeValue) | measured.test.mjs, schema.test.mjs |
| Formulas and tiers (everyday, handicraft, alchemy), difficulty, elements | config/crafting.mjs, data/item-formula.mjs, sheets/item-formula-sheet.mjs, sheets/formula-form.mjs | crafting-rules.test.mjs, parts-rules.test.mjs |
| Matching ingredients and tools (`hasSpec`), crafting outcome, several sets in one go (`craftableSets`, `craftableBatch`, `scaledRows`; `CRAFT_MAX_COUNT`; one test per set) | rules/crafting.mjs, config/crafting.mjs, rules/parts.mjs, helpers/crafting.mjs | crafting-rules.test.mjs, parts-rules.test.mjs |
| The workbench window and request to the GM | sheets/workbench.mjs, foundry/workbench.mjs, helpers/crafting.mjs, helpers/shop-cards.mjs (wireShopCard) | crafting-rules.test.mjs |
| The own-way bench (stacks as lines, a weighed item put in part: `benchLines`, `spreadOver`) | rules/crafting.mjs, sheets/workbench.mjs, helpers/crafting.mjs | crafting-rules.test.mjs |
| Parts of gear (break up an item into tagged parts, ways of destroying such as Roztrhat and Rozplést) | sheets/gear-parts.mjs, rules/parts.mjs | parts-rules.test.mjs |

## Shops and merchants

Details: docs/SHOPS.md.

| Mechanic | Files | Tests |
|---|---|---|
| Shop actor (goods, hours, rules for sells and buys, percentages, services) | config/shop.mjs, data/actor-shop.mjs, sheets/actor-shop-sheet.mjs, rules/shop.mjs | shop-rules.test.mjs |
| The shop window and trade | sheets/shop-window.mjs, helpers/shop.mjs, helpers/shop-gm.mjs, helpers/shop-cards.mjs | shop-trade.test.mjs |
| Money in pfennigs, coins and change | rules/money.mjs, foundry/coin-tags.mjs, helpers/shop-gm.mjs | money.test.mjs, shop-trade.test.mjs |
| Bargaining and agreed prices | helpers/shop-bargain.mjs, helpers/shop-deals.mjs, helpers/shop-cards.mjs | shop-trade.test.mjs |
| Barter (items for items) | helpers/shop-barter.mjs, helpers/shop-gm.mjs | shop-trade.test.mjs |
| Shops from Item Piles merchants (`game.scarmark.convertMerchants`) | rules/shop-convert.mjs, helpers/shop-convert.mjs | shop-convert.test.mjs |

## Traps

Trap actors are in "Actions, effects and regions". Content (items and effects of traps): docs/LIBRARY_CONTENT.md.

| Mechanic | Files | Tests |
|---|---|---|
| Trap actor, region behavior, disarm | config/traps.mjs, rules/trap-actors.mjs, helpers/trap-actors.mjs, helpers/trap-trigger.mjs, helpers/trap-drop.mjs | trap-actors.test.mjs |

## Patrols

Detailed docs: docs/PATROLS.md.

| Mechanic | Files | Tests |
|---|---|---|
| Config: actor types, awareness levels, defaults, reactions | config/patrols.mjs | patrol-schema.test.mjs |
| Data schema: system.patrol field for creature, npc, animal | data/patrol-schema.mjs, actor-creature.mjs (animal inherits it), actor-npc.mjs | patrol-schema.test.mjs |
| Geometry: angles, point in sector, cone tests | rules/patrol-geometry.mjs | patrol-geometry.test.mjs |
| Walk: direction weights and choice, visit cells, walk length, speed (Foundry token speed or Move, times the multiplier), stops | rules/patrol-walk.mjs | patrol-walk.test.mjs |
| Settings of a token: defaults, under the actor's style, under the token's own style; one reaction parameter changed | rules/patrol-settings.mjs, helpers/patrol-settings.mjs | patrol-settings.test.mjs, patrol-director.test.mjs |
| State machine and latch: walking, stopped, suspicious, looking, investigating, arrived (turns straight into stopped with look around); halted = the guard is forgotten | rules/patrol-state.mjs | patrol-state.test.mjs |
| Reactions: pauseGame, investigate | rules/patrol-reactions.mjs | patrol-reactions.test.mjs |
| Runtime: segments, walls, doors, traps, scene edge, other guards, gaze, detection, latches, investigation, errors | helpers/patrol-runner.mjs, patrol-way.mjs (where to walk), patrol-behaviour.mjs (state, gaze) (the Foundry side: foundry/patrol-director.mjs) | patrol-runner.test.mjs |
| Traps: an intangible patrolling guard sets none off | rules/patrol-walk.mjs `walksThroughTraps`, used by helpers/trap-trigger.mjs | patrol-walk.test.mjs |
| Traps in a guard's way: known and not passable | helpers/patrol-traps.mjs, helpers/trap-knowledge.mjs, rules/patrol-walk.mjs `trapBlocksGuard` | patrol-traps.test.mjs |

## Value lists and item schema

| Mechanic | Files | Tests |
|---|---|---|
| Damage aspects (b, e, p, f) | config/vocab.mjs, data/shared-fields.mjs, data/item-missile.mjs, helpers/combat/lookup.mjs | schema.test.mjs |
| Combat skill choices | config/vocab.mjs, data/item-weapon.mjs, data/item-missile.mjs, sheets/item-weapon-sheet.mjs, sheets/item-missile-sheet.mjs | schema.test.mjs, config.test.mjs |
| Skill categories | config/vocab.mjs, config/skills.mjs, data/item-skill.mjs, data/base-actor-schema.mjs, view/actor-view.mjs | skill-categories.test.mjs, golden/actor-derived.json |
| Shared item schema fields | config/items.mjs, data/shared-fields.mjs | schema.test.mjs (tests/schema/schemas.json) |
| Active Effect key picker | config/vocab.mjs (EFFECT_KEYS, EFFECT_PICKER_GROUPS), view/effects-view.mjs, sheets/effect-sheet.mjs | config.test.mjs, effect-sheet.test.mjs |
| Armor location defaults and default location items | config/actors.mjs, config/locations.mjs, data/item-armor-location.mjs, helpers/actor-setup.mjs, foundry/actor-hooks.mjs | actor-context.test.mjs |
| Trait categories | config/vocab.mjs, data/item-trait.mjs | schema.test.mjs |
| Quadruped hit locations | config/locations.mjs, config/wounds.mjs | golden/strike.json |
| Item keys (stable key, English original, armor-piercing, polearm, hook) and skill references | rules/names.mjs, view/skill-refs.mjs, sheets/key-field.mjs | names.test.mjs, bodkin.test.mjs, translated-shields.test.mjs |
| Contract of config (what CONFIG.SCARMARK exposes) | config.mjs, config/index.mjs, constants.mjs | config-contract.test.mjs, config.test.mjs |
| Data models and migrations | data/*.mjs, data/migrations.mjs | schema.test.mjs, skill-migration.test.mjs |

## Sheets, dialogs and views

| Mechanic | Files | Tests |
|---|---|---|
| Actor sheet context (header, skills, inventory, weight, combat rows) | sheets/actor-context.mjs, sheets/actor-sheet-base.mjs, sheets/actor-*-sheet.mjs, view/actor-view.mjs | actor-context.test.mjs, sheet-helpers.test.mjs, render |
| Sheet layout and which tabs show (`visibleFor`, `isGM`) | sheets/sheet-layout.mjs, sheets/item-layout.mjs, sheets/item-sheet-base.mjs, sheets/tab-menu.mjs | sheet-layout.test.mjs |
| Sheet actions (roll, add, remove skills, equip) | sheets/actions/*.mjs, sheets/actor-listeners.mjs | sheet-actions.test.mjs, skill-list.test.mjs |
| Armor tab figure (mannequin, doll) | sheets/mannequin.mjs, sheets/armor-doll.mjs, view/mannequin.mjs, view/armor-view.mjs | mannequin.test.mjs |
| Dialogs and their fields | helpers/form-fields.mjs, helpers/dialog-keyboard.mjs, helpers/modifier-prompt.mjs | dialog-fields.test.mjs, dialog-keyboard.test.mjs, dialogs.test.mjs |
| Chat actor names, escaping and notices | helpers/chat.mjs, helpers/escape.mjs, helpers/notify.mjs, helpers/i18n.mjs | chat-actor-names.test.mjs, escape.test.mjs |
| Item mod labels, list columns, key fields | sheets/key-field.mjs, view/format.mjs, rules/html.mjs | list-columns.test.mjs, item-mods.test.mjs |
| Handlebars helpers and partials | helpers/handlebars.mjs, templates/ | partials-loaded.test.mjs, render |
| Localization (lang/en.json, lang/cs.json) | lang/, rules/names.mjs | lang.test.mjs, lang-guard.test.mjs |
| Settings, hooks and registration | foundry/settings.mjs, foundry/documents.mjs, scarmark.mjs | smoke.test.mjs, scripts.test.mjs |

## Actor and item types

| Mechanic | Files | Tests |
|---|---|---|
| Actor types character, NPC, creature, animal (data models and sheets) | data/actor-character.mjs, data/actor-npc.mjs, data/actor-creature.mjs, data/actor-animal.mjs, sheets/actor-character-sheet.mjs, sheets/actor-npc-sheet.mjs, sheets/actor-creature-sheet.mjs, sheets/actor-animal-sheet.mjs | schema.test.mjs, render |
| Item types skill, trait, spell, invocation, psionic, armor location, gear (data models and sheets) | data/item-spell.mjs, data/item-invocation.mjs, sheets/item-esoteric-sheet.mjs, sheets/item-spell-sheet.mjs, sheets/item-invocation-sheet.mjs, sheets/item-psionic-sheet.mjs, sheets/item-skill-sheet.mjs, sheets/item-trait-sheet.mjs, sheets/item-armor-location-sheet.mjs, sheets/item-gear-sheet.mjs | schema.test.mjs, render |
| Action item (an entry of the action compendium) and the action editor window | data/item-action.mjs, sheets/actions/action-editor.mjs, sheets/actions/action-templates.mjs, sheets/actions/action-pickers.mjs, sheets/actions/action-drag.mjs, sheets/actions/item-rows.mjs | actions-panel.test.mjs, render |
| Characters a user can take things with (loot, piles, chests) | helpers/characters.mjs | loot.test.mjs |
| Destroying a gear item (trash icon, parts, "when destroyed" actions) | helpers/destroy.mjs | stack-removal.test.mjs |
| Deleting embedded documents that may already be gone | helpers/embedded.mjs | embedded.test.mjs |
| Roll helpers re-export | helpers/dice.mjs, helpers/combat/util.mjs | - |
| Reading a value by dotted path | rules/path.mjs | view-models.test.mjs |
| Icon of a two-state action (crossed out when on) | rules/state-icon.mjs | state-icon.test.mjs |
| Sheet accessibility (labels, buttons for action links) and scroll positions | sheets/a11y.mjs, sheets/scroll-keeper.mjs | sheet-helpers.test.mjs |
| Spending the uses of an item | rules/uses.mjs, helpers/item-uses.mjs | item-uses.test.mjs |

## Known duplicates

Rules still written more than once by hand (a change must touch every copy):
- The damage aspect columns b/e/p/f in sheets/actor-context.mjs and config/wounds.mjs INJURY_TYPES repeat the keys of config/vocab.mjs DAMAGE_ASPECTS.
- The Skills tabs (view/actor-view.mjs SKILL_TABS) and the category groups of config/vocab.mjs EFFECT_PICKER_GROUPS and EFFECT_KEYS repeat SKILL_CATEGORIES with their own labels.
- The trait groups "physical" and "psyche" are filtered by hand in sheets/actor-context.mjs (physicalTraits, psycheTraits).
- The outnumbered numbers are also in the label text of config/vocab.mjs EFFECT_KEYS.
- `SHOCK_THRESHOLD * 100` in helpers/combat/wounds.mjs should use config/penalties.mjs PERCENT.
- Container load: rules/inventory.mjs containerLoad (Containers tab, strict `>`) and containerFill (Gear tab, chest view, tooltip, `> capacity + 1e-9`) can show different numbers (an open decision, docs/OPEN-FINDINGS.md).
- Literals outside config: the dice "1d100" and "d6" (helpers/dice/shared.mjs, helpers/dice/wounds.mjs, helpers/combat/strike.mjs), the modifier input step 5 (helpers/dice/esoterics.mjs, helpers/combat/forced-tests.mjs), the toxicity change priority 20 (helpers/consume.mjs), the effect mode 2 (helpers/statuses.mjs), the spell class default 1 (rules/combat.mjs magicMissileCost).
