/** Who is acting: the turn of a started combat or the surprise attacker of "round 0", and whether that one has attacked. */

import { FLAGS } from "../../constants.mjs";
import { localize } from "../i18n.mjs";
import { speak, cardHtml, cardLine, cardText, actorName } from "../chat.mjs";
import { warn } from "../notify.mjs";
import { askChoice } from "../confirm.mjs";
import { isHidden, isOut } from "./initiative.mjs";

/** The id of the surprise attacker while the combat has not started yet, else null. */
export const surpriseOf = (combat) => (combat.started ? null : combat.getFlag?.(FLAGS.scope, FLAGS.surprise) ?? null);

/** The combatant who may act now, or null. */
export const actingCombatant = (combat) => (combat.started ? combat.combatant : combat.combatants.get?.(surpriseOf(combat))) ?? null;

/** Names one turn of one combatant, so a note about an attack runs out with the turn. */
const turnKey = (combat) => `${combat.id}:${combat.round}:${actingCombatant(combat)?.id}`;

/** Note on the token (its owner may write it) that the acting combatant has attacked this turn. */
export async function markAttack(actor) {
  const combat = game.combats?.find(c => actingCombatant(c)?.actor?.uuid === actor.uuid);
  if (combat) await actingCombatant(combat).token?.setFlag(FLAGS.scope, FLAGS.attacked, turnKey(combat));
}

/** Whether this token has attacked in the turn that is running. */
export const hasAttacked = (token, combat) => token.getFlag?.(FLAGS.scope, FLAGS.attacked) === turnKey(combat);

/** The GM picks who strikes first; the chat announces round 0. Starting the combat afterwards begins round 1 as usual. */
export async function declareSurprise(combat) {
  const choices = combat.combatants.filter(c => !isOut(c)).map(c => ({ action: c.id, label: c.name }));
  if (!choices.length) return warn("SCARMARK.Combat.surpriseNobody");
  const id = await askChoice({ title: localize("SCARMARK.Combat.surprise"), text: localize("SCARMARK.Combat.surprisePick"), choices });
  if (!id) return;
  await combat.setFlag(FLAGS.scope, FLAGS.surprise, id);
  const attacker = combat.combatants.get(id);
  if (!isHidden(attacker)) await speak(null, cardHtml({ body: cardLine(cardText("SCARMARK.CombatAuto.surpriseRound", { name: actorName(attacker.name) })) }), { alias: localize("SCARMARK.Combat.surprise") });
}
