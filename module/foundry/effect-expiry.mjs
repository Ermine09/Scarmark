/**
 * Delete expired timed Active Effects. Foundry stops applying an expired effect (bonus drops) but never removes it, so it lingers in the Effects tab. Before an effect is deleted, its followers (FLAGS.follower) are put on the same document and its end message is said (helpers/potion.mjs runFollower). An effect flagged FLAGS.removeItemOnExpiry takes its whole item with it (a poisoning or drunkenness trait). The countdown of an item's effect that ends the item or keeps followers starts when the item comes to a character (startsOnArrival). Waiting potion lines are switched on when their time comes (startUpdate).
 *
 * Expiry is computed from the RAW source (`_source.start.time` + duration), NOT from Foundry's prepared `duration.remaining`: it depends on the world time and on nothing a calendar has to compute.
 */
import { deleteEmbeddedIfThere } from "../helpers/embedded.mjs";
import { FLAGS } from "../constants.mjs";
import { isTrapEffect, effectEndTime, effectFlags, keptFollowers, startUpdate } from "../rules/index.mjs";
import { stampEffectData } from "../helpers/effect-library.mjs";
import { currentWorldTime } from "../helpers/world-time.mjs";
import { isActiveGM } from "../helpers/gm-relay.mjs";
import { effectHolders } from "../helpers/characters.mjs";
import { isUndoingTime } from "../helpers/time-undo.mjs";
import { runFollower } from "../helpers/potion.mjs";

/** A catch handler that logs a failed background step instead of breaking the hook that started it. */
const warnFailed = (what) => (error) => console.warn(`Scarmark | ${what} failed`, error);

/** Has this effect run out at this world time? Permanent effects and combat (rounds/turns) durations are left to Foundry. */
export function scarmarkEffectExpired(effect, worldTime) {
  const end = effectEndTime({ ...effect._source, flags: effect.flags });   // the Consume stamp (a flag of the document), else the raw start and duration
  return end !== null && end <= worldTime;
}

/** Whether the end of this effect takes its item away: flagged, and on an item a character carries. */
const endsItsItem = (effect) => effectFlags(effect)[FLAGS.removeItemOnExpiry] === true && !isTrapEffect(effect)
  && effect.parent?.documentName === "Item" && effect.parent.parent?.documentName === "Actor";

/** Delete the item of an effect that has run out. Two things may notice the same end (the sweep and Foundry's own expiry), so an item that is gone is left alone. */
function removeItemOf(effect) {
  deleteEmbeddedIfThere(effect.parent.parent, "Item", [effect.parent.id]).catch(warnFailed("removing an item whose effect ran out"));
}

/** Whether an effect already counts down (it has a start time or an expiry stamp): an item handed from one character to another, or split, keeps the time it has. */
export const alreadyCounting = (effect) => ((effect._source ?? effect).start?.time ?? null) !== null || effectFlags(effect)[FLAGS.expireWorldTime] != null;

/** Whether an effect of an item that has just come to a character starts its countdown now: one that ends the item, always; one that hands over followers when it ends (a fresh fish that goes off) only when it is switched on (a staged potion line waits for its own time) and does not count yet. */
export const startsOnArrival = (effect) => endsItsItem(effect)
  || (keptFollowers(effect).length > 0 && !isTrapEffect(effect) && !effect.disabled && !alreadyCounting(effect));

/** createItem: start the countdowns of the flagged effects of an item put on a character (Foundry starts only the effects put on the character itself). */
async function startItemCountdowns(item, options, userId) {
  // An item that changes sheets with its character (`scarmarkForm`) keeps the countdown it has.
  if (userId !== game.user.id || options?.scarmarkForm || item.parent?.documentName !== "Actor") return;
  const now = currentWorldTime();
  const updates = item.effects.filter(startsOnArrival).map(effect => {
    const start = CONFIG.ActiveEffect.documentClass.getEffectStart();
    const { flags } = stampEffectData(effect.toObject(), { now });
    return { _id: effect.id, start: { ...start, time: now ?? start.time }, "duration.expired": false, ...(flags ? { flags } : {}) };
  });
  if (updates.length) await item.updateEmbeddedDocuments("ActiveEffect", updates);
}

/** updateActiveEffect: Foundry marked an effect as run out (the way combat rounds end). */
function onEffectRanOut(effect, changes) {
  if (isActiveGM() && changes?.duration?.expired === true && endsItsItem(effect)) removeItemOf(effect);
}

/** The effects that ran out: first what each hands over (its followers and end message, helpers/potion.mjs), then they are deleted. */
async function endEffects(holder, ended) {
  for (const effect of ended) await runFollower(effect).catch(warnFailed("handling the end of an effect"));
  await deleteEmbeddedIfThere(holder, "ActiveEffect", ended.map(effect => effect.id));
}

/** Delete the expired timed effects of every actor and item (only on the active GM's client). */
function sweepScarmarkEffects() {
  if (!isActiveGM() || !game.time || isUndoingTime()) return;   // only the active GM sweeps (two GMs would delete the same effects)
  let worldTime;
  try { worldTime = game.time.worldTime; } catch { return; }
  for (const holder of effectHolders()) {
    // The time of an effect that waits on a trap does not run.
    const running = holder.effects.filter(effect => !isTrapEffect(effect));
    const ended = running.filter(effect => scarmarkEffectExpired(effect, worldTime));
    const ender = ended.find(endsItsItem);
    if (ender) { removeItemOf(ender); continue; }
    if (ended.length) endEffects(holder, ended).catch(warnFailed("deleting expired effects"));
    // The lines of a potion that wait for their time (a staged poison) are switched on when it comes.
    const due = running
      .filter(effect => !ended.includes(effect))
      .map(effect => ({ effect, update: startUpdate(effect, worldTime) }))
      .filter(({ update }) => update)
      .map(({ effect, update }) => ({ _id: effect.id, ...update }));
    if (due.length) holder.updateEmbeddedDocuments("ActiveEffect", due).catch(warnFailed("starting a waiting effect"));
  }
}

/** Sweep on every core world-time change (called when the module loads). */
export function registerEffectExpiry() {
  // Debounced so several changes of the time in a row collapse into ONE sweep - otherwise two sweeps both try to delete the same effect and the second errors "does not exist".
  Hooks.on("updateWorldTime", foundry.utils.debounce(sweepScarmarkEffects, 250));
  Hooks.on("createItem", (item, options, userId) => startItemCountdowns(item, options, userId).catch(warnFailed("starting the countdown of an item")));
  Hooks.on("updateActiveEffect", onEffectRanOut);
}

/** The ready hook: sweep once now, in case effects expired while nothing was firing. */
export function startEffectExpiry() {
  sweepScarmarkEffects();
}
