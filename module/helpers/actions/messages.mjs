/** The "send message" actions: a text posted to the chat in the card of the item. */
import { ACTION_RESULTS, ACTION_TRIGGERS } from "../../config/index.mjs";
import { isMessageAction } from "../../rules/index.mjs";
import { addCard, forEachAction, DONE, SKIPPED } from "./shared.mjs";

/** One "send message" action: its text goes into the card of the run ("<actor> used <item>. <message>"). `{character}` in the text is the name of the character the actions act as ("Watch your step, {character}!"). */
export function messageAction({ trigger, run }, action, actor) {
  const { verb, plain } = ACTION_TRIGGERS[trigger] ?? {};
  if (!verb && !plain) return SKIPPED;   // a trigger with no moment to speak at (owned)
  addCard(run, ACTION_RESULTS.message, { message: action.message.trim().replaceAll("{character}", actor.name) });
  return DONE;
}

/**
 * Put the "send message" actions of `item` that fire on `trigger` into the card of the run.
 *
 * @param {object} context the run: { item, trigger, run }
 * @returns {Promise<number>} how many were added
 */
export const runMessageActions = (context) => forEachAction(context, isMessageAction, (action, actor) => messageAction(context, action, actor));
