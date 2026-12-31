/**
 * Effects and actions attached to the results of a roll table (rules/table-attachments.mjs): reading and saving the list of a result, and turning what a draw gave into the actions to run for the one who rolled.
 */
import { FLAGS } from "../constants.mjs";
import { attachedList, attachEntry, detachAt, attachedEffectAction, asUsedActions, ATTACHED_EFFECT } from "../rules/index.mjs";
import { warn } from "./notify.mjs";
import { copyLibraryActions } from "./action-library.mjs";

/** The text of a drawn table result: its name, or its text or description without HTML (the fields differ between Foundry versions). */
export const resultText = (result) => String(result?.name || result?.text || result?.description || "").replace(/<[^>]*>/g, "").trim();

/** What is attached to a table result. */
export const attachedOf = (result) => attachedList(result?.getFlag?.(FLAGS.scope, FLAGS.attached) ?? result?.flags?.[FLAGS.scope]?.[FLAGS.attached]);

/** Save the list of a table result (an empty list removes the flag, so a result nobody attached to carries nothing). */
export function saveAttached(result, list) {
  return list.length ? result.setFlag(FLAGS.scope, FLAGS.attached, list) : result.unsetFlag(FLAGS.scope, FLAGS.attached);
}

export const attach = (result, entry) => saveAttached(result, attachEntry(attachedOf(result), entry));
export const detach = (result, index) => saveAttached(result, detachAt(attachedOf(result), index));

/**
 * The actions to run for the results a draw gave, in the order of the results and of what is attached: an effect becomes "add effect on self", an action entry gives its own actions (fresh ids, all fired as "used"). An entry that no longer exists is skipped and the user is told.
 *
 * @param {object[]} results the drawn table results
 * @param {() => string} newId makes an id
 * @returns {Promise<object[]>}
 */
export async function attachedRunActions(results, newId = () => foundry.utils.randomID()) {
  const actions = [];
  for (const result of results) {
    for (const entry of attachedOf(result)) {
      if (entry.kind === ATTACHED_EFFECT) {
        actions.push(attachedEffectAction(entry.uuid, entry.name, newId()));
        continue;
      }
      const copied = await copyLibraryActions(entry.uuid);
      if (copied) actions.push(...asUsedActions(copied));
      else warn("SCARMARK.TableAttach.missing", { name: entry.name || entry.uuid });
    }
  }
  return actions;
}

/** What a run sees as the document that has these actions: the item of the "roll table" action in every way (who carries it, its effects, what it remembers), but with the attached actions as its own. */
export const attachedDocument = (item, name, actions) => ({
  documentName: item.documentName,
  name,
  uuid: item.uuid,
  parent: item.parent,
  effects: item.effects,
  isOwner: item.isOwner,
  getFlag: (...args) => item.getFlag?.(...args),
  system: { actions }
});
