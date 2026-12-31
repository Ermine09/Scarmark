/**
 * Data model of the "potion" item type (docs/POTIONS.md): a potion, salve, poison, narcotic, drink or pyrotechnic. It is a stack like gear (weight, value, quantity, carried, in a container). What it does is its effects: each Active Effect of the potion is a line for one target (flags.potionTarget), and `targets` says which targets the potion can be used on. The use itself (the dialogs, the duplicate question, the dose spent) is helpers/potion.mjs.
 */
import { POTION_KINDS, POTION_KIND_DEFAULT, POTION_TARGET_KEYS, INJURY_CAUSES, MIN_WOUND_LEVEL, MAX_WOUND_LEVEL } from "../config/index.mjs";
import { itemTotals, itemModsOf, gearEffective } from "../rules/index.mjs";
import { stackFields, textField, htmlField, tagsField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

export default class ScarmarkPotionData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      ...stackFields(),
      description: htmlField(),
      notes: textField(),
      // Always true: the toxicity effect asks for system.consumable (rules/toxicity.mjs).
      consumable: new fields.BooleanField({ required: true, initial: true }),
      // What it is: a potion, poison, narcotic, drink or pyrotechnic (the categories of the guide). A label only.
      kind: new fields.StringField({ required: true, initial: POTION_KIND_DEFAULT, choices: Object.keys(POTION_KINDS) }),
      // Consuming it lowers the Vitality skill by this many points for as long as its toxicity effect lasts (rules/toxicity.mjs); the effect is made on the potion like the one of a consumable, and applies only to a creature. Two doses lower it twice.
      toxicity: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      // What it can be used on: one tick per target (config/potions.mjs POTION_TARGETS). The lines of each target are the potion's effects that carry that target.
      targets: new fields.SchemaField(Object.fromEntries(POTION_TARGET_KEYS.map(key => [key, new fields.BooleanField({ required: true, initial: key === "creature" })]))),
      // The wounds a potion for a wound can be used on: the causes (none ticked: any) and the Wound Levels from-to.
      woundCauses: new fields.ArrayField(new fields.StringField({ required: true, blank: false, choices: Object.keys(INJURY_CAUSES) }), { required: true, initial: () => [] }),
      woundMinLevel: new fields.NumberField({ required: true, integer: true, initial: MIN_WOUND_LEVEL, min: MIN_WOUND_LEVEL, max: MAX_WOUND_LEVEL }),
      woundMaxLevel: new fields.NumberField({ required: true, integer: true, initial: MAX_WOUND_LEVEL, min: MIN_WOUND_LEVEL, max: MAX_WOUND_LEVEL }),
      // Said in the chat when the potion is used on a person (until the creatures are told apart): what it does to a person that the lines do not say.
      personNote: textField(),
      tags: tagsField()
    };
  }

  /** @override A potion had a list of actions until 2026-12-11; what it does is its lines now, so the old list is dropped. */
  static migrateData(source) {
    delete source.actions;
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    // The weight and value of one unit with the effects on this item (rules/item-mods.mjs); the totals are what the Load and the Gear totals sum.
    this.effective = gearEffective(this, itemModsOf(this.parent?.effects));
    Object.assign(this, itemTotals(this.effective.weight, this.effective.value, this.quantity));
  }
}
