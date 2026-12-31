/**
 * Data model of the "armor" item type (a worn piece). Owns the stored fields, the migration of the old location sets to coverage entries and the derived totalWeight / totalValue.
 */
import { itemTotals, legacyCoverage, splitBothSides, itemModsOf, armorEffective } from "../rules/index.mjs";
import { stackFields, aspectFields, actionsField, textField } from "./shared-fields.mjs";
import { ARMOR_LAYER_MAX, LOCATION_SIDES, QUALITY_INITIAL } from "../config/index.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "armor" Item type: a worn armor piece. It carries the
 * per-aspect protection (B/E/P/F) and the set of hit locations it covers
 * (referenced by Armor Location type and side). On a strike, the Combat tab
 * (helpers/combat/armor.mjs) finds the armor pieces covering the struck location
 * and sums their protection for the relevant aspect (rules/combat.mjs protectionSum).
 *
 * No Material field: protection is entered directly as B/E/P/F, so material is
 * redundant here, and Squeeze/Tear resolve as Blunt/Edge without needing it.
 * No Size / Source / Artifact per the Scarmark armor design.
 */
export default class ScarmarkArmorData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      ...stackFields(),

      // Whether the owner has the piece on (since 1.4.7). Only a worn piece protects, wears and lets its effects act
      // (rules/armor-worn.mjs). True by default, so armor saved before stays on; a piece that arrives on an actor
      // later starts off (foundry/item-hooks.mjs). Natural armor is always on.
      worn: new fields.BooleanField({ required: true, initial: true }),

      // Armor Durability (DUR; formerly AQ, the field stays `quality`): what a location that never
      // wore has. A hit that wears the piece adds 1 to the `wear` of the struck location only
      // (rules/armor-wear.mjs); at 0 the piece no longer protects there. -1 (QUALITY_PERMANENT) means "permanent /
      // never decays" (Natural Armor). Not the weapon DUR: that one lives on the weapon item.
      quality: new fields.NumberField({ required: true, integer: true, initial: QUALITY_INITIAL }),

      // The durability the piece started with, shown next to the current one (5/10). Edited
      // by hand (the compendium items carry it). 0 = not set.
      originalQuality: new fields.NumberField({ required: true, integer: true, initial: 0 }),

      // Layering order, what each number is for: config/items.mjs ARMOR_LAYER_MAX. What may
      // be worn together and what a hit wears: rules/armor-layers.mjs. Armor saved before
      // 1.4.17 was moved to this order by a one-shot script (retired).
      layer: new fields.NumberField({ required: true, integer: true, initial: 1, min: 0, max: ARMOR_LAYER_MAX }),

      // A part of the body (a hide, scales): always on, never taken off and never in the way of
      // worn armor. A natural piece with a durability wears and is restored by hand.
      natural: new fields.BooleanField({ required: true, initial: false }),

      // A rigid helm: the bigger Stun Test bonus when it covers the head.
      rigid: new fields.BooleanField({ required: true, initial: false }),

      // Fire does not wear it.
      fireproof: new fields.BooleanField({ required: true, initial: false }),

      // Per-aspect protection.
      protection: aspectFields(() => new fields.NumberField({ required: true, integer: true, initial: 0 })),

      // Hit locations this piece covers: one entry per covered location type.
      // side "" covers both sides of a type that has sides (and a location with no
      // known side); "left" or "right" covers only that side. `wear`: the durability this
      // location has lost; it has `quality` - `wear` left.
      coverage: new fields.ArrayField(new fields.SchemaField({
        type: new fields.StringField({ required: true, blank: false }),
        side: textField({ choices: ["", ...LOCATION_SIDES] }),
        wear: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }), { initial: [] }),

      notes: textField(),
      actions: actionsField()
    };
  }

  /**
   * Armor made before the coverage entries stored its locations as a set of keys
   * (system.locations, "arm" for both sides, "leftArm" for one) and a map of
   * conditions (system.locationConditions). Turn them into coverage entries when
   * the data loads. Armor that covers both sides of a type that has sides (an entry
   * with side "") gets a left and a right entry instead (the macro that wrote it back,
   * a one-shot macro, retired, since 1.2.3).
   * The per-location `condition` of 1.0.58 is dropped (the wear of a location is counted since 1.2.3, in `wear`).
   * @override
   */
  static migrateData(source) {
    if (!Array.isArray(source.coverage) && (source.locations || source.locationConditions)) {
      source.coverage = legacyCoverage(source.locations);
    }
    if (Array.isArray(source.coverage)) source.coverage = splitBothSides(source.coverage);
    delete source.locations;
    delete source.locationConditions;
    // 1.4.16 had a layer 6 over everything; it is the outer layer now.
    if (source.layer > ARMOR_LAYER_MAX) source.layer = ARMOR_LAYER_MAX;
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    // The protection, durability, weight and value as combat and the load see them: the stored values plus the modifiers of the effects on this item (rules/item-mods.mjs). The stored fields stay as they are, so the sheet inputs never write a modifier back.
    this.effective = armorEffective(this, itemModsOf(this.parent?.effects));
    // weight/value are per-unit; these feed the Actor's Load and Gear totals (rules/inventory.mjs gearSummary).
    Object.assign(this, itemTotals(this.effective.weight, this.effective.value, this.quantity));
  }
}
