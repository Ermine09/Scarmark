/**
 * Data model of the "container" ACTOR type (a loot chest). Owns its stored fields (maxCapacity, movable, description, the trap) and the gearSummary it shows; the weights come from rules/inventory.mjs.
 */
import { CONTAINER_CAPACITY_INITIAL } from "../config/index.mjs";
import { computeGearSummary } from "./base-actor-schema.mjs";
import { migrateTrapSettings } from "../rules/index.mjs";
import { trapFields, htmlField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "container" ACTOR type - a loot chest / stash / merchant
 * inventory. Deliberately stat-less: it only holds items and a Max Capacity the
 * GM sets by hand. Its single Contents tab reuses the Character Gear tab layout.
 * (Separate from the "container" ITEM type, which is an on-actor sub-container.)
 */
export default class ScarmarkContainerActorData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      // Free capacity number the GM adjusts at will (weight units).
      maxCapacity: new fields.NumberField({ required: true, initial: CONTAINER_CAPACITY_INITIAL, min: 0 }),
      // Whether a player who can open it may take the whole chest into their inventory (a container item holding what it held, helpers/chests.mjs).
      movable: new fields.BooleanField({ required: true, initial: false }),
      description: htmlField(),
      // A rigged container: it has a trap on it (config/traps.mjs), edited by the GM on the Trap tab, which shows only while this is ticked.
      isTrap: new fields.BooleanField({ required: true, initial: false }),
      trap: new fields.SchemaField(trapFields())
    };
  }

  /** @override */
  static migrateData(source) {
    migrateTrapSettings(source.trap);
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    // Same per-category weight totals the Gear tab shows; capacity = Max Capacity.
    this.gearSummary = { ...computeGearSummary(this.parent), capacity: this.maxCapacity };
  }
}
