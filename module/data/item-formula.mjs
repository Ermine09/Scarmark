/**
 * Data model of the "formula" item type (a blueprint, a recipe: which ingredients make which item). Owns the stored fields; the workbench reads them (config/crafting.mjs).
 */
import { FORMULA_TIERS, FORMULA_TIER_DEFAULT, FORMULA_DIFFICULTY, CRAFT_ELEMENTS } from "../config/index.mjs";
import { textField, htmlField, partDataField } from "./shared-fields.mjs";
const fields = foundry.data.fields;

/** Data model for the "formula" Item type. */
export default class ScarmarkFormulaData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      tier: new fields.StringField({ required: true, initial: FORMULA_TIER_DEFAULT, choices: Object.keys(FORMULA_TIERS) }),
      // What goes in: {id, tag (a tag of rules/tags.mjs), item (the name of one particular item, optional: with it only an item of that name counts, and the tag, when there is one, must fit too), quantity}. Without `item` any item with the tag counts, whatever its name. The quantity of a row that asks for a measured substance is in kg (rules/tags.mjs isMeasuredRow).
      ingredients: new fields.ArrayField(new fields.SchemaField({
        id: textField(),
        tag: textField(),
        item: textField(),
        quantity: new fields.NumberField({ required: true, integer: false, initial: 1, min: 0.001 })
      }), { required: true, initial: [] }),
      // Tools: what must be on the bench but is never spent. {id, tag, bonus, required}: a tool with `required` is needed (without it the formula is not covered); any tool present adds its bonus (or penalty) to the target of the craft test (only a tier that rolls a skill).
      tools: new fields.ArrayField(new fields.SchemaField({
        id: textField(),
        tag: textField(),
        item: textField(),
        bonus: new fields.NumberField({ required: true, integer: true, initial: 0, ...FORMULA_DIFFICULTY }),
        required: new fields.BooleanField({ required: true, initial: false })
      }), { required: true, initial: [] }),
      // Elements: what must be at hand but is no item (a fire, water, config CRAFT_ELEMENTS). {id, tag}: the player ticks the elements at the workbench, the chat card says what was claimed.
      atHand: new fields.ArrayField(new fields.SchemaField({
        id: textField(),
        tag: new fields.StringField({ required: true, initial: "fire", choices: Object.keys(CRAFT_ELEMENTS) })
      }), { required: true, initial: [] }),
      // What comes out: its name, how many, the uuid it was copied from, and the data of the item kept apart (`resultData`, as the parts of a gear item keep theirs). Without data the result is a blank gear item of this name.
      result: new fields.SchemaField({
        name: textField(),
        quantity: new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 }),
        source: textField()
      }),
      resultData: partDataField(),
      // The lowest skill (the target of the skill test) that may try it, and the bonus or penalty of the test; both only for a tier that rolls a skill.
      minSkill: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      difficulty: new fields.NumberField({ required: true, integer: true, initial: 0, ...FORMULA_DIFFICULTY }),
      notes: textField(),
      description: htmlField()
    };
  }
}
