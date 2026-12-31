/**
 * Data model of the "gear" item type (generic equipment, consumables, runes). Owns the stored fields and the derived totalWeight / totalValue.
 */
import { itemTotals, itemModsOf, gearEffective } from "../rules/index.mjs";
import { migrateTrapSettings } from "../rules/index.mjs";
import { quantityField, weightField, valueField, carriedField, containerField, artifactField, actionsField, textField, htmlField, trapFields, partsField, partDataField, tagsField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "gear" Item type. Deliberately minimal - generic
 * equipment/possessions for the Gear tab. Weapons, missiles and armor have
 * their own, more complex item types.
 */
export default class ScarmarkGearData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      weight: weightField(),
      value: valueField(),
      quantity: quantityField(),
      description: htmlField(),
      notes: textField(),
      carried: carriedField(),
      container: containerField(),
      // A consumable (potion, scroll, ...): shows a Consume button on the actor's
      // Gear/Containers tabs that copies this item's Active Effects onto the actor
      // and spends one unit. Its effect(s) should have "Apply to Actor" OFF so they
      // only take hold on consumption (see _consumeItem on the actor sheet).
      consumable: new fields.BooleanField({ required: true, initial: false }),
      // A usable item (razor, ...): shows a Use button on the actor's Gear tab; using it sets off its actions that say "when used" (helpers/item-actions.mjs).
      usable: new fields.BooleanField({ required: true, initial: false }),
      // How many uses ONE item of a usable stack has left; -1 = unlimited (a whetstone). Using it spends one use, but only when the use did something (rules/uses.mjs spendsOnUse); the last use leaves the item with 0 uses and unticks Usable (it is not deleted). Using one item of a stack of several splits it off (rules/uses.mjs afterUse, helpers/item-uses.mjs spendUse). Replaces the old checkbox `usedUp` (see migrateData).
      uses: new fields.NumberField({ required: true, integer: true, min: -1, initial: -1 }),
      // Toxicity of a consumable: consuming it lowers the Vitality skill by this many points
      // for as long as its effect lasts (alcohol, potions, ...; TOXICITY_SKILL in config/items.mjs). 0 = no Vitality cost.
      toxicity: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      // When true, the item is a magic Rune: it lists under a dedicated "Runes"
      // section on the Character sheet (between Missiles and Armor) instead of
      // general Gear. Uses the owner's Spirit Capacity instead of item charges.
      rune: new fields.BooleanField({ required: true, initial: false }),
      artifact: artifactField(),
      actions: actionsField(),
      parts: partsField(),
      partData: partDataField(),
      tags: tagsField(),
      // A trap (since 1.4.0): dragged from the inventory onto the map it becomes a trap actor with these settings (config/traps.mjs, helpers/trap-actors.mjs); picked up again it is this item once more.
      isTrap: new fields.BooleanField({ required: true, initial: false }),
      trap: new fields.SchemaField(trapFields())
    };
  }

  /**
   * The old checkbox `usedUp` ("One-use only") becomes `uses`: ticked = 1 use, not ticked = unlimited. Items saved in a world or a compendium before keep working; the old field is dropped the next time they are saved.
   * @override
   */
  static migrateData(source) {
    if ("usedUp" in source) {
      if (source.uses === undefined) source.uses = source.usedUp === true ? 1 : -1;
      delete source.usedUp;
    }
    migrateTrapSettings(source.trap);
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    // The weight and value of one unit with the effects on this item (rules/item-mods.mjs); the totals are what the Actor's Load and Gear totals sum (rules/inventory.mjs gearSummary).
    this.effective = gearEffective(this, itemModsOf(this.parent?.effects));
    Object.assign(this, itemTotals(this.effective.weight, this.effective.value, this.quantity));
  }
}
