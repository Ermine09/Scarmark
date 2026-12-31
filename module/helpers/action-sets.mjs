/** Action sets: an item whose actions of one trigger fall into several named sets (a rag that can be torn or used to clean) asks which set the user means; with one set (or none) it just does it. */
import { actionSetsOf } from "../rules/index.mjs";
import { pickButton } from "./alterations.mjs";

/**
 * Which set of an item's actions to run for a trigger.
 *
 * @param {Item} item
 * @param {string} trigger a key of ACTION_TRIGGERS
 * @returns {Promise<string|undefined|null>} undefined: nothing to choose, run them all; a set name ("" is the plain set); null: the user closed the question, nothing is done
 */
export async function chooseSet(item, trigger) {
  const sets = actionSetsOf(item.system.actions, trigger);
  if (sets.length < 2) return undefined;
  return pickButton({ title: item.name, choices: sets.map(set => ({ value: set, label: set || game.i18n.localize("SCARMARK.Action.plainSet") })) });
}
