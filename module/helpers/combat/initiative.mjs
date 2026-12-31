/** Initiative of each new round: roll it, or restore it when the round was already rolled. The order is posted by combat/round.mjs. */

import { FLAGS } from "../../constants.mjs";
import { actorName } from "../chat.mjs";
import { isActiveGM } from "../gm-relay.mjs";
import { isDown } from "../statuses.mjs";

/** A combatant the players must not learn of. */
export const isHidden = (c) => Boolean(c.hidden || c.token?.hidden);

/** Dead or unconscious: no roll and no place in the order (they still bleed, combat/round.mjs). */
export const isOut = (c) => Boolean(c.isDefeated || isDown(c.actor));

/** The visible fighters in turn order, as actorName values for the round card. */
const visibleOrder = (combat) => combat.turns.filter(c => !isHidden(c) && !isOut(c)).map(c => actorName(c.name));

/** Write the initiative of each listed combatant; `valueOf` gives it. */
async function setInitiative(combat, combatants, valueOf) {
  if (combatants.length) await combat.updateEmbeddedDocuments("Combatant", combatants.map(c => ({ _id: c.id, initiative: valueOf(c) })));
}

/** Roll the round anew and remember the results, so stepping back restores them. */
async function rollAnew(combat, fighters) {
  await combat.rollInitiative(fighters.map(c => c.id), { updateTurn: false });
  const results = Object.fromEntries(fighters.map(c => [c.id, combat.combatants.get(c.id).initiative]));
  await combat.setFlag(FLAGS.scope, FLAGS.initiativeRounds, { [combat.round]: results });
}

/** On a round change the active GM rolls everyone anew and gives the turn to the first. Returns the order to announce: empty when nothing new was rolled. Wired to the `updateCombat` hook. */
export async function rollRoundInitiative(combat, changed) {
  if (!isActiveGM() || !("round" in changed) || !(combat.round > 0)) return [];
  const known = combat.getFlag(FLAGS.scope, FLAGS.initiativeRounds)?.[combat.round];
  const fighters = combat.combatants.filter(c => !isOut(c));
  // A restored round keeps the turn the tracker went to (stepping back lands on its last turn); read it before the order changes.
  const turn = known ? changed.turn ?? combat.turn : 0;
  // Whoever is out loses the old roll and so sorts last.
  await setInitiative(combat, combat.combatants.filter(c => isOut(c) && c.initiative !== null), () => null);
  if (known) await setInitiative(combat, fighters.filter(c => c.id in known), c => known[c.id]);
  else await rollAnew(combat, fighters);
  if (combat.turn !== turn) await combat.update({ turn });
  return known ? [] : visibleOrder(combat);
}

/** Someone who joins a running fight goes last in that round, with initiative 0 (remembered like a roll); from the next round they roll like everyone. Wired to the `createCombatant` hook. */
export async function placeNewcomer(combatant) {
  const combat = combatant.parent;
  if (!isActiveGM() || !combat?.started || combatant.initiative !== null || isOut(combatant)) return;
  await setInitiative(combat, [combatant], () => 0);
  await combat.setFlag(FLAGS.scope, FLAGS.initiativeRounds, { [combat.round]: { [combatant.id]: 0 } });
}

/** The order card replaces core's "rolls for Initiative!" card of each combatant. Wired to the `preCreateChatMessage` hook (false stops the message). */
export const muteInitiativeCard = (message) => !message.flags?.core?.initiativeRoll;

/** Pass over the turn of someone who is out, in the direction the tracker is going. True when it did. Wired to the `updateCombat` hook. */
export async function skipOutTurn(combat, changed, options) {
  if (!isActiveGM() || !("turn" in changed || "round" in changed) || !combat.combatant || !isOut(combat.combatant)) return false;
  if (!combat.combatants.some(c => !isOut(c))) return false; // nobody left to stop on
  await (options?.direction === -1 ? combat.previousTurn() : combat.nextTurn());
  return true;
}
