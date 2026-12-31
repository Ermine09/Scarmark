/**
 * The choices of an attack: chain attacks and the tricks of the melee dialog (config/combat.mjs CHAIN_ATTACK, ATTACK_TRICKS), and what a Feint does to the defense.
 *
 * Pure: no Foundry globals.
 */
import { CHAIN_ATTACK, ATTACK_TRICKS } from "../config/index.mjs";

/**
 * What the chosen options do to a melee attack.
 *
 * @param {{chain?: boolean, trick?: string}} choice what the dialog returned; an unknown trick counts as none
 * @param {{skill?: string, inStance?: boolean}} attacker the weapon's combat skill and whether the attacker is in a defensive stance
 * @returns {{refused: ""|"chainTrick"|"trickSkill"|"trickStance", trick: string, chain: boolean, penalty: number, fatigue: number, impact: number}} `refused` says why the choice is not allowed
 */
export function meleeAttackOptions({ chain = false, trick = "" } = {}, { skill, inStance = false } = {}) {
  const name = Object.hasOwn(ATTACK_TRICKS, trick) ? trick : "";
  const spec = ATTACK_TRICKS[name] ?? {};
  let refused = "";
  if (chain && name) refused = "chainTrick";
  else if (spec.skills && !spec.skills.includes(skill)) refused = "trickSkill";
  else if (spec.notInStance && inStance) refused = "trickStance";
  const extra = chain ? CHAIN_ATTACK : { penalty: 0, fatigue: 0 };
  return { refused, trick: name, chain: Boolean(chain), penalty: extra.penalty + (spec.penalty ?? 0), fatigue: extra.fatigue + (spec.fatigue ?? 0), impact: spec.impact ?? 0 };
}

/**
 * What a Feint does to the defense, by the attacker's success level: "none" (no defense) on a critical success, "halved" on a success, "" otherwise (or without a Feint).
 *
 * @param {boolean} feint
 * @param {"cs"|"ms"|"mf"|"cf"} attackLevel
 */
export function feintEffect(feint, attackLevel) {
  if (!feint) return "";
  if (attackLevel === "cs") return "none";
  return attackLevel === "ms" ? "halved" : "";
}

/** A defense halved by a Feint (rounded down). */
export const feintedDefense = (defense) => Math.floor(defense / ATTACK_TRICKS.feint.defenseDivisor);
