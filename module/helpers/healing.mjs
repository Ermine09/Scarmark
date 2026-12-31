/** Healing by time: when the world time moves, every wound of the world counts its days down (rules/healing.mjs) and the GM is told what changed. */

import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { healingStep, healingRuns, healDaysLeft, effectiveStat } from "../rules/index.mjs";
import { liveActors } from "./characters.mjs";
import { isActiveGM, gmIds } from "./gm-relay.mjs";
import { speak, cardHtml, cardLine, actorName } from "./chat.mjs";
import { currentWorldTime } from "./world-time.mjs";
import { isUndoingTime } from "./time-undo.mjs";
import { esc } from "./escape.mjs";

/** Whether the wounds of this world have been moved to healing by time (scripts/imports/migrate-wounds-1-5-0.js). Until then nothing heals by itself: old diseases are still injuries and would heal away. */
function healingSwitchedOn() {
  try { return game.settings.get(SYSTEM_ID, SETTINGS.woundsMigrated) === true; }
  catch { return false; }
}

/** The line of the GM's card for one wound that changed, or "" when only its clock did. */
function healLine(actor, injury, before, change) {
  const data = { actor: String(actorName(actor.name)), wound: esc(injury.name) };
  if (change.healDays === 0) {
    const healed = game.i18n.format("SCARMARK.Healing.healed", data);
    return injury.system.devastating ? `${healed}<br><b>${game.i18n.format("SCARMARK.Healing.permanent", data)}</b>` : healed;
  }
  if (change.woundLevel === undefined || change.woundLevel === before) return "";
  return game.i18n.format("SCARMARK.Healing.lower", { ...data, from: before, to: change.woundLevel, days: change.healDays });
}

/** Move the healing of every wound of one actor to this world time. Returns the lines for the GM. */
async function healActor(actor, now) {
  const updates = [], healed = [], lines = [];
  for (const injury of actor.items.filter(item => item.type === "injury")) {
    const system = injury.system;
    if ((system.woundLevel ?? 0) <= 0) continue;   // not a wound with levels
    const runs = healingRuns({ heavyBleeding: effectiveStat(system, "heavyBleeding"), vital: system.vital, healMode: system.healMode });
    const change = healingStep(system, now, runs);
    if (!change) continue;
    const line = change.healDays === undefined ? "" : healLine(actor, injury, system.woundLevel, change);
    if (line) lines.push(line);
    if (change.healDays === 0) healed.push(injury.id);
    else updates.push({ _id: injury.id, ...Object.fromEntries(Object.entries({ healDays: healDaysLeft(system), ...change }).map(([key, value]) => [`system.${key}`, value])) });
  }
  // scarmarkHealing: the change is complete, the edit rules of foundry/injury-hooks.mjs leave it as it is.
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { scarmarkHealing: true });
  if (healed.length) await actor.deleteEmbeddedDocuments("Item", healed);
  return lines;
}

/** Heal every wound of the world up to the current world time (the active GM's client only). */
export async function sweepHealing() {
  if (!isActiveGM() || !healingSwitchedOn() || isUndoingTime()) return;
  const now = currentWorldTime();
  if (now === null) return;
  const lines = [];
  for (const actor of liveActors()) {
    try { lines.push(...await healActor(actor, now)); }
    catch (error) { console.error(`Scarmark | healing the wounds of ${actor.name} failed`, error); }
  }
  if (!lines.length) return;
  await speak(null, cardHtml({ title: game.i18n.localize("SCARMARK.Healing.title"), body: lines.map(line => cardLine(line)).join("") }),
    { alias: game.i18n.localize("SCARMARK.Healing.title"), whisper: gmIds() });
}
