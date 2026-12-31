/**
 * Data model of the "injury" item type (one wound). Owns the stored fields and the derived severityKey / daysLeft; the actor's applyDerivedCombat sums the Wound Levels.
 */
import { VITAL_STATES, INJURY_CAUSES, LOCATION_SIDES, HEAL_MODES } from "../config/index.mjs";
import { severityKey, healDaysLeft, itemModsOf, injuryEffective, woundRuleMods, mergeMods, stripHtml } from "../rules/index.mjs";
import { textField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "injury" Item type: a single wound. Kept lean: Severity is
 * DERIVED from Wound Level rather than stored, so there is only one number to fill in.
 * Where it is (`bodyPart`, `side`) and what made it (`aspect`) are fields; a wound's name
 * is made from its place until somebody writes it by hand (foundry/injury-hooks.mjs).
 *
 * Wound Level feeds the actor's WL total, which lowers Condition (Endurance - WL).
 * A wound heals by time (rules/healing.mjs): healDays is the one number, the Wound
 * Level follows it downwards. Heavy Bleeding adds a temporary Wound Level every 5th
 * combat round (bleedWl) until a bandage stops it; those levels then are gone.
 * `vital` marks a wound to a vital location (config VITAL_WOUNDS): "out" knocks the
 * victim out, "dying" leaves them dying until stabilised, "dead" is a beheading -
 * each forces Condition to 0 until it is cleared.
 */
export default class ScarmarkInjuryData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      // Wound Level. Severity is derived, one name per level (SEVERITY_BY_LEVEL).
      woundLevel: new fields.NumberField({ required: true, integer: true, initial: 1, min: 0 }),

      // When the wound was made, in world-time seconds: shown on the sheet as hh:mm dd.mm.yyyy and read by nothing else (it is kept in case the moment is needed later). null = a wound from before this field, or one that is not on a character.
      woundedAt: new fields.NumberField({ required: true, nullable: true, initial: null }),

      // Days left until healed. null = not set yet (an old wound): the days of a fresh wound of its level.
      healDays: new fields.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 0 }),
      // How it heals (config HEAL_MODES): "" = by the days above, "effect" = when its effect runs out, "special" = only by `healCondition`. Only the days mode counts days.
      healMode: textField({ choices: Object.keys(HEAL_MODES) }),
      // What heals it in the mode "special" (free text: "antidote", "a master healer").
      healCondition: textField(),
      // World time in seconds up to which the days have been counted; null = the count starts at the next change of the time.
      healStamp: new fields.NumberField({ required: true, nullable: true, initial: null }),
      // Wound Levels heavy bleeding has added in combat rounds, beside the one it gives at once (rules/healing.mjs activeBleedWl); they lower Condition only and count only while it bleeds.
      bleedWl: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // It was Devastating once: when it has healed, the GM is asked about the permanent consequence.
      devastating: new fields.BooleanField({ required: true, initial: false }),
      // The treatment: one attempt per wound; one leech per wound; an arrowhead still in it.
      treated: new fields.BooleanField({ required: true, initial: false }),
      leeched: new fields.BooleanField({ required: true, initial: false }),
      arrowhead: new fields.BooleanField({ required: true, initial: false }),

      // Only Heavy Bleeding is tracked mechanically (light bleeding = a bandage
      // after combat, handled narratively).
      heavyBleeding: new fields.BooleanField({ required: true, initial: false }),

      // Vital wound (set by combat automation, cleared by a stabilisation, by healing or by the GM).
      vital: textField({ choices: ["", ...Object.keys(VITAL_STATES)] }),

      // What kind of wound it is, for the treatment: the damage aspect, the location type that was struck, and whether the limb was severed. "" on a wound made by hand.
      aspect: textField({ choices: ["", ...Object.keys(INJURY_CAUSES)] }),
      bodyPart: textField(),
      // The side of that location ("left", "right"), "" for a location without sides or an unknown one.
      side: textField({ choices: ["", ...LOCATION_SIDES] }),
      severed: new fields.BooleanField({ required: true, initial: false }),

      // How a disease spreads (the field "Nákaza"): free text, shown for the kind disease and wherever it is filled in.
      contagion: textField(),
      // What a disease does to the one who has it (the field "Příznaky"): shown for the kind disease and wherever it is filled in; the notes stay for anything else.
      symptoms: textField(),

      notes: textField()
    };
  }

  /** @override A wound had a list of actions until 2026-12-12; it does nothing by itself, so the old list is dropped when the item loads. */
  static migrateData(source) {
    delete source.actions;
    // The notes are plain text; the library injuries once held HTML (<p>), which showed as tags in the field.
    if (typeof source.notes === "string" && /<\/?[a-z][^>]*>/i.test(source.notes)) source.notes = stripHtml(source.notes, { blocks: true });
    // A disease kept its symptoms in the notes until 2026-12-12; they move to their own field and the notes are left empty. Only a source without the field moves (an old item; the sheet always sends the field, templates/item/injury/body.hbs).
    if (source.aspect === "disease" && source.symptoms === undefined && source.notes) {
      source.symptoms = source.notes;
      source.notes = "";
    }
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    this.severityKey = severityKey(this.woundLevel);
    this.daysLeft = healDaysLeft(this);
    // The Wound Level and Heavy Bleeding with the effects on this injury (a wound effect, rules/item-mods.mjs): the actor's Wound Level and bleeding count read these.
    // ... and the wound rules of the character's own effects for this cause (system.mods.wound.<cause>.<stat>), also the ones that pass from a trait.
    const owner = this.parent?.parent;
    const ownerEffects = owner?.documentName === "Actor" ? [...(owner.allApplicableEffects?.() ?? owner.effects ?? [])] : [];
    this.effective = injuryEffective(this, mergeMods(itemModsOf(this.parent?.effects), woundRuleMods(ownerEffects, this.aspect)));
  }
}
