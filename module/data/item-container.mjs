/**
 * Data model of the "container" ITEM type (a backpack, chest). Owns its stored fields and its own totalWeight / totalValue; the weight of the contents is summed where the contents are visible (rules/inventory.mjs).
 */
import { itemTotals, itemModsOf, gearEffective } from "../rules/index.mjs";
import { CONTAINER_CAPACITY_INITIAL } from "../config/index.mjs";
import { quantityField, weightField, valueField, carriedField, containerField, actionsField, textField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "container" Item type: a backpack, chest, etc. that stores
 * other items (weapon/missile/armor/gear). Containers use a FLAT model: stored
 * items stay in the actor's inventory and reference this container by id via
 * their own `system.container` field. This item just defines the container's
 * own weight/value and its Max Capacity (max stored weight).
 *
 * The container's loaded weight and capacity usage are computed where the
 * contents are visible (actor sheet / this item's Stored tab), since summing
 * siblings needs the parent actor.
 */
export default class ScarmarkContainerData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      quantity: quantityField(),
      weight: weightField(),
      value: valueField(),
      // Max stored weight this container can hold.
      maxCapacity: new fields.NumberField({ required: true, initial: CONTAINER_CAPACITY_INITIAL, min: 0 }),
      carried: carriedField(),
      // The container this container is stored in (a pouch in a backpack): the id of that item, "" when it lies on its own. The rule for how deep: rules/inventory.mjs canStoreInto.
      container: containerField(),
      notes: textField(),
      actions: actionsField()
    };
  }

  /** @override */
  prepareDerivedData() {
    // Own weight only (with the effects on the container); contents are summed on the actor side (flat model).
    this.effective = gearEffective(this, itemModsOf(this.parent?.effects));
    Object.assign(this, itemTotals(this.effective.weight, this.effective.value, this.quantity));
  }
}
