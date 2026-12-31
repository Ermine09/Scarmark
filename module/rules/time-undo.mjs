/**
 * The undo of a move of the world time: what time changes in the world, and what puts it back.
 *
 * Time changes three things: a wound heals (its days, level and clock; a healed wound is deleted), a timed effect starts, ends and is deleted (and the end of one may put a follower on), and an effect that takes its item away deletes the item. A move of the time saves those before it happens (helpers/time-undo.mjs); the undo compares the saved state with the one now and gives back what differs.
 *
 * Pure: no Foundry globals. An entry is { kind: "wound" | "effect" | "item", uuid, parent, id, data, created } (`created` is the real time an effect was made, in milliseconds).
 */
import { FLAGS } from "../constants.mjs";
import { WOUND_TIME_FIELDS } from "../config/index.mjs";
import { durationSeconds } from "./time.mjs";
import { effectFlags } from "./effect-flags.mjs";
import { getPath } from "./path.mjs";

/** The paths of an effect that time changes: it starts (`disabled`, `start.time`, the wait), runs out (`duration.expired`, the end stamp). */
const EFFECT_TIME_PATHS = ["disabled", "start.time", "duration.expired", `flags.${FLAGS.scope}.${FLAGS.expireWorldTime}`, `flags.${FLAGS.scope}.${FLAGS.startsAt}`];

/** Whether time can change this effect (its data): it has a duration in world time, an end stamp, a wait for its start, or takes its item away. */
export function isTimeDriven(effect) {
  const scope = effectFlags(effect);
  return durationSeconds(effect?.duration) !== null
    || Number.isFinite(scope[FLAGS.expireWorldTime])
    || (scope[FLAGS.startsAt] !== null && scope[FLAGS.startsAt] !== undefined && Number.isFinite(Number(scope[FLAGS.startsAt])))
    || scope[FLAGS.removeItemOnExpiry] === true;
}

/** The key of an entry: where it is and which it is. */
export const entryKey = (entry) => `${entry.parent}#${entry.id}`;

/** The path that removes the key at `path` from the stored data. */
const deletion = (path) => {
  const steps = path.split(".");
  const last = steps.pop();
  return [...steps, `-=${last}`].join(".");
};

/** The update that gives the saved values of `paths` back to the data as it is now: a changed value is set, a key that was not there is removed. Empty when nothing differs. */
function restoreChanges(saved, now, paths) {
  const changes = {};
  for (const path of paths) {
    const before = getPath(saved, path);
    if (JSON.stringify(before) === JSON.stringify(getPath(now, path))) continue;
    if (before === undefined) changes[deletion(path)] = null;
    else changes[path] = before;
  }
  return changes;
}

/**
 * What puts the world back as it was when `saved` was taken.
 *
 * - `create`: what was deleted since (a healed wound, an effect that ran out, an item an effect took with it); an effect of an item that comes back with it is not listed, the item brings it.
 * - `update`: what changed in place (the fields time changes: WOUND_TIME_FIELDS, EFFECT_TIME_PATHS).
 * - `remove`: the effects that appeared in `windowMs` after the move (a follower the end of an effect put on); an effect made later by hand is left.
 *
 * @param {object[]} saved the entries before the move
 * @param {object[]} now the entries now
 * @param {{at: number, windowMs: number}} when the real time of the move in milliseconds and how long after it an appearing effect counts as its work
 * @returns {{create: object[], update: object[], remove: object[]}} create: { kind, parent, data }; update: { kind, parent, changes } (changes include `_id`); remove: { kind, parent, id }
 */
export function planUndo(saved, now, { at, windowMs }) {
  const current = new Map(now.map(entry => [entryKey(entry), entry]));
  const kept = new Set(saved.map(entryKey));
  const missing = saved.filter(entry => !current.has(entryKey(entry)));
  const comesBack = new Set(missing.filter(entry => entry.kind === "item").map(entry => entry.uuid));
  const create = missing.filter(entry => entry.kind !== "effect" || !comesBack.has(entry.parent)).map(({ kind, parent, data }) => ({ kind, parent, data }));
  const update = [];
  for (const entry of saved) {
    const there = current.get(entryKey(entry));
    if (!there || entry.kind === "item") continue;
    const paths = entry.kind === "wound" ? WOUND_TIME_FIELDS.map(field => `system.${field}`) : EFFECT_TIME_PATHS;
    const changes = restoreChanges(entry.data, there.data, paths);
    if (Object.keys(changes).length) update.push({ kind: entry.kind, parent: entry.parent, changes: { _id: entry.id, ...changes } });
  }
  const remove = now
    .filter(entry => entry.kind === "effect" && !kept.has(entryKey(entry)) && entry.created >= at && entry.created <= at + windowMs)
    .map(({ kind, parent, id }) => ({ kind, parent, id }));
  return { create, update, remove };
}

/** The saved moves with a new one at the end, keeping the last `limit` of them. */
export const withMove = (moves, move, limit) => [...moves, move].slice(-limit);
