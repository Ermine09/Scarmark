/** The roll-downs of the Actions panel (sheets/actions/action-panel.mjs) and the keys the action runner (helpers/actions/run.mjs) acts on. Pure data.
 * Each option is { label, requires }: the lang key, and the data path of a flag of the document that must be ticked for the option to be offered (null = always). An option a saved action already uses stays in its roll-down even when the flag is later unticked, so nothing is silently lost. */
import { MIN_WOUND_LEVEL, MAX_WOUND_LEVEL } from "./wounds.mjs";
import { DROP_ITEM_TYPES } from "./piles.mjs";
import { TRAP_SLOTS } from "./traps.mjs";
import { REGION_BEHAVIOR_STEP, REGION_ITEM_TYPE } from "./regions.mjs";


/** "do": what an action does (ACTION_KINDS below): add an effect, roll a test, alter an item of the character, send a chat message, remove an effect, roll a table or run a macro. An action without a kind is an "add effect" action (the first actions had no kind). */
export const ACTION_KIND_EFFECT = "effect";
/** "change": the action rewrites stored numbers once and holds what changes itself (ACTION_CHANGE_FIELDS): on what (`about`: the character, a skill or attribute of the player's choice, or an item of the character the player picks) and the change rows (`changes`: stat, set / add / multiply, number). Nothing stays behind. What lingers is a library effect, put on by an "add effect" action (rules/change-action.mjs). */
export const ACTION_KIND_CHANGE = "change";
export const ACTION_KIND_TEST = "test";
export const ACTION_KIND_ALTER = "alter";
export const ACTION_KIND_MESSAGE = "message";
/** "remove effect": takes an effect of the effect library off the target (matching effects of that name, or put there from that library entry). */
export const ACTION_KIND_REMOVE = "remove";
/** "run macro": runs a macro of the world or of a compendium as the character that acts (the used, consumed and inspected triggers). */
export const ACTION_KIND_MACRO = "macro";
/** "destroy": the blank action of a destroyed item: it does nothing of its own, it only is the way the item is destroyed (its set is the text of the button). Offered only by the destroyed trigger. */
export const ACTION_KIND_DESTROY = "destroy";
/** A kind or trigger with `retired: true` is no longer offered in the roll-downs (an action that already has it keeps it and still runs): "owned" (an item's own effect that transfers applies while it is carried). */
/** "roll table": rolls once on a table of the compendium "Scarmark Tables" (or a world compendium of the same name) and shows the result in the chat as Foundry does (the used, consumed, inspected, hit and region triggers; not owned). */
export const ACTION_KIND_TABLE = "table";
/** "Place a saved region": a region saved to the regions compendium (from the dialog of a region) is put on the map, centered on the token of what was placed, or of the one who acts (helpers/actions/regions.mjs). */
export const ACTION_KIND_ADD_REGION = "addRegion";
/** "apply injury": puts an Injury item of the configured Wound Level on the target (the used, consumed, inspected and region triggers). The injury is made by hand here (name, Wound Level, Heavy Bleeding, vital state, notes). */
export const ACTION_KIND_INJURY = "injury";
/**
 * The kinds of action, the one place that knows them all. Per kind:
 *   label  the lang key of its entry in the "do" roll-down
 *   field  the stored field of the action that says what it does (see actionsField in data/shared-fields.mjs); an action of this kind with that field empty is unfinished
 *   entry  true when that field holds the uuid of a compendium entry (an alteration, a library effect, a table, a macro): the item then remembers the entry's name, so a uuid that goes stale is found again (helpers/actions/entries.mjs)
 * The runner (helpers/actions/run.mjs ACTION_RUNNERS) has one function per kind here, in the order a run does them. A new kind is: an entry here (and in the `kinds` of the triggers that run it), its field in ACTION_DEFAULTS below, a predicate in rules/actions.mjs and its export in rules/index.mjs, its one-action function in helpers/actions/ with its entry in ACTION_KIND_FUNCTIONS (helpers/actions/kinds.mjs: the order a run does the kinds), its row flag and roll-down in sheets/actions/action-panel.mjs, its lines in templates/common/action-fields.hbs, its lang keys and its tests (tests/action-kinds.test.mjs lists the predicates).
 */
export const ACTION_KINDS = {
  [ACTION_KIND_CHANGE]: { label: "SCARMARK.Action.kindChange", field: "changes" },
  [ACTION_KIND_EFFECT]: { label: "SCARMARK.Action.kindEffect", field: "effect" },
  [ACTION_KIND_TEST]: { label: "SCARMARK.Action.kindTest", field: "test" },
  [ACTION_KIND_ALTER]: { label: "SCARMARK.Action.kindAlter", field: "alteration", entry: true },
  [ACTION_KIND_MESSAGE]: { label: "SCARMARK.Action.kindMessage", field: "message" },
  [ACTION_KIND_REMOVE]: { label: "SCARMARK.Action.kindRemove", field: "effect", entry: true },
  [ACTION_KIND_INJURY]: { label: "SCARMARK.Action.kindInjury", field: "injuryName" },
  [ACTION_KIND_TABLE]: { label: "SCARMARK.Action.kindTable", field: "rollTable", entry: true },
  [ACTION_KIND_ADD_REGION]: { label: "SCARMARK.Action.kindAddRegion", field: "regionEntry", entry: true },
  [ACTION_KIND_MACRO]: { label: "SCARMARK.Action.kindMacro", field: "macro", entry: true },
  [ACTION_KIND_DESTROY]: { label: "SCARMARK.Action.kindDestroy", field: "set", only: ["destroyed"] }
};

/**
 * The stored fields of an action and the value each starts with: the one list that the action schema (data/shared-fields.mjs actionsField) and a blank action (sheets/actions/action-panel.mjs blankAction) both come from, so the two cannot drift apart. `kind` starts as an add-effect action (the first actions had no kind). `source` and `sourceId` are the parent of a copy of a library entry (rules/library-sync.mjs). The names are permanent (docs/AGENTS.md).
 */
export const ACTION_DEFAULTS = {
  id: "",
  name: "",
  set: "",
  disabled: false,
  kind: ACTION_KIND_EFFECT,
  test: "",
  alteration: "",
  message: "",
  messageForms: false,
  messageSecret: false,
  effect: "",
  macro: "",
  rollTable: "",
  injuryName: "",
  woundLevel: MIN_WOUND_LEVEL,
  heavyBleeding: false,
  vital: "",
  injuryCause: "",
  injuryPlace: "",
  injuryNotes: "",
  // The rest of an injury, as on its sheet: how it heals (HEAL_MODES), the days ("" = by the Wound Level), what heals it, an arrowhead left in it, a disease's symptoms and how it spreads.
  healMode: "",
  healDays: "",
  healCondition: "",
  arrowhead: false,
  symptoms: "",
  contagion: "",
  on: "",
  targetItem: "",
  when: "",
  source: "",
  sourceId: "",
  outcomeOf: "",
  outcome: "",
  range: 3,
  regionEntry: "",
  about: "character",
  woundAspect: "",
  changes: [],
};
/** The range of the number fields of an action (the schema gives them min and max). */
/** The sides an apply-injury action may name besides a real side ("left", "right"): one drawn when the injury is made, or the side of the last injury the same run put on the same character (a trap that hurts one leg twice). The place is stored as `injuryPlace`: "<location type>:<side>" ("shin:random", "head:"), "" for none. */
export const INJURY_SIDE_RANDOM = "random";
export const INJURY_SIDE_SAME = "same";
/** The place of an apply-injury action that is any place of the body of the one hurt, drawn when the wound is made (a fall into a pit). */
export const INJURY_PLACE_RANDOM = "random";
/** A side that means two injuries, one on each. */
export const INJURY_SIDE_BOTH = "both";
/** A place drawn inside an aim zone, weighted as a combat hit ("zone:high"), and chest or belly ("torso"). */
export const INJURY_PLACE_ZONE = "zone";
export const INJURY_PLACE_TORSO = "torso";
export const INJURY_ZONES = ["high", "medium", "low"];
/** The kinds of injury with no place on the body; their Wound Level may be 0. */
export const PLACELESS_CAUSES = ["poison", "disease"];
export const ACTION_NUMBER_RANGES = { woundLevel: { min: 0, max: MAX_WOUND_LEVEL }, range: { min: 1, max: 100 } };

/** "about" of a change action: what its changes are about. The character itself; a skill or an attribute of the player's choice (the stat keys hold PICK_REF, rules/effect-picks.mjs); or an item kind of EFFECT_TARGET_TYPES, put on the item of the character the player picks. */
export const ACTION_CHANGE_ABOUT = {
  character: { label: "SCARMARK.Action.aboutCharacter" },
  pickSkill: { label: "SCARMARK.Action.aboutPickSkill", pick: "skill" },
  pickAttribute: { label: "SCARMARK.Action.aboutPickAttribute", pick: "attribute" },
  gear: { label: "SCARMARK.Action.aboutGear", item: true },
  weapon: { label: "SCARMARK.Action.aboutWeapon", item: true },
  armor: { label: "SCARMARK.Action.aboutArmor", item: true },
  wound: { label: "SCARMARK.Action.aboutWound", item: true }
};
/** The stored fields of one change row of a change action. */
export const ACTION_CHANGE_FIELDS = { key: "", type: "add", value: 0 };

/**
 * "alter": an action that changes an item of the carrying character. It names a kind of item (ALTERABLE_ITEM_TYPES), stored in the action's `targetItem`, and an alteration of that kind from its effect compendium (EFFECT_PACKS weapon or armor). When the item is used, a dialog asks which of the character's items of that kind gets it. An alteration is an Active Effect in that compendium: the entry flagged ALTERATION_REPAIR repairs the item (wear back to full, the temporary modifiers of earlier alterations removed, permanent ones stay); an immediate entry rewrites the stored values of the item once; any other is put on the item as a modifier (permanent, or timed if it has a duration), once per entry: an item that already has an effect from the same entry is refused.
 */
export const ALTERABLE_ITEM_TYPES = ["armor", "weapon"];
export const ALTERATION_REPAIR = "repair";
/**
 * The kinds of thing an effect is about (the first choice of the effect sheet): the character, or one kind of item. An effect changes only the document it sits on: an item effect of the item's own kind changes that item; a character effect sits on a character, or on an item that passes it to its owner (TRANSFER_ITEM_TYPES). What an item does to a character when something happens is an action (a change action, ACTION_KIND_CHANGE), which makes the effect on the character when it runs. An item-kind effect put on a character asks the player which of the character's items of that kind gets it (helpers/effect-picks.mjs).
 */
export const EFFECT_TARGET_CHARACTER = "character";
const EFFECT_TARGET_WOUND = "wound";
export const EFFECT_TARGET_TYPES = [EFFECT_TARGET_CHARACTER, "gear", "weapon", "armor", EFFECT_TARGET_WOUND];

/** The kind of effect an item type takes as its own (the stats of ITEM_MOD_STATS it can change); an item type not listed has none (a trait, a skill: only character effects). */
export const EFFECT_TYPE_OF_ITEM = { gear: "gear", missile: "gear", container: "gear", weapon: "weapon", armor: "armor", injury: EFFECT_TARGET_WOUND };

/** The item types whose character effects may pass to the owner by themselves (Foundry's transfer, the Transfer tick of the effect): a trait and an injury always, armor while worn, the others while carried (foundry/worn-effects.mjs). A character effect that does not transfer is kept for an action or for Consume. A potion is not listed: its effects are lines for its targets. */
export const TRANSFER_ITEM_TYPES = ["trait", "injury", "gear", "missile", "container", "weapon", "armor"];

/** The stats an item effect can modify, per kind of effect (EFFECT_TYPE_OF_ITEM). The effect change key is ITEM_MOD_KEY_PREFIX + the stat (e.g. "system.itemMods.impact.edged"), with type add, multiply or set (Foundry's override); the item applies them (rules/item-mods.mjs) into system.effective, which combat, the load and the wounds read. The stored fields are never changed by an ongoing effect. */
export const ITEM_MOD_KEY_PREFIX = "system.itemMods.";
export const ITEM_MOD_STATS = {
  gear: ["weight", "value"],
  weapon: ["quality", "attack", "defense", "specialization", "impact.blunt", "impact.edged", "impact.piercing", "impact.fire", "weight", "value"],
  armor: ["quality", "protection.blunt", "protection.edged", "protection.piercing", "protection.fire", "weight", "value"],
  [EFFECT_TARGET_WOUND]: ["woundLevel", "heavyBleeding"]
};
/** The item stats that are not whole numbers (an effect that multiplies them is not rounded). */
export const FRACTIONAL_ITEM_STATS = ["weight", "value"];
/** The item stats that are a yes or no (stored as a checkbox): a result above 0 is yes. */
export const BOOLEAN_ITEM_STATS = ["heavyBleeding"];

/** The change types the rules understand and the priority each gets when the change states none: Foundry's own defaults (its mode x 10), so a multiply comes first and a set wins. */
export const ITEM_MOD_DEFAULT_PRIORITY = { multiply: 10, add: 20, downgrade: 30, upgrade: 40, override: 50 };
/** The change types of Foundry's older numeric `mode`. */
export const CHANGE_MODE_TYPES = { 1: "multiply", 2: "add", 3: "downgrade", 4: "upgrade", 5: "override" };

/** The placeholder a change key holds instead of a skill or an attribute: "a skill (or attribute) of your choice". When an action puts the effect on a character, the player picks which (helpers/effect-picks.mjs) and the placeholder is replaced; an effect that still holds it changes nothing. */
export const PICK_REF = "@pick";

/** "on": who an add-effect or remove-effect action acts on: the actor that carries the item, the one the user picks (`selectedToken`, a stored name: itself or a creature next to its token, helpers/creature-pick.mjs), the tokens within a number of tiles, or every token on the scene. A weapon's "wounds" trigger always acts on the one that was hit (ACTION_TARGET_HIT, never offered in the roll-down). */
export const ACTION_TARGET_SELF = "self";
export const ACTION_TARGET_HIT = "hit";
export const ACTION_TARGET_SELECTED_TOKEN = "selectedToken";
/** Every token within `range` tiles of the token of the one who acts (that token included). */
export const ACTION_TARGET_RANGE = "range";
/** Every token on the scene that is shown. */
export const ACTION_TARGET_SCENE = "scene";
export const ACTION_TARGETS = {
  [ACTION_TARGET_SELF]: { label: "SCARMARK.Action.targetSelf", requires: null },
  [ACTION_TARGET_SELECTED_TOKEN]: { label: "SCARMARK.Action.targetSelectedToken", requires: null },
  [ACTION_TARGET_RANGE]: { label: "SCARMARK.Action.targetRange", requires: null },
  [ACTION_TARGET_SCENE]: { label: "SCARMARK.Action.targetScene", requires: null }
};

/**
 * "when": what sets an action off. Per trigger:
 *   target        whether an add-effect action asks "on what" (true) or always acts on the actor that carries the item (false)
 *   targets       the only choices "on what" offers (all when missing). "Consumed": clicking the vial puts the item's own effects on the one who drinks; an add-effect action of the item is for someone else, so only the one picked (selectedToken) (an older action with no such choice still acts on the one who drinks)
 *   removeTarget  the same for a remove-effect action: "ask" (self or selected token), "hit" (the one the weapon wounded), or "self" (always the actor that acts)
 *   kinds         the kinds of action the trigger runs (all of them when missing)
 *   types         the item types the trigger is offered on (all when missing)
 *   documents     the kinds of document that can have the trigger: "Item", "Actor" or "RegionBehavior" (items and actors when missing)
 *   verb          the lang key of what the chat says the character did ("{actor} used {item}"); none for owned and carried (nothing happens at a moment). Every card is that verb plus a result (ACTION_RESULTS), see view/action-card.mjs
 *   announces     whether the chat always says it ("<actor> used <item>.") when no action did: used and consumed
 *   plain         the cards have no verb, only what happened (a region behavior says nothing by itself: its messages and results are the card)
 *   owned      the effect applies by itself while the actor owns the item (the effect is made to transfer, see helpers/actions/effects.mjs syncOwnedEffects)
 *   inspected  a player opens the sheet of the item or actor that has the action (not the GM). Everything it does is to the character that inspects: the one that carries the item, or the one of the player who opened an actor such as a chest (add or remove an effect, roll a test, send a message; no choice of "on")
 *   carried    while the item is carried (rules/inventory.mjs gearIsCarried: it and every container above it), its character has the library effect of the action; it goes when the item is no longer carried (dropped, given away, put in a container that is not carried) and comes back when it is again (helpers/actions/effects.mjs syncCarriedEffects)
 *   used       the Use icon of a usable item
 *   consumed   the Consume icon of a consumable item
 *   hit        a weapon wounds past the armor (helpers/combat/strike.mjs resolveWound), the same moment a poison on the blade gets in
 *   region     a token crosses or stops in a Region that has the behavior of the system (config/regions.mjs); the actions act as the actor of that token
 *   placed     a carried item is dragged from the inventory onto the map (helpers/trap-drop.mjs onCanvasDrop): "place a saved region" puts its region there; its card is whispered to the GMs and the one who placed it (`secret`)
 *   spotCs ... disarmCf   a result of a roll of a trap (config/traps.mjs TRAP_SLOTS). `row: true`: offered only on the Actions panel of the behavior of a trap, which offers nothing else; no test kind, so there are no chains
 *   goesOff    what the runner runs the actions of those results as, so one run and one card do them all (rules/trap-actors.mjs momentActions); `retired`: no panel offers it
 *   outcome    "after a test": the action waits for an outcome of a test action of the same document (ACTION_TRIGGER_OUTCOME below); `chained` marks it, and the rest of its entry is not used: the trigger of the test is
 */
/** The item type of an entry of the action compendium: a named set of actions that the + Add menu of the Actions panel copies into an item (helpers/action-library.mjs). */
export const ACTION_ENTRY_TYPE = "action";

export const ACTION_TRIGGER_OWNED = "owned";
export const ACTION_TRIGGER_INSPECTED = "inspected";
export const ACTION_TRIGGER_USED = "used";
export const ACTION_TRIGGER_CONSUMED = "consumed";
export const ACTION_TRIGGER_HIT = "hit";
export const ACTION_TRIGGER_REGION = "region";
export const ACTION_TRIGGER_PLACED = "placed";
export const ACTION_TRIGGER_TAKEN = "taken";
export const ACTION_TRIGGER_CARRIED = "carried";
export const ACTION_TRIGGER_GOES_OFF = "goesOff";
/** "destroyed": a gear item is destroyed by the trash icon or a button of its Parts tab. Its sets are the ways of destroying it (Cut, Break ...; the plain set is "Destroy"); its parts are given by the way (rules/parts.mjs, helpers/destroy.mjs). */
export const ACTION_TRIGGER_DESTROYED = "destroyed";
/**
 * "after a test" (Outcomes): an action that waits for the outcome of a test action of the same document. It stores the id of that test in `outcomeOf` and the outcome it waits for in `outcome` (a key of ACTION_OUTCOMES). It is done right after that test is rolled, as part of the same run: it acts for the trigger that set the test off (that trigger's verb, who it asks for and which kinds it runs), and a test that waits can be waited for in turn, at most PIPELINE_MAX_DEPTH deep (rules/pipeline.mjs, helpers/actions/pipeline.mjs). An outcome nobody waits for only shows in the card. Because an action has one "when", it waits for one test only: a chain is a tree, and actions that wait for each other in a ring never start (the panel says so).
 */
export const ACTION_TRIGGER_OUTCOME = "outcome";
/** The outcomes an action can wait for: the four outcome levels of a d100 test (rules/d100.mjs outcomeLevel) and the two halves (any success, any failure). `levels` are the levels each one takes. */
export const ACTION_OUTCOMES = {
  cs: { label: "SCARMARK.Action.outcomeCs", levels: ["cs"] },
  ms: { label: "SCARMARK.Action.outcomeMs", levels: ["ms"] },
  mf: { label: "SCARMARK.Action.outcomeMf", levels: ["mf"] },
  cf: { label: "SCARMARK.Action.outcomeCf", levels: ["cf"] },
  success: { label: "SCARMARK.Action.outcomeSuccess", levels: ["cs", "ms"] },
  failure: { label: "SCARMARK.Action.outcomeFailure", levels: ["mf", "cf"] }
};
/** The definition of a trigger that is a result of a roll of a trap ("spot, critical success", ...): offered only on the Actions panel of the behavior of a trap. */
const TRAP_RESULT_TRIGGER = {
  requires: null,
  documents: ["Item", "Actor"],
  row: true,
  target: false,
  removeTarget: "self",
  kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO],
  verb: null,
  plain: true,
  announces: false
};

/** How many tests deep a chain of actions that wait for outcomes may go; deeper ones are left out and the card says so. */
export const PIPELINE_MAX_DEPTH = 20;
export const ACTION_TRIGGERS = {
  [ACTION_TRIGGER_OWNED]: {
    retired: true,
    label: "SCARMARK.Action.triggerOwned",
    requires: null,
    documents: ["Item"],
    target: false,
    kinds: [ACTION_KIND_EFFECT, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE],
    verb: null,
  },
  [ACTION_TRIGGER_INSPECTED]: {
    label: "SCARMARK.Action.triggerInspected",
    requires: null,
    documents: ["Item", "Actor"],
    target: false,
    removeTarget: "self",
    kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_TEST, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_ADD_REGION, ACTION_KIND_MACRO],
    verb: "SCARMARK.Action.verbInspected",
    announces: false,
  },
  [ACTION_TRIGGER_CARRIED]: {
    label: "SCARMARK.Action.triggerCarried",
    requires: null,
    documents: ["Item"],
    types: DROP_ITEM_TYPES,
    target: false,
    kinds: [ACTION_KIND_EFFECT],
    verb: null,
    announces: false,
  },
  [ACTION_TRIGGER_USED]: {
    label: "SCARMARK.Action.triggerUsed",
    requires: "system.usable",
    target: true,
    removeTarget: "ask",
    verb: "SCARMARK.Action.verbUsed",
    announces: true,
  },
  [ACTION_TRIGGER_CONSUMED]: {
    label: "SCARMARK.Action.triggerConsumed",
    requires: "system.consumable",
    target: true,
    targets: [ACTION_TARGET_SELECTED_TOKEN],
    removeTarget: "ask",
    kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_TEST, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO],
    // Still runs (older items have such actions) but is no longer offered for a new action: the effects of the item go on the one who consumes it by themselves, and handing an effect to another token is what "used" is for.
    retiredKinds: [ACTION_KIND_EFFECT],
    verb: "SCARMARK.Action.verbConsumed",
    announces: true,
  },
  [ACTION_TRIGGER_HIT]: {
    label: "SCARMARK.Action.triggerHit",
    requires: null,
    types: ["weapon"],
    target: false,
    removeTarget: "hit",
    kinds: [ACTION_KIND_REMOVE, ACTION_KIND_TABLE],
    verb: "SCARMARK.Action.verbHit",
    announces: false,
  },
  [ACTION_TRIGGER_REGION]: {
    label: "SCARMARK.Action.triggerRegion",
    requires: null,
    documents: ["RegionBehavior", "Item"],
    types: [REGION_BEHAVIOR_STEP, REGION_ITEM_TYPE],
    target: false,
    removeTarget: "ask",
    kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE],
    verb: null,
    plain: true,
    announces: false,
  },
  [ACTION_TRIGGER_PLACED]: {
    label: "SCARMARK.Action.triggerPlaced",
    requires: null,
    documents: ["Item", "Actor"],
    types: DROP_ITEM_TYPES,
    target: false,
    kinds: [ACTION_KIND_ADD_REGION, ACTION_KIND_CHANGE, ACTION_KIND_MESSAGE],
    verb: "SCARMARK.Action.verbPlaced",
    announces: true,
    secret: true,
  },
  [ACTION_TRIGGER_TAKEN]: {
    label: "SCARMARK.Action.triggerTaken",
    requires: null,
    documents: ["Item"],
    types: DROP_ITEM_TYPES,
    target: false,
    removeTarget: "self",
    kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_TEST, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO],
    verb: "SCARMARK.Action.verbTaken",
    announces: true,
  },
  [ACTION_TRIGGER_GOES_OFF]: {
    label: "SCARMARK.Action.triggerGoesOff",
    requires: null,
    documents: ["Item", "Actor"],
    row: true,
    retired: true,
    target: false,
    removeTarget: "self",
    kinds: [ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO],
    verb: null,
    plain: true,
    announces: false,
  },
  ...Object.fromEntries(TRAP_SLOTS.map(slot => [slot, { ...TRAP_RESULT_TRIGGER, label: `SCARMARK.Action.trapResult.${slot}` }])),
  [ACTION_TRIGGER_DESTROYED]: {
    label: "SCARMARK.Action.triggerDestroyed",
    verbFemale: "SCARMARK.Action.verbDestroyedF",
    requires: null,
    documents: ["Item"],
    types: ["gear"],
    target: false,
    removeTarget: "self",
    kinds: [ACTION_KIND_DESTROY, ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_REMOVE, ACTION_KIND_TEST, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO],
    verb: "SCARMARK.Action.verbDestroyed",
    announces: false,
  },
  [ACTION_TRIGGER_OUTCOME]: { label: "SCARMARK.Action.triggerOutcome", requires: null, chained: true, verb: null, announces: false }
};

/** What a card says happened, after the verb (lang keys; the values are the target, the effect or the message). */
export const ACTION_RESULTS = {
  added: "SCARMARK.Action.resultAdded",
  addedMany: "SCARMARK.Action.resultAddedMany",
  immediate: "SCARMARK.Action.resultImmediate",
  removed: "SCARMARK.Action.resultRemoved",
  altered: "SCARMARK.Action.resultAltered",
  repaired: "SCARMARK.Action.resultRepaired",
  message: "SCARMARK.Action.resultMessage",
  injured: "SCARMARK.Action.resultInjured",
  table: "SCARMARK.Action.resultTable",
  regionPlaced: "SCARMARK.Action.resultRegionPlaced"
};

/** The icon of an effect that has none of its own (a new effect, the effect sheet, the Add menu). */
export const EFFECT_DEFAULT_IMG = "icons/svg/aura.svg";

/** The test an on-hit effect (a poison on a blade) asks of the target when it does not name one (same format as the tests of the Actions panel). */
export const ON_HIT_DEFAULT_TEST = "skill:Vitality";
/** The kinds of item whose effects can fire when the item wounds (weapons; missiles later). The "hit" trigger is offered on the same types. */
export const ON_HIT_ITEM_TYPES = ["weapon"];

/** The change types of a character effect (Foundry's own), in the order the effect sheet lists them. "override" is shown as "set". */
export const CHARACTER_CHANGE_TYPES = ["add", "multiply", "upgrade", "downgrade", "override"];
/** The change types of an immediate effect and of an item effect: add (+=X), multiply (*=X) and set (=X). */
export const SIMPLE_CHANGE_TYPES = ["add", "multiply", "override"];
/** The units of an effect's duration the sheet offers: the world-time ones (config/time.mjs UNIT_SECONDS) and the combat ones. */
export const DURATION_UNITS = ["seconds", "minutes", "hours", "days", "weeks", "rounds", "turns"];
