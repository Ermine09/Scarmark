/**
 * The body states Grappled, Entangled and Prone (config/statuses.mjs BODY_STATES): what the statuses of an actor do together. Their penalties are never added up, the worst of each value counts.
 *
 * Pure: no Foundry globals.
 */
import { BODY_STATES, BODY_STATE_ATTRIBUTES, BODY_STATE_EXEMPT_SKILLS, BODY_STATE_DODGE_DIVISOR } from "../config/index.mjs";
import { keyOf } from "./names.mjs";

/**
 * The combined values of the body states among these statuses; all neutral without one.
 *
 * @param {Iterable<string>|undefined} statuses status ids
 * @returns {{combat: number, other: number, attributes: number, incoming: number, move: number, dodgeHalved: boolean}} penalties are 0 or negative, incoming 0 or positive, move the factor on Move
 */
export function bodyState(statuses) {
  const states = Array.from(statuses ?? []).filter(id => Object.hasOwn(BODY_STATES, id)).map(id => BODY_STATES[id]);
  return {
    combat: Math.min(0, ...states.map(s => s.combat)),
    other: Math.min(0, ...states.map(s => s.other)),
    attributes: Math.min(0, ...states.map(s => s.attributes)),
    incoming: Math.max(0, ...states.map(s => s.incoming)),
    move: Math.min(1, ...states.map(s => s.move)),
    dodgeHalved: states.some(s => s.dodgeHalved)
  };
}

/** What a body state adds to a skill or psionic talent (0 or negative): the combat penalty for a combat skill, the other one for the rest, nothing for an exempt skill. */
export function bodyStateSkillMod(state, item) {
  if (BODY_STATE_EXEMPT_SKILLS.includes(keyOf(item))) return 0;
  return item.type !== "psionic" && item.system?.category === "combat" ? state.combat : state.other;
}

/** What the statuses add to the target of a test of an attribute (0 or negative). */
export const attributeStateMod = (statuses, key) => (BODY_STATE_ATTRIBUTES.includes(key) ? bodyState(statuses).attributes : 0);

/**
 * A halved Dodge: halved once in melee and twice against a missile, rounded down each time.
 *
 * @param {number} dodge the Dodge ESL, with the state's skill penalty already in it
 * @param {boolean} missile
 */
export function halvedDodge(dodge, missile) {
  const halve = (value) => Math.floor(value / BODY_STATE_DODGE_DIVISOR);
  return missile ? halve(halve(dodge)) : halve(dodge);
}
