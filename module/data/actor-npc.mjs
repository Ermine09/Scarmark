/**
 * Data model of the "npc" actor type (a stripped-down character). Owns the npc fields; the attribute and resource schema, the migration, the mods and the derived chain come from ScarmarkActorData (base-actor-schema.mjs).
 */
import { CHARACTER_ATTRIBUTE_KEYS, GENDERS } from "../config/index.mjs";
import { ScarmarkActorData } from "./base-actor-schema.mjs";
import { textField } from "./shared-fields.mjs";
import { patrolField } from "./patrol-schema.mjs";

/**
 * Data model for the "npc" Actor type - a stripped-down player Character for
 * generic NPCs (Infantry, Guardsman, ...). Same attribute/resource schema as
 * "character" (all 9 attributes, incl. Presence) plus Race, but WITHOUT the
 * personal-history fields: no date of birth / Zodiac Sign, no Birthplace, no
 * Personality and no Journal. It has a gender (since 1.4.0), as a character. With no Sunsign, applyDerivedCombat's per-skill sunsign bonus is
 * simply 0 (system.sunsign stays undefined - handled the same way as creature).
 */
export default class ScarmarkNpcData extends ScarmarkActorData {

  static attributeKeys = CHARACTER_ATTRIBUTE_KEYS;

  static defineSchema() {
    const schema = this.baseSchema();

    schema.race = textField();
    // Free-text background and specializations (roleplay and GM ruling, no mechanics).
    schema.specialization = textField();
    // "" = not chosen (written as male where a text has two forms), else one of GENDERS (since 1.4.0).
    schema.gender = textField({ choices: ["", ...GENDERS] });
    schema.patrol = patrolField();

    return schema;
  }
}
