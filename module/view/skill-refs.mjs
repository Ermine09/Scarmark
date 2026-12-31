/** A stored skill reference in a roll-down: a name from before the keys selects the option of the same skill, so the row shows it and a save stores the key. Pure. */
import { SKILL_MOD_KEY_PREFIX, ROLL_MOD_KEY_PREFIX, ROLL_OUTCOME_KEY_PREFIX, ROLL_OUTCOMES } from "../config/index.mjs";
import { slug } from "../rules/names.mjs";

const PREFIXES = [SKILL_MOD_KEY_PREFIX, `${ROLL_MOD_KEY_PREFIX}skill.`, ...ROLL_OUTCOMES.map(outcome => `${ROLL_OUTCOME_KEY_PREFIX}${outcome}.skill.`), "skill:"];

/**
 * @param {string} stored the stored value (an effect change key or the test of an action)
 * @param {string[]} values the values the roll-down offers
 * @returns {string} the offered value that means the same skill, else the stored value
 */
export function offeredRef(stored, values) {
  const value = String(stored ?? "");
  if (!value || values.includes(value)) return value;
  const prefix = PREFIXES.find(start => value.startsWith(start));
  if (!prefix) return value;
  const wanted = slug(value.slice(prefix.length));
  return values.find(offered => offered.startsWith(prefix) && slug(offered.slice(prefix.length)) === wanted) ?? value;
}
