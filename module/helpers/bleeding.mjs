/** Heavy bleeding: which wound bleeds, when it started, and how it gets worse. In a running combat the rounds count it (combat/round.mjs), outside it world time does. */

import { FLAGS } from "../constants.mjs";
import { BLEEDING_SECONDS, BLEEDING_WL_PER_ROUND } from "../config/index.mjs";
import { bleedTicks, effectiveStat } from "../rules/index.mjs";
import { liveActors } from "./characters.mjs";
import { isActiveGM, gmIds } from "./gm-relay.mjs";
import { speak, cardHtml, cardLine, actorName } from "./chat.mjs";
import { currentWorldTime } from "./world-time.mjs";
import { isUndoingTime } from "./time-undo.mjs";
import { isDead } from "./statuses.mjs";
import { conditionAftermath } from "./combat/wounds.mjs";

/** A wound that bleeds heavily now (a wound effect can stop it, rules/item-mods.mjs injuryEffective). */
export const isBleeding = (item) => (item.type === "injury") && Boolean(effectiveStat(item.system, "heavyBleeding"));

/** The item update that makes a bleeding wound `ticks` steps worse. */
export const worsened = (wound, ticks) => ({ _id: wound.id, "system.bleedWl": (wound.system.bleedWl ?? 0) + ticks * BLEEDING_WL_PER_ROUND });

/** The actors that bleed heavily and are not dead: whom moving the clock would hurt. */
export const bleeders = () => [...liveActors()].filter(actor => !isDead(actor) && actor.items.some(isBleeding));

/** Call `handler` when who bleeds may have changed: a wound, or an effect (it can stop or start a bleed or kill). */
export function onBleedingChange(handler) {
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, (item) => { if (item.type === "injury") handler(); });
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, () => handler());
}

/** Note the round a wound starts bleeding in a running fight, and drop the note once it stops. */
async function noteCombatStart(wound) {
  const combat = game.combats?.find(c => c.started && c.combatants.some(x => x.actor?.uuid === wound.parent.uuid));
  if (!combat) return;
  const noted = wound.getFlag(FLAGS.scope, FLAGS.bleedingSince)?.combat === combat.id;
  if (isBleeding(wound) && !noted) await wound.setFlag(FLAGS.scope, FLAGS.bleedingSince, { combat: combat.id, round: combat.round });
  else if (!isBleeding(wound) && noted) await wound.unsetFlag(FLAGS.scope, FLAGS.bleedingSince);
}

/** Start both counts of a bleed. Wired to `createItem` (no `changes`) and `updateItem`, where only a change of the bleeding itself counts: other edits of an older wound must not restart them. */
export async function noteBleedingStart(item, changes) {
  if (changes && !("heavyBleeding" in (changes.system ?? {}))) return;
  if (!isActiveGM() || item.type !== "injury" || !item.parent) return;
  const now = currentWorldTime();
  if (isBleeding(item) && now !== null) await item.setFlag(FLAGS.scope, FLAGS.bleedStamp, now);
  await noteCombatStart(item);
}

/** Count the passed time on every bleeding wound of one actor; returns the Wound Levels added. While it is `fighting` the clock is only followed, so the count resumes from the end of the fight. */
async function bleedByTime(actor, now, fighting) {
  let ticks = 0;
  const updates = [];
  for (const wound of actor.items.filter(isBleeding)) {
    const stamp = wound.getFlag(FLAGS.scope, FLAGS.bleedStamp);
    const next = bleedTicks(fighting ? null : stamp, now, BLEEDING_SECONDS);
    if (next.stamp === stamp) continue;
    ticks += next.ticks;
    updates.push({ ...(next.ticks ? worsened(wound, next.ticks) : { _id: wound.id }), [`flags.${FLAGS.scope}.${FLAGS.bleedStamp}`]: next.stamp });
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  return ticks * BLEEDING_WL_PER_ROUND;
}

/** Add the Wound Levels the passed time is due, and tell the GMs. The dead do not bleed on. */
export async function sweepBleeding() {
  const now = currentWorldTime();
  if (!isActiveGM() || isUndoingTime() || now === null) return;
  const fighting = new Set((game.combats?.filter(c => c.started) ?? []).flatMap(c => c.combatants.map(x => x.actor?.uuid)));
  const worse = [];
  for (const actor of bleeders()) {
    const levels = await bleedByTime(actor, now, fighting.has(actor.uuid));
    if (levels) worse.push({ actor, levels });
  }
  if (!worse.length) return;
  const title = game.i18n.localize("SCARMARK.CombatAuto.bleedingTitle");
  const body = worse.map(({ actor, levels }) => cardLine(`${game.i18n.format("SCARMARK.CombatAuto.bleedingTick", { n: levels })}: ${actorName(actor.name).html}`)).join("");
  await speak(null, cardHtml({ title, body }), { alias: title, whisper: gmIds() });
  for (const { actor } of worse) await conditionAftermath(actor);
}
