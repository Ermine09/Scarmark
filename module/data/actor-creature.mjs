/**
 * Data model of the "creature" actor type (monsters; the animal type extends it). Owns the creature-only fields; the attribute and resource schema, the migration, the mods and the derived chain come from ScarmarkActorData (base-actor-schema.mjs).
 */
import { CREATURE_ATTRIBUTE_KEYS } from "../config/index.mjs";
import { ScarmarkActorData } from "./base-actor-schema.mjs";
import { textField, htmlField } from "./shared-fields.mjs";
import { patrolField } from "./patrol-schema.mjs";

/**
 * Data model for the "creature" Actor type (NPCs/monsters).
 * Shares its attribute/resource schema with "character" but:
 * - has no Presence (8 attributes)
 * - has no Sunsign / date of birth / Race / Journal
 * - has "Species" (instead of Race) and a free-form "Special Abilities" field
 * With no Sunsign, applyDerivedCombat's per-skill sunsign bonus is simply 0.
 */
export default class ScarmarkCreatureData extends ScarmarkActorData {

  static attributeKeys = CREATURE_ATTRIBUTE_KEYS;

  static defineSchema() {
    const schema = this.baseSchema();

    schema.species = textField();
    schema.specialAbilities = htmlField();
    schema.patrol = patrolField();

    return schema;
  }
}
