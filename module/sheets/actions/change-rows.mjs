/** The change rows of a change action (config/actions.mjs ACTION_KIND_CHANGE) in the action editor and on the sheet of an action entry: what a row offers, and the Add and delete buttons. The buttons sit in an element with `data-change-prefix` (the data path of the action, e.g. "system.actions.2"); `this` is the window or sheet, with its `document`. */
import { ACTION_CHANGE_FIELDS, ROLL_MOD_KEY_PREFIX } from "../../config/index.mjs";
import { getPath } from "../../rules/index.mjs";
import { changeStatGroups } from "../../view/effects-view.mjs";
import { listSkills } from "../../helpers/skills.mjs";

const localize = (key) => game.i18n.localize(key);

/** The stats and the change types a row of this action offers (view/effects-view.mjs changeStatGroups). */
export const changeChoices = (action) => changeStatGroups(action.about, true, { skillNames: listSkills(), localize });

/** The change types one row offers: a roll modifier only adds. */
export const rowTypes = (key, types) => (String(key ?? "").startsWith(ROLL_MOD_KEY_PREFIX) ? ["add"] : types);

/** The path of the action list and the index of the action of the clicked button. */
function actionOf(target) {
  const prefix = target.closest("[data-change-prefix]")?.dataset.changePrefix ?? "";
  const dot = prefix.lastIndexOf(".");
  const index = Number(prefix.slice(dot + 1));
  return dot > 0 && Number.isInteger(index) ? { path: prefix.slice(0, dot), index } : null;
}

/** Change the stored change rows of the clicked action and save the list. */
async function editChanges(document, target, edit) {
  const at = actionOf(target);
  const actions = at ? foundry.utils.deepClone(getPath(document._source, at.path) ?? []) : [];
  const action = at && actions[at.index];
  if (!action) return;
  action.changes = edit(action.changes ?? [], action);
  await document.update({ [at.path]: actions });
}

/** Add a change row with the first stat the action offers. */
export function onAddActionChange(event, target) {
  return editChanges(this.document, target, (changes, action) => [...changes, { ...ACTION_CHANGE_FIELDS, key: changeChoices(action).groups[0]?.options[0]?.[0] ?? "" }]);
}

/** Delete the change row that was clicked. */
export function onDeleteActionChange(event, target) {
  const row = Number(target.dataset.change);
  return editChanges(this.document, target, (changes) => changes.filter((change, i) => i !== row));
}
