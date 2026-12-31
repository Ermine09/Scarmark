/**
 * The undo button of the time panel: before the GM moves the time (the buttons of the panel, Set date and time, Go to in the calendar) the state time can change is saved; the last few moves are kept in a world setting, so they survive a reload. The button puts the time back and gives back what the move changed (rules/time-undo.mjs).
 *
 * Not covered: what a move told (the chat card of a day, of an effect that ran out), a combat round (it moves the time itself) and what was done by hand after the move.
 */
import { SYSTEM_ID, SETTINGS, FLAGS } from "../constants.mjs";
import { TIME_UNDO_STEPS, TIME_UNDO_WINDOW_MS, TIME_UNDO_QUIET_MS } from "../config/index.mjs";
import { isTimeDriven, effectFlags, planUndo, withMove } from "../rules/index.mjs";
import { effectHolders } from "./characters.mjs";
import { snapshotOf } from "./undo-delete.mjs";
import { warn } from "./notify.mjs";

/** While an undo runs, and a little after, the sweeps by time (healing, effects, the day's events) stay off: they would heal and expire it all again at the old time. */
let busy = false;
let quietUntil = 0;

/** Whether an undo of the time is running or has just run. */
export const isUndoingTime = () => busy || Date.now() < quietUntil;

const worldTime = () => {
  try { return game.time.worldTime; } catch { return null; }
};

/** The saved moves, the oldest first. */
const savedMoves = () => {
  const stored = game.settings.get(SYSTEM_ID, SETTINGS.timeUndo);
  return Array.isArray(stored?.moves) ? stored.moves : [];
};

const saveMoves = (moves) => game.settings.set(SYSTEM_ID, SETTINGS.timeUndo, { moves });

/** How many moves can still be undone. */
export const undoDepth = () => {
  try { return savedMoves().length; } catch { return 0; }
};

/** The state time can change: every wound, every effect it can start or end, and the items such an effect takes away. */
function collectTimeState() {
  const entries = [];
  const entry = (kind, document, extra = {}) => ({ kind, uuid: document.uuid, parent: document.parent.uuid, id: document.id, data: snapshotOf(document.toObject()), ...extra });
  for (const holder of effectHolders()) {
    if (holder.documentName === "Actor") for (const item of holder.items) if (item.type === "injury") entries.push(entry("wound", item));
    for (const effect of holder.effects) {
      if (isTimeDriven(effect.toObject())) entries.push(entry("effect", effect, { created: effect._stats?.createdTime ?? 0 }));
    }
    const takenAway = holder.documentName === "Item" && holder.parent?.documentName === "Actor" && holder.effects.some(effect => effectFlags(effect)[FLAGS.removeItemOnExpiry] === true);
    if (takenAway) entries.push(entry("item", holder));
  }
  return entries;
}

/** Save the state before the time is moved (GM only). A failure is reported and does not stop the move. */
export async function recordTimeMove() {
  const from = worldTime();
  if (!game.user.isGM || from === null) return;
  try {
    await saveMoves(withMove(savedMoves(), { at: Date.now(), from, state: collectTimeState() }, TIME_UNDO_STEPS));
  } catch (error) {
    console.error("Scarmark | saving the state before a move of the time failed", error);
    warn("SCARMARK.Time.undoNotSaved");
  }
}

const documentName = (kind) => (kind === "effect" ? "ActiveEffect" : "Item");

/** The entries of a list grouped by the document they belong to: Map parent uuid -> entries. */
const byParent = (list) => {
  const groups = new Map();
  for (const entry of list) groups.set(entry.parent, [...(groups.get(entry.parent) ?? []), entry]);
  return groups;
};

/** Do what the plan says: bring back what was deleted (items first, they bring their effects), put the fields back, take away what the move put on. */
async function applyPlan({ create, update, remove }) {
  for (const type of ["Item", "ActiveEffect"]) {
    for (const [parentUuid, entries] of byParent(create.filter(entry => documentName(entry.kind) === type))) {
      const holder = await fromUuid(parentUuid);
      if (!holder) continue;
      await holder.createEmbeddedDocuments(type, entries.map(entry => entry.data), { keepId: true, keepEmbeddedIds: true });
      // A wound put on a character starts its clock at the world time when it is made (foundry/injury-hooks.mjs): its saved clock is written over that.
      const clocks = entries.filter(entry => entry.kind === "wound").map(({ data }) => ({ _id: data._id, "system.healStamp": data.system.healStamp ?? null }));
      if (clocks.length) await holder.updateEmbeddedDocuments("Item", clocks, { scarmarkHealing: true });
    }
  }
  for (const [parentUuid, entries] of byParent(update)) {
    const holder = await fromUuid(parentUuid);
    if (!holder) continue;
    for (const type of ["Item", "ActiveEffect"]) {
      const changes = entries.filter(entry => documentName(entry.kind) === type).map(entry => entry.changes);
      // scarmarkHealing: the change is complete, the edit rules of foundry/injury-hooks.mjs leave it as it is.
      if (changes.length) await holder.updateEmbeddedDocuments(type, changes, { scarmarkHealing: true });
    }
  }
  for (const [parentUuid, entries] of byParent(remove)) {
    const holder = await fromUuid(parentUuid);
    if (holder) await holder.deleteEmbeddedDocuments("ActiveEffect", entries.map(entry => entry.id).filter(id => holder.effects.has(id)));
  }
}

/** Undo the last saved move of the time: the time goes back and what it changed is given back. Returns whether anything was undone. */
export async function undoTimeMove() {
  if (!game.user.isGM || busy) return false;
  const moves = savedMoves();
  const move = moves.at(-1);
  if (!move) return false;
  busy = true;
  try {
    const delta = move.from - game.time.worldTime;
    if (delta) await game.time.advance(delta);
    await applyPlan(planUndo(move.state, collectTimeState(), { at: move.at, windowMs: TIME_UNDO_WINDOW_MS }));
    await saveMoves(moves.slice(0, -1));
    return true;
  } catch (error) {
    console.error("Scarmark | the undo of a move of the time failed", error);
    warn("SCARMARK.Time.undoFailed");
    return false;
  } finally {
    busy = false;
    quietUntil = Date.now() + TIME_UNDO_QUIET_MS;
  }
}
