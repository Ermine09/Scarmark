/**
 * Maneuvers and the statuses they leave: the numbers that appear in a maneuver's description (they come from config, so the text follows the values), who wins a maneuver, the defenses a status takes away and why a turn is lost.
 *
 * Pure: no Foundry globals.
 */
import { BODY_STATES, MANEUVERS, RANK, STATUS_REFUSED_DEFENSES, STANCE_REFUSED_DEFENSES, LOSE_TURN_STATUSES } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { effectFlags } from "./effect-flags.mjs";
import { isSuccess as succeeded } from "./d100.mjs";

const signed = (n) => (n > 0 ? `+${n}` : String(n));

/**
 * Placeholder values for the lang description of a maneuver ({skills}, {str}); an empty object for maneuvers with no numbers from config.
 *
 * @param {string} id maneuver id
 * @returns {Object<string, string|number>}
 */
export function maneuverTextValues(id) {
  if (id === "grapple") return { skills: signed(BODY_STATES.grappled.other) };
  if (id === "ram") return { str: MANEUVERS.find(m => m.id === id).immovable.str };
  return {};
}

/** Does a target of this current Strength withstand the maneuver without a roll? */
export const isImmovable = (maneuver, strength) => Boolean(maneuver.immovable) && (strength ?? 0) >= maneuver.immovable.str;

/**
 * Who wins a maneuver (config/maneuvers.mjs): the attacker must succeed; a target that gives in (no roll) loses then; otherwise the attacker needs a higher success level than the target's roll (RANK), the same level is the defender's.
 *
 * @param {"cs"|"ms"|"mf"|"cf"} attack the attacker's success level
 * @param {"cs"|"ms"|"mf"|"cf"|null} answer the target's, null when it gave in
 * @returns {"attacker"|"defender"}
 */
export function maneuverWinner(attack, answer) {
  if (!succeeded(attack)) return "defender";
  if (answer === null || answer === undefined) return "attacker";
  return RANK[attack] > RANK[answer] ? "attacker" : "defender";
}

/** Whether an attempt that rolled this level ends at once (a failed attempt: the target has nothing to answer). */
export const attemptFailed = (level) => !succeeded(level);

/**
 * The status that takes a defense away from the defender, or null when the defense is allowed (Ignore always is).
 *
 * @param {string} defense ignore | block | dodge | riposte | counterstrike
 * @param {Iterable<string>} statuses the defender's status ids
 */
export function refusingStatus(defense, statuses) {
  if (defense === "ignore") return null;
  for (const status of statuses ?? []) if ((STATUS_REFUSED_DEFENSES[status] ?? []).includes(defense)) return status;
  return null;
}

/** Is one of these effects a defensive stance that is on? */
export const stanceEffect = (effects) => Array.from(effects ?? []).find(effect => !effect.disabled && effectFlags(effect)[FLAGS.stance] === true) ?? null;

/** The defensive stance that takes this defense away from the defender, or null. */
export const refusingStance = (defense, effects) => (STANCE_REFUSED_DEFENSES.includes(defense) ? stanceEffect(effects) : null);

/**
 * Why a combatant loses its turn: its statuses that cost the turn (LOSE_TURN_STATUSES) and the names of its effects flagged FLAGS.loseAction that are on.
 *
 * @param {Iterable<string>} statuses status ids
 * @param {Array<{name: string, disabled?: boolean, flags?: object}>} effects the actor's effects
 * @returns {{statuses: string[], effects: string[]}}
 */
export function lostTurnReasons(statuses, effects) {
  return {
    statuses: [...(statuses ?? [])].filter(status => LOSE_TURN_STATUSES.includes(status)),
    effects: Array.from(effects ?? []).filter(effect => !effect.disabled && effectFlags(effect)[FLAGS.loseAction] === true).map(effect => effect.name)
  };
}
