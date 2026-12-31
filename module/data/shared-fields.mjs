/**
 * Schema field builders shared by several data models: blank text and HTML, quantity, weight, value, carried, container, artifact, the Zodiac Sign bonuses, the skill attributes and the per-aspect (B/E/P/F) block. Each call returns a new field; tests/schema.test.mjs proves every schema is unchanged. The field ORDER inside a schema stays with each model (it differs between models and is part of the stored shape).
 */
import { ATTRIBUTES, SUNSIGNS, ARTIFACT_CLASS_MIN, ARTIFACT_CLASS_MAX, SUNSIGN_BONUS_INITIAL, DAMAGE_ASPECTS, REGION_WHEN, REGION_WHO, REGION_FREQUENCY, ACTION_DEFAULTS, ACTION_NUMBER_RANGES, ACTION_CHANGE_FIELDS, TRAP_SHAPES, TRAP_SIZE, TRAP_AFTER, TRAP_AFTER_STAYS, TRAP_DIFFICULTY, TRAP_TIER, TRAP_KINDS, TRAP_KIND_TRAP, TRAP_WHEN, TRAP_STEPS, TRAP_LEVELS, TRAP_THEN, TRAP_RESULT_DEFAULTS, trapSlot } from "../config/index.mjs";
import { wholeValue } from "../rules/measured.mjs";
const fields = foundry.data.fields;

/** A number that is always a whole number, rounded DOWN (never the rounding of a plain integer field): the value of an item. Anything that is typed, imported or worked out with a decimal is cut at once when the data is cleaned. */
class WholeNumberField extends fields.NumberField {
  /** @override */
  _cleanType(value, options) {
    const cleaned = super._cleanType(value, options);
    return typeof cleaned === "number" && Number.isFinite(cleaned) ? wholeValue(cleaned) : cleaned;
  }
}

/** A plain text that may be blank (names, notes); `options` adds e.g. the choices. */
export const textField = (options = {}) => new fields.StringField({ required: true, initial: "", blank: true, ...options });

/** A rich text (HTML) that may be blank: descriptions. */
export const htmlField = () => new fields.HTMLField({ required: true, initial: "", blank: true });

/** Number of units (gear, weapons, missiles and armor stack, config/items.mjs STACK_TYPES; a container has a quantity too, but does not stack). */
export const quantityField = () => new fields.NumberField({ required: true, integer: true, initial: 1, min: 0 });

/** Weight per unit, in the stored weight unit. */
export const weightField = () => new fields.NumberField({ required: true, initial: 0, min: 0 });

/** Value per unit: a whole number, a decimal is rounded down (docs/TAGS.md, "Value and weight of the parts"). */
export const valueField = () => new WholeNumberField({ required: true, initial: 0, min: 0, integer: true });

/** Whether the owner carries the item. */
export const carriedField = () => new fields.BooleanField({ required: true, initial: true });

/** Id of the Container item this is stored in ("" = On Person / top level). */
export const containerField = () => textField();

/** The fields every storable item starts with, in this order: quantity, weight, value, carried, container (weapon, missile, armor; gear and the container item keep their own order). */
export const stackFields = () => ({ quantity: quantityField(), weight: weightField(), value: valueField(), carried: carriedField(), container: containerField() });

/** Artifact state of a weapon or gear item: active, attuned and the artifact Class (1-5). */
export const artifactField = () => new fields.SchemaField({
  active: new fields.BooleanField({ required: true, initial: false }),
  attuned: new fields.BooleanField({ required: true, initial: false }),
  class: new fields.NumberField({ required: true, integer: true, initial: ARTIFACT_CLASS_MIN, min: ARTIFACT_CLASS_MIN, max: ARTIFACT_CLASS_MAX })
});

/** The skills an actor has (since 1.2.0): by the key of a skill of the list (config/skills.mjs SKILLS), what is the actor's own: the level, the Faith Points and its notes. A key the list does not know is kept and not shown. */
export const actorSkillsField = () => new fields.TypedObjectField(new fields.SchemaField({
  level: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
  faithPoints: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
  notes: textField(),
  // The name of a language (config/skills.mjs LANGUAGE_KEY_PREFIX); unused by the other skills.
  label: textField()
}));

/** Zodiac Sign bonuses of a skill or psionic talent: a list of { sunsign, bonus }. */
export const sunsignBonusesField = () => new fields.ArrayField(
  new fields.SchemaField({
    sunsign: textField({ choices: [...Object.keys(SUNSIGNS), ""] }),
    bonus: new fields.NumberField({ required: true, integer: true, initial: SUNSIGN_BONUS_INITIAL })
  }),
  { required: true, initial: [] }
);

/**
 * A SchemaField with one number field per damage aspect (blunt, edged, piercing, fire; DAMAGE_ASPECTS order), e.g. the impact of a weapon or the protection of armor.
 *
 * @param {() => object} makeField builds the field of one aspect
 */
export const aspectFields = (makeField) => new fields.SchemaField(Object.fromEntries(Object.keys(DAMAGE_ASPECTS).map(aspect => [aspect, makeField()])));

/** One of the three attributes a skill or psionic talent is built on. */
export const skillAttributeField = (initial) => new fields.StringField({ required: true, initial, choices: Object.keys(ATTRIBUTES) });

/**
 * A list of actions: "when <when> do <kind> on <on>" ({ id, name, disabled, kind, test, alteration, message, messageForms, effect, macro, rollTable, injuryName, woundLevel, heavyBleeding, vital, injuryCause, injuryNotes, on, targetItem, when, source, sourceId }). Put it on ANY data model (item, actor or region behavior) as `actions: actionsField()`; the Actions panel (sheets/actions/action-panel.mjs) edits it wherever the field lives. `name` is a label for the list and `disabled` switches the action off. `when` is a trigger and `on` a target (config/actions.mjs ACTION_TRIGGERS and ACTION_TARGETS). `kind` says what the action does and which stored field holds it (config/actions.mjs ACTION_KINDS): "effect" (add an effect: `effect` is the id of an Active Effect of the document or the uuid of a library effect), "remove" (take the library effect `effect` off the target), "test" (roll `test`, "skill:<name>" or "attribute:<key>"), "alter" (`targetItem` is the kind of item, weapon or armor, and `alteration` the uuid of an entry of its alteration compendium), "message" (post `message` to the chat; with `messageForms` the text holds a male and a female form, "he|she", and the character's gender picks one), "injury" (put an Injury item on the target: `injuryName`, `woundLevel`, `heavyBleeding`, `vital`, `injuryCause` (a key of INJURY_CAUSES or ""), `injuryPlace`, `injuryNotes`, `healMode`, `healDays`, `healCondition`, `arrowhead`, `symptoms`, `contagion`), "table" (roll once on the RollTable whose compendium uuid is `rollTable`), "change" (the action holds the changes itself: `about`, `changes` [{ key, type, value }], config/actions.mjs ACTION_KIND_CHANGE) or "macro" (run the macro `macro`). An action of no kind adds an effect (the first actions had no kind).
 */
export const actionsField = () => new fields.ArrayField(
  // The fields come from ACTION_DEFAULTS (config/actions.mjs): a flag is a BooleanField, a number a whole NumberField (with the range of ACTION_NUMBER_RANGES), everything else a text that may be blank.
  new fields.SchemaField(Object.fromEntries(Object.entries(ACTION_DEFAULTS).map(([key, initial]) => [
    key,
    // The one list field, the change rows of a change action: { key, type, value } each (ACTION_CHANGE_FIELDS).
    Array.isArray(initial)
      ? new fields.ArrayField(new fields.SchemaField({
        key: new fields.StringField({ required: true, initial: ACTION_CHANGE_FIELDS.key, blank: true }),
        type: new fields.StringField({ required: true, initial: ACTION_CHANGE_FIELDS.type, blank: false }),
        value: new fields.NumberField({ required: true, initial: ACTION_CHANGE_FIELDS.value })
      }), { required: true, initial: () => [] })
      : typeof initial === "boolean"
      ? new fields.BooleanField({ required: true, initial })
      : typeof initial === "number"
        ? new fields.NumberField({ required: true, integer: true, initial, ...ACTION_NUMBER_RANGES[key] })
        : new fields.StringField({ required: true, initial, blank: true })
  ]))),
  // A function, so two documents of one type never share the same default array.
  { required: true, initial: () => [] }
);

/** The fields that say when, for whom, how often and whether it pauses the game, in this order: a region behavior of the system (stored on a region item and on the Foundry behavior). */
export const regionTriggerFields = () => ({
  when: new fields.StringField({ required: true, initial: "crossed", choices: Object.keys(REGION_WHEN) }),
  who: new fields.StringField({ required: true, initial: "everyone", choices: Object.keys(REGION_WHO) }),
  frequency: new fields.StringField({ required: true, initial: "always", choices: Object.keys(REGION_FREQUENCY) }),
  pause: new fields.BooleanField({ required: true, initial: false })
});

/** A bonus or penalty of a trap's test (config/traps.mjs TRAP_DIFFICULTY). */
const difficultyField = () => new fields.NumberField({ required: true, integer: true, initial: 0, ...TRAP_DIFFICULTY });

/** The spot test of a trap: the test ("" none, or "skill:<name>" / "attribute:<key>" as the test of an action) and its bonus or penalty. */
const trapTestField = () => new fields.SchemaField({ test: textField(), difficulty: difficultyField() });

/** What each result of each roll of a trap leads to and whether the character knows the trap afterwards (config/traps.mjs TRAP_RESULT_DEFAULTS); what a result says and does are the actions of its trigger. */
const trapResultsField = () => new fields.SchemaField(Object.fromEntries(TRAP_STEPS.flatMap(step => TRAP_LEVELS.map(level => {
  const slot = trapSlot(step, level);
  const { then, learn } = TRAP_RESULT_DEFAULTS[slot];
  return [slot, new fields.SchemaField({
    then: new fields.StringField({ required: true, initial: then, choices: TRAP_THEN[step] }),
    learn: new fields.BooleanField({ required: true, initial: learn })
  })];
}))));

/**
 * The one behavior of a trap (config/traps.mjs, docs/TRAPS.md): when it goes off (`when`, which also offers "inspected" and "pickedUp") and for whom (`who`), whether it pauses the game, the test that spots it (`notice`; empty is Perception) and its actions: what it says and does at each of the twelve results (config/traps.mjs TRAP_SLOTS). A trap has exactly one, stored as the only row of `behaviors` so the Actions panel keeps its path (`behaviors.<id>.actions`). The name, the "once" frequency, the spent flag and the notice and avoid messages of older traps are no longer stored (rules/trap-actors.mjs migrateTrapSettings).
 */
const trapBehaviorField = () => new fields.SchemaField({
  when: new fields.StringField({ required: true, initial: "crossed", choices: Object.keys(TRAP_WHEN) }),
  who: new fields.StringField({ required: true, initial: "everyone", choices: Object.keys(REGION_WHO) }),
  pause: new fields.BooleanField({ required: true, initial: false }),
  notice: trapTestField(),
  results: trapResultsField(),
  actions: actionsField()
});

/**
 * The settings of a trap, the same on the gear item that carries it (`system.trap`) and on the trap actor on the map (its `system`): the shape and size of its region (config/regions.mjs TRAP_SHAPES, TRAP_SIZE), what it does after it caught somebody (TRAP_AFTER), what it is (`kind`), the tier of each roll (`spotTier`, `tier` for avoiding, `disarmTier`), the tests and modifiers of the last two, and its one behavior (stored by id in an object, so it is changed at its own path: `behaviors.<id>.actions`).
 */
export const trapFields = () => ({
  shape: new fields.StringField({ required: true, initial: "circle", choices: Object.keys(TRAP_SHAPES) }),
  size: new fields.NumberField({ required: true, integer: true, initial: 1, ...TRAP_SIZE }),
  after: new fields.StringField({ required: true, initial: TRAP_AFTER_STAYS, choices: Object.keys(TRAP_AFTER) }),
  kind: new fields.StringField({ required: true, initial: TRAP_KIND_TRAP, choices: Object.keys(TRAP_KINDS) }),
  tier: new fields.NumberField({ required: true, integer: true, initial: 0, ...TRAP_TIER }),
  // How hard the disarm roll is (the avoid roll is `tier`'s); an older trap had one tier for both (rules/trap-actors.mjs migrateTrapSettings).
  disarmTier: new fields.NumberField({ required: true, integer: true, initial: 0, ...TRAP_TIER }),
  // It does nothing until this is unticked; set when it caught somebody and its `after` is "unarmed".
  unarmed: new fields.BooleanField({ required: true, initial: false }),
  // How hard the trap is to notice (0-5, Perception x (6 - spotTier)).
  spotTier: new fields.NumberField({ required: true, integer: true, initial: 0, ...TRAP_TIER }),
  disarmModifier: difficultyField(),
  avoidModifier: difficultyField(),
  // The test of the second roll (getting past the trap once it is noticed) and of the disarm roll: "attribute:<key>" or "skill:<name>"; empty is the default of the kind (config/traps.mjs).
  avoidTest: textField(),
  disarmTest: textField(),
  passable: new fields.BooleanField({ required: true, initial: true }),
  behaviors: new fields.TypedObjectField(trapBehaviorField())
});

/**
 * What an item falls into when it is destroyed: a list of parts ({id, name, type (the way: "Cut", "Break", "" for the plain one), quantity, source (the uuid it was copied from)}); the data of the item a part becomes is kept apart, by the id of the part (`partData`), so a form that saves the rows never loses it.
 */
export const partsField = () => new fields.ArrayField(new fields.SchemaField({
  id: textField(),
  name: textField(),
  type: textField(),
  quantity: new fields.NumberField({ required: true, integer: false, initial: 1, min: 0.001 }),
  source: textField()
}), { required: true, initial: [] });
/** What the item is made of or good for ("stick", "cord", "herb"), lower case: the crafting matches ingredients by these (rules/tags.mjs). */
export const tagsField = () => new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: [] });
export const partDataField = () => new fields.ObjectField({ required: true, initial: {} });
