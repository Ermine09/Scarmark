/** The chat card of a run of actions: a verb plus a result ("<actor> used <item> on <target>. <target> is now <effect>."), then the other results and the rolls of the tests in the order they happened, posted at the end of the run as one message. view/action-card.mjs puts the sentences together, config/actions.mjs has the verb of each trigger. */
import { ACTION_TRIGGERS } from "../../config/index.mjs";
import { actionCardText, runCardPieces, chainOfTrace } from "../../view/action-card.mjs";
import { sayText, speak, cardHtml, cardLine } from "../chat.mjs";
import { esc, escAttr } from "../escape.mjs";
import { ownerOf } from "./shared.mjs";

/**
 * Post one chat card of an action: "<actor> used <item>[ on <target>]. <result>". Every action that does something has one, so the chat always says what was used and what it did.
 *
 * @param {string} trigger the trigger that set the action off
 * @param {Item} item the item used
 * @param {Actor} actor who speaks: the character that has the item
 * @param {object} [options]
 * @param {string} [options.result] one of ACTION_RESULTS; without it the card is only the verb ("Mara used Whetstone.")
 * @param {object} [options.data] the values of the result ({ target, effect, message })
 * @param {string|null} [options.on] the name of the one the item is used on ("used Whetstone on Knife")
 * @param {{html: string, rolls: Roll[]}|null} [options.extras] what goes under the line: the rolls of the tests of the run, with their dice
 */
function postCard(trigger, item, actor, { result = "", data = {}, on = null, extras = null } = {}) {
  const { verb, plain } = ACTION_TRIGGERS[trigger] ?? {};
  if (!verb && !plain) return undefined;
  return sayText(actor, actionCardText((key, values) => game.i18n.format(key, values), { verb, actor: actor.name, item: item.name, on }, result, data), extras ?? undefined);
}

/** The plain chat line of using or consuming an item, "<actor> used <item>.", for a trigger that announces itself (inspecting says nothing). */
export function announce(item, trigger) {
  const actor = ownerOf(item);
  return ACTION_TRIGGERS[trigger]?.announces && actor ? postCard(trigger, item, actor) : undefined;
}

/** A piece of the card one step deeper per test it waited for (the actions of a chain are indented under their test). */
const indented = (html, depth) => (depth ? `<div class="sm-chained" style="--sm-depth: ${depth}">${html}</div>` : html);

/**
 * Post what a run has to say as one card: the verb, the results and the test blocks in the order they happened (view/action-card.mjs runCardPieces), with the dice of the run. A run whose actions said nothing still says "<actor> used <item>." when the trigger announces itself. A run with a chain keeps what each action of it did on the card (`data-sm-chain`), for the tooltip of the card (helpers/item-tooltip.mjs).
 *
 * @returns {Promise<ChatMessage|null>} the card: the Action Card a macro of the run can add to (helpers/actions/action-card.mjs), or null when nothing was posted
 */
export async function postRun(trigger, item, run) {
  const actor = run.actor;
  if (!actor) return null;
  const { verb, plain, announces } = ACTION_TRIGGERS[trigger] ?? {};
  if (!verb && !plain) return null;
  const format = (key, values) => game.i18n.format(key, values);
  const pieces = runCardPieces(format, { verb, actor: actor.name, item: item.name }, run.trace, { announces });
  if (!pieces.length) return null;
  const body = pieces.map(piece => indented(piece.html ?? cardLine(esc(piece.text)), piece.depth)).join("");
  const chain = chainOfTrace(run.trace);
  return (await speak(actor, cardHtml({ body, attrs: chain ? `data-sm-chain='${escAttr(JSON.stringify(chain))}'` : "" }), { rolls: run.rolls })) ?? null;
}
