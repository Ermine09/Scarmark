/**
 * Data model of the "character" actor type (a player character). Owns the character-only fields; the attribute and resource schema, the migration, the mods and the derived chain come from ScarmarkActorData (base-actor-schema.mjs).
 */
import { CHARACTER_ATTRIBUTE_KEYS, MONTHS, PERSONALITIES, GENDERS } from "../config/index.mjs";
import { ScarmarkActorData } from "./base-actor-schema.mjs";
import { textField, htmlField } from "./shared-fields.mjs";

const fields = foundry.data.fields;

/**
 * Data model for the "character" Actor type.
 * Shares its attribute/resource schema with "creature" (see base-actor-schema.mjs)
 * but adds the fields unique to player characters: Presence, date of birth +
 * Zodiac Sign (internal key `sunsign`), Birthplace, Personality, Race and the
 * Journal notes field.
 */
export default class ScarmarkCharacterData extends ScarmarkActorData {

  static attributeKeys = CHARACTER_ATTRIBUTE_KEYS;

  static defineSchema() {
    const schema = this.baseSchema();

    schema.race = textField();
    schema.dob = new fields.SchemaField({
      month: textField({ choices: Object.keys(MONTHS) }),
      day: textField(),
      year: textField()
    });
    schema.birthplace = textField();
    schema.personality = textField({ choices: ["", ...Object.keys(PERSONALITIES)] });
    // "" = not chosen (written as male where a text has two forms), else one of GENDERS.
    schema.gender = textField({ choices: ["", ...GENDERS] });
    schema.specialization = textField();
    schema.journal = htmlField();

    return schema;
  }

  /** @override */
  prepareDerivedData() {
    // Sunsign first: applyDerivedCombat's skill-ESL pass reads it for the
    // per-skill sunsign bonus.
    this.sunsign = MONTHS[this.dob.month]?.sunsign ?? "";
    super.prepareDerivedData();
  }
}
