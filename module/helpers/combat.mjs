/** Entry points of the combat automation for the rest of the system (the sheets, scarmark.mjs, maneuvers and the combat helper); everything else is imported from combat/ directly. An attacker clicks a weapon, a dialog and a public card offering the reactions follow, the defender's reaction rolls both sides, and a hit posts a strike card with an "Add Wound" button. */

export { coveringArmor } from "./combat/armor.mjs";
export { rollInjury } from "./combat/strike.mjs";
export { rollStunTest } from "./combat/forced-tests.mjs";
export { initiateAttack, declareMeleeAttack, initiateRangeAttack, declareRangeAttack } from "./combat/attack.mjs";
export { wireCombatCard } from "./combat/chat-wiring.mjs";
export { applyCombatRoundFatigue } from "./combat/round.mjs";
export { registerScarmarkCombatant } from "./combat/combatant.mjs";
