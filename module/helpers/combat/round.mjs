/** Fatigue and bleeding applied when the combat tracker enters a new round, and the turn a status or an effect costs. */

import { addFatigue } from "../dice/shared.mjs";
import { FLAGS } from "../../constants.mjs";
import { L } from "./util.mjs";
import { conditionAftermath } from "./wounds.mjs";
import { esc } from "../escape.mjs";
import { speak, cardHtml, cardLine, cardText, actorName } from "../chat.mjs";
import { ROUND_FATIGUE, BLEEDING_WL_PER_ROUND, FATIGUE_ROUND_INTERVAL } from "../../config/index.mjs";
import { lostTurnReasons, isFatigueRound } from "../../rules/index.mjs";
import { statusName } from "../statuses.mjs";
import { isActiveGM } from "../gm-relay.mjs";
import { isBleeding, worsened } from "../bleeding.mjs";
import { isHidden } from "./initiative.mjs";

/**
 * The card of a new round: the initiative order (`order`, from combat/initiative.mjs) and below it who gained Fatigue
 * or bled. Posts nothing when there is neither. Then whoever bled down to Condition 0 is taken out. Only the single
 * active GM runs it. Wired to the `updateCombat` hook.
 */
export async function applyCombatRoundFatigue(combat, changed, order = []) {
  if (!isActiveGM() || !("round" in changed) || !((combat.round ?? 0) > 0)) return;
  const { lines, bledActors } = await roundUpkeep(combat);
  if (!order.length && !lines) return;

  const list = order.length
    ? cardLine(cardText("SCARMARK.CombatAuto.initiativeRound", { round: combat.round })) + order.map(name => cardLine(`- ${name.html}`)).join("")
    : "";
  const title = order.length ? undefined : L("fatigueRound");
  await speak(null, cardHtml({ title, body: list + lines }), { alias: title ?? L("initiative") });

  for (const actor of bledActors) await conditionAftermath(actor);
}

/** The first round a combatant fought in. */
const joinedRound = (c) => c.getFlag?.(FLAGS.scope, FLAGS.joinedRound) ?? 1;

/** Whether a count that began in round `since` comes due in the current round of the combat. */
const isDue = (combat, since) => isFatigueRound(combat.round ?? 0, since, FATIGUE_ROUND_INTERVAL);

/** The wounds of a combatant whose bleeding gets worse this round. */
const dueWounds = (combat, c) => c.actor?.items.filter(wound => {
  if (!isBleeding(wound)) return false;
  const since = wound.getFlag?.(FLAGS.scope, FLAGS.bleedingSince);
  return isDue(combat, since?.combat === combat.id ? since.round : joinedRound(c));
}) ?? [];

/** The fighters that upkeep touches: not defeated, one per actor. */
function upkeepFighters(combat) {
  const byActor = new Map();
  for (const c of combat.combatants) if (!c.isDefeated && c.actor && !byActor.has(c.actor.uuid)) byActor.set(c.actor.uuid, c);
  return [...byActor.values()];
}

/** A card line "label: names", empty without names. */
const namedLine = (label, names) => (names.length ? cardLine(`${label}: ${names.map(esc).join(", ")}`) : "");

/**
 * Auto-apply combat Fatigue and bleeding for the round the tracker advanced into. A non-defeated combatant with a
 * Fatigue resource gains ROUND_FATIGUE Fatigue in every FATIGUE_ROUND_INTERVAL-th round it has fought (isFatigueRound,
 * counted from the round it joined). A wound with Heavy Bleeding gets BLEEDING_WL_PER_ROUND temporary WL on the same
 * rhythm, counted from the round it started bleeding (helpers/bleeding.mjs noteBleedingStart; without that note, from the joined round)
 * (bleeding kills over time; a bandage - clearing the flag - stops it and takes those levels away). A combatant bled down to Condition 0
 * is taken out (by the caller).
 *
 * A per-combat flag stops it re-firing for a round already handled - e.g. the GM stepping a round back and forward
 * across the boundary. Unlinked NPC tokens keep their own synthetic actor, so we go through `combatant.actor` (never
 * game.actors) and dedupe by actor uuid in case two combatants share one actor. Hidden combatants are not named.
 */
async function roundUpkeep(combat) {
  const none = { lines: "", bledActors: [] };
  const round = combat.round ?? 0;
  const fighters = upkeepFighters(combat);
  if (!fighters.some(c => isDue(combat, joinedRound(c)) || dueWounds(combat, c).length)) return none;
  if (round <= (combat.getFlag(FLAGS.scope, FLAGS.lastFatigueRound) ?? 0)) return none; // stepped back and forward: already done
  await combat.setFlag(FLAGS.scope, FLAGS.lastFatigueRound, round);

  const tired = [];
  const bled = []; // "Name", or "Name (+2 WL)" for more than one wound
  const bledActors = [];
  for (const c of fighters) {
    const actor = c.actor;
    // Fatigue needs the resource; bleeding does not.
    if (isDue(combat, joinedRound(c)) && foundry.utils.hasProperty(actor, "system.resources.fatigue")) {
      await addFatigue(actor, ROUND_FATIGUE);
      if (!isHidden(c)) tired.push(actor.name);
    }
    const wounds = dueWounds(combat, c);
    if (!wounds.length) continue;
    await actor.updateEmbeddedDocuments("Item", wounds.map(wound => worsened(wound, 1)));
    bledActors.push(actor);
    if (!isHidden(c)) bled.push(wounds.length > 1 ? game.i18n.format("SCARMARK.CombatAuto.bleedingWl", { name: actor.name, n: wounds.length }) : actor.name);
  }
  const lines = namedLine(game.i18n.format("SCARMARK.CombatAuto.fatigueGain", { n: ROUND_FATIGUE }), tired)
    + namedLine(game.i18n.format("SCARMARK.CombatAuto.bleedingTick", { n: BLEEDING_WL_PER_ROUND }), bled);
  return { lines, bledActors };
}

/**
 * When the turn of a combatant comes and a status (Stunned) or an effect flagged FLAGS.loseAction (the fear and panic results that "lose your action") costs it, say so in the chat: "Max loses this turn: Stunned." The turn is not skipped: the GM moves on. Only the active GM's client posts it, once per turn. Wired to the `updateCombat` hook.
 */
export async function announceLostTurn(combat, changed) {
  if (!isActiveGM()) return;
  if (!("turn" in changed) && !("round" in changed)) return;
  const actor = combat.combatant?.actor;
  // A new turn of this character: a wound may be caught on the armor again.
  if (actor?.getFlag(FLAGS.scope, FLAGS.armorCatch)) await actor.unsetFlag(FLAGS.scope, FLAGS.armorCatch);
  if (!actor || combat.combatant.isDefeated) return;
  const reasons = lostTurnReasons(actor.statuses ?? [], actor.appliedEffects ?? []);
  const names = [...reasons.statuses.map(statusName), ...reasons.effects];
  if (!names.length) return;
  await speak(actor, cardHtml({ cls: "sm-lost-turn", body: cardLine(cardText("SCARMARK.CombatAuto.lostTurn", { actor: actorName(actor.name), reasons: names.join(", ") })) }));
}
