/** The chat card of a run of actions: a verb plus a result ("<actor> used <item> on <target>. <target> is now <effect>."), then the other results and the rolls of the tests in the order they happened, posted at the end of the run as one message. view/action-card.mjs puts the sentences together, config/actions.mjs has the verb of each trigger. */
import { ACTION_TRIGGERS } from "../../config/index.mjs";
import { isFemale } from "../../rules/index.mjs";
import { actionCardText, runCardPieces, chainOfTrace } from "../../view/action-card.mjs";
import { sayText, speak, cardHtml, cardLine } from "../chat.mjs";
import { esc, escAttr } from "../escape.mjs";
import { whisperGMsAnd } from "../gm-relay.mjs";
import { ownerOf } from "./shared.mjs";

/** The localized format call the card sentences are built with (view/action-card.mjs). */
const format = (key, values) => game.i18n.format(key, values);

/** The verb of a trigger's card in the form of the actor (the female form when the trigger has one and the actor is female). */
const verbOf = (trigger, actor) => {
  const { verb, verbFemale } = ACTION_TRIGGERS[trigger] ?? {};
  return isFemale(actor) && verbFemale ? verbFemale : verb;
};

/** The plain chat line of using or consuming an item, "<actor> used <item>.", for a trigger that announces itself (inspecting says nothing). */
export function announce(item, trigger) {
  const actor = ownerOf(item);
  const { plain, announces } = ACTION_TRIGGERS[trigger] ?? {};
  const verb = verbOf(trigger, actor);
  if (!announces || !actor || (!verb && !plain)) return undefined;
  return sayText(actor, actionCardText(format, { verb, actor: actor.name, item: item.name, on: null }, "", {}));
}

/** A piece of the card one step deeper per test it waited for (the actions of a chain are indented under their test). */
const indented = (html, depth) => (depth ? `<div class="sm-chained" style="--sm-depth: ${depth}">${html}</div>` : html);

/**
 * Post what a run has to say as one card: the verb, the results and the test blocks in the order they happened (view/action-card.mjs runCardPieces), with the dice of the run. The card of a secret trigger (placing a trap) is whispered to the GMs and the one who made it. A run whose actions said nothing still says "<actor> used <item>." when the trigger announces itself. A run with a chain keeps what each action of it did on the card (`data-sm-chain`), for the tooltip of the card (helpers/item-tooltip.mjs).
 *
 * @returns {Promise<ChatMessage|null>} the card: the Action Card a macro of the run can add to (helpers/actions/action-card.mjs), or null when nothing was posted
 */
export async function postRun(trigger, item, run) {
  const actor = run.actor;
  if (!actor) return null;
  const { plain, announces, secret } = ACTION_TRIGGERS[trigger] ?? {};
  const verb = verbOf(trigger, actor);
  if (!verb && !plain) return null;
  const pieces = runCardPieces(format, { verb, actor: actor.name, item: item.name }, run.trace, { announces, inOrder: run.inOrder });
  if (!pieces.length) return null;
  const body = pieces.map(piece => indented(piece.html ?? cardLine(esc(piece.text)), piece.depth)).join("");
  const chain = chainOfTrace(run.trace);
  return (await speak(actor, cardHtml({ body, attrs: chain ? `data-sm-chain='${escAttr(JSON.stringify(chain))}'` : "" }), { rolls: run.rolls, ...(secret ? { whisper: whisperGMsAnd(game.user?.id) } : {}) })) ?? null;
}
