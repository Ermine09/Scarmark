/**
 * Effects and actions attached to a result of a roll table: when the result is drawn by a "roll table" action, they are put on the one who rolls, whatever the result says. The list is stored in a flag of the table result, as [{ kind, uuid, name }]; the number is not limited and none is required.
 *
 * Pure: no Foundry globals.
 */
import { ACTION_DEFAULTS, ACTION_KIND_EFFECT, ACTION_TRIGGER_USED, ACTION_TRIGGER_OUTCOME, ACTION_TARGET_SELF } from "../config/index.mjs";

/** What can be attached: an effect of the effect library, or an entry of the action library. */
export const ATTACHED_EFFECT = "effect";
export const ATTACHED_ACTION = "action";
const KINDS = [ATTACHED_EFFECT, ATTACHED_ACTION];

/** The attached list as stored, cleaned: only entries with a known kind and a uuid, the name as text. Anything else (nothing stored, a damaged value) is an empty list. */
export function attachedList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(entry => entry && KINDS.includes(entry.kind) && typeof entry.uuid === "string" && entry.uuid)
    .map(entry => ({ kind: entry.kind, uuid: entry.uuid, name: String(entry.name ?? "") }));
}

/** The list with one more entry at the end; the same effect or action twice is not attached twice. */
export function attachEntry(list, entry) {
  const [clean] = attachedList([entry]);
  if (!clean || list.some(other => other.kind === clean.kind && other.uuid === clean.uuid)) return list;
  return [...list, clean];
}

/** The list without the entry at `index`. */
export const detachAt = (list, index) => list.filter((_entry, at) => at !== index);

/** An attached effect as the action that puts it on the one who rolls ("add effect, on self"). */
export const attachedEffectAction = (uuid, name, id) => ({ ...ACTION_DEFAULTS, id, name, kind: ACTION_KIND_EFFECT, effect: uuid, when: ACTION_TRIGGER_USED, on: ACTION_TARGET_SELF });

/** The actions of an attached action entry set off as one run: every action that waited for some trigger of its own now fires as "used" (its own "on" stays); one that waits for the outcome of a test of the entry keeps waiting. */
export const asUsedActions = (actions) => actions.map(action => (action.when === ACTION_TRIGGER_OUTCOME ? action : { ...action, when: ACTION_TRIGGER_USED }));
