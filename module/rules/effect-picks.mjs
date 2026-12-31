/** "Of your choice": the changes of an effect that name a skill or an attribute the player picks when an action puts the effect on a character (config/actions.mjs PICK_REF), and the effect once the pick is made. Pure; the dialog is helpers/effect-picks.mjs. */
import { PICK_REF, SKILL_MOD_KEY_PREFIX, ROLL_MOD_KEY_PREFIX, EFFECT_TARGET_CHARACTER, ITEM_MOD_STATS } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { effectFlags, changesOf } from "./effect-flags.mjs";

/** The change keys that hold the placeholder, per kind of pick, with the key each becomes for the reference picked (a skill key, an attribute key). The effect sheet offers them in this order. */
export const PICK_KEYS = {
  skill: { [`${SKILL_MOD_KEY_PREFIX}${PICK_REF}`]: (ref) => `${SKILL_MOD_KEY_PREFIX}${ref}`, [`${ROLL_MOD_KEY_PREFIX}skill.${PICK_REF}`]: (ref) => `${ROLL_MOD_KEY_PREFIX}skill.${ref}` },
  attribute: { [`system.attributes.${PICK_REF}.base`]: (ref) => `system.attributes.${ref}.base`, [`${ROLL_MOD_KEY_PREFIX}attribute.${PICK_REF}`]: (ref) => `${ROLL_MOD_KEY_PREFIX}attribute.${ref}` }
};

/** The changes of effect data (V14 system.changes, or the older top-level changes). */

/**
 * What the player must pick before the effect can go on a character: "skill", "attribute", both or neither.
 *
 * @param {object} data the effect data
 * @returns {("skill"|"attribute")[]}
 */
export function picksOf(data) {
  const keys = new Set(changesOf(data).map(change => change.key));
  return Object.keys(PICK_KEYS).filter(kind => Object.keys(PICK_KEYS[kind]).some(key => keys.has(key)));
}

/**
 * The effect data with every placeholder key replaced by the key of what was picked. A kind with nothing picked keeps its placeholder (that change does nothing). Returns a new object.
 *
 * @param {object} data the effect data
 * @param {{skill?: string, attribute?: string}} picked the skill key and the attribute key picked
 */
export function withPicks(data, picked) {
  const result = structuredClone(data);
  const resolve = (change) => {
    for (const [kind, keys] of Object.entries(PICK_KEYS)) {
      if (picked[kind] && keys[change.key]) return { ...change, key: keys[change.key](picked[kind]) };
    }
    return change;
  };
  if (result.system?.changes) result.system.changes = result.system.changes.map(resolve);
  else if (result.changes) result.changes = result.changes.map(resolve);
  return result;
}

/**
 * The kind of item an effect is about, when it is not the character (gear, weapon, armor, wound): such an effect put on a character goes on one of the character's items of that kind, which the player picks. Null for a character effect, and for an effect that never chose (an older one).
 *
 * @param {object} data the effect data
 * @returns {string|null}
 */
export function itemKindOf(data) {
  const type = effectFlags(data)[FLAGS.effectType];
  return type && type !== EFFECT_TARGET_CHARACTER && ITEM_MOD_STATS[type] ? type : null;
}
