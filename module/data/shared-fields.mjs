/**
 * Schema field builders shared by several data models: blank text and HTML, quantity, weight, value, carried, container, artifact, the Zodiac Sign bonuses, the skill attributes and the per-aspect (B/E/P/F) block. Each call returns a new field; tests/schema.test.mjs proves every schema is unchanged. The field ORDER inside a schema stays with each model (it differs between models and is part of the stored shape).
 */
import { ATTRIBUTES, SUNSIGNS, ARTIFACT_CLASS_MIN, ARTIFACT_CLASS_MAX, SUNSIGN_BONUS_INITIAL, DAMAGE_ASPECTS, ACTION_DEFAULTS, ACTION_NUMBER_RANGES } from "../config/index.mjs";
const fields = foundry.data.fields;

/** A plain text that may be blank (names, notes); `options` adds e.g. the choices. */
export const textField = (options = {}) => new fields.StringField({ required: true, initial: "", blank: true, ...options });

/** A rich text (HTML) that may be blank: descriptions. */
export const htmlField = () => new fields.HTMLField({ required: true, initial: "", blank: true });

/** Number of units (items that stack: gear, weapons, missiles, armor, containers). */
export const quantityField = () => new fields.NumberField({ required: true, integer: true, initial: 1, min: 0 });

/** Weight per unit, in the stored weight unit. */
export const weightField = () => new fields.NumberField({ required: true, initial: 0, min: 0 });

/** Value per unit. */
export const valueField = () => new fields.NumberField({ required: true, initial: 0, min: 0 });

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
 * A list of actions: "when <when> do <kind> on <on>" ({ id, name, disabled, kind, test, alteration, message, effect, macro, rollTable, injuryName, woundLevel, heavyBleeding, vital, injuryNotes, on, targetItem, when, source, sourceId }). Put it on ANY data model (item, actor or region behavior) as `actions: actionsField()`; the Actions panel (sheets/actions/action-panel.mjs) edits it wherever the field lives. `name` is a label for the list and `disabled` switches the action off. `when` is a trigger and `on` a target (config/actions.mjs ACTION_TRIGGERS and ACTION_TARGETS). `kind` says what the action does and which stored field holds it (config/actions.mjs ACTION_KINDS): "effect" (add an effect: `effect` is the id of an Active Effect of the document or the uuid of a library effect), "remove" (take the library effect `effect` off the target), "test" (roll `test`, "skill:<name>" or "attribute:<key>"), "alter" (`targetItem` is the kind of item, weapon or armor, and `alteration` the uuid of an entry of its alteration compendium), "message" (post `message` to the chat), "injury" (put an Injury item on the target: `injuryName`, `woundLevel`, `heavyBleeding`, `vital`, `injuryNotes`), "table" (roll once on the RollTable whose compendium uuid is `rollTable`) or "macro" (run the macro `macro`). An action of no kind adds an effect (the first actions had no kind).
 */
export const actionsField = () => new fields.ArrayField(
  // The fields come from ACTION_DEFAULTS (config/actions.mjs): a flag is a BooleanField, a number a whole NumberField (with the range of ACTION_NUMBER_RANGES), everything else a text that may be blank.
  new fields.SchemaField(Object.fromEntries(Object.entries(ACTION_DEFAULTS).map(([key, initial]) => [
    key,
    typeof initial === "boolean"
      ? new fields.BooleanField({ required: true, initial })
      : typeof initial === "number"
        ? new fields.NumberField({ required: true, integer: true, initial, ...ACTION_NUMBER_RANGES[key] })
        : new fields.StringField({ required: true, initial, blank: true })
  ]))),
  // A function, so two documents of one type never share the same default array.
  { required: true, initial: () => [] }
);
