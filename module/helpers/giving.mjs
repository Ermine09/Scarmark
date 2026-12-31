/**
 * Giving an item to a character somebody else owns. An item (or a container with everything in it) dragged from your inventory onto the token of such a character on the map, or onto their open sheet, is not moved: the owner of that character is asked "X is giving you Y. Accept?", and only when they say yes the GM moves it (the GM's client does what the players may not: createEmbeddedDocuments on an actor they do not own, containerTransfer of helpers/inventory.mjs).
 */
import { QUERIES } from "../constants.mjs";
import { GIVE_WAIT_MS } from "../config/index.mjs";
import { giveProblem, receiverOf, descendantsOf } from "../rules/index.mjs";
import { gmDoes, documentFor } from "./gm-relay.mjs";
import { groupOf } from "./group.mjs";
import { carrierOf } from "./carrying.mjs";
import { runLocked, containerTransfer } from "./inventory.mjs";
import { speak, cardHtml, cardLine, cardText, actorName } from "./chat.mjs";
import { warn, fail } from "./notify.mjs";
import { localizer } from "./i18n.mjs";
import { esc } from "./escape.mjs";
import { askYesNo } from "./confirm.mjs";

const T = localizer("SCARMARK.Give");

/** Why the item of an actor cannot be given to another actor ("" when it can, rules/giving.mjs). */
const problemOf = (item, target) => giveProblem({ source: item.parent, target, item, items: item.parent.items.contents });

/** Whether this user may offer the item to the actor: it is in an inventory the user owns, the actor is somebody else's, and the item can be given. */
export const canGiveTo = (item, target) => item?.parent?.documentName === "Actor" && target?.documentName === "Actor" && item.parent.isOwner && !target.isOwner && problemOf(item, target) === "";

/** The GM owns every actor, so there is nobody to ask: an item dropped on a token goes straight to its actor (the sheets keep their own drops). */
const canPlaceOn = (item, target) => game.user.isGM && item?.parent?.documentName === "Actor" && target?.documentName === "Actor" && problemOf(item, target) === "";

/** Why a token cannot be given anything: "riding" (it sits on a carrier, who is the one to give to) or "grouped" (it is chained to others by the Solidify group; release it first). "" when nothing stops it; the one that carries or leads is not stopped by the others. */
const blockOf = (token) => (carrierOf(token) ? "riding" : groupOf(token).length ? "grouped" : "");

/** Why the actor cannot be given anything: the reason of its token (the one dropped on, else every token of it on this scene must be stopped). */
export function blockedFor(target, token) {
  const tokens = token ? [token] : target.getActiveTokens(false, true).filter(other => other.parent === canvas.scene);
  const reasons = tokens.map(blockOf);
  return reasons.length && reasons.every(Boolean) ? reasons[0] : "";
}

/** The token document under a point of the map whose actor the item can be given to; null when there is none (the drop is an ordinary one then). A token that is free is preferred to one that is stopped (a rider sits under its carrier). */
export function giveTargetAt(item, board, { x, y }) {
  const hits = (board.tokens?.placeables ?? []).filter(token => token.visible && token.actor && token.bounds.contains(x, y)).sort((a, b) => !!blockOf(a.document) - !!blockOf(b.document) || b.document.sort - a.document.sort);
  const hit = hits[0];
  return hit && (canGiveTo(item, hit.actor) || canPlaceOn(item, hit.actor)) ? hit.document : null;
}

/** What is given with an item: how many items sit inside it (a container) and its name with the quantity of a stack ("3x Arrow"). */
const describeGift = (item) => ({
  inside: descendantsOf(item.parent.items.contents, item.id).length,
  label: `${Number(item.system?.quantity) > 1 ? `${item.system.quantity}x ` : ""}${item.name}`
});

/** The GM's side (or this client when it is the GM's): move the item with everything in it to the receiver. Only the owner of the item may give it, and only what can be given. */
async function performGive({ itemUuid, targetUuid }, asker) {
  const item = await documentFor(itemUuid, document => document?.documentName === "Item" && document.parent?.documentName === "Actor");
  const target = await documentFor(targetUuid, document => document?.documentName === "Actor");
  const source = item.parent;
  const problem = !asker || !source.testUserPermission(asker, "OWNER") ? "notYours" : problemOf(item, target);
  if (problem) throw new Error(T(`problem.${problem}`, { item: item.name, target: target.name }));
  await runLocked([source, target], () => containerTransfer(source, target, item.id, ""));
  return true;
}

/** The query the GM answers after the offer was accepted (the asker is the user Foundry says sent it, never one the payload names). */
export const handleGive = (payload, options) => performGive(payload, options?.user);

/** The receiving side: the question "X is giving you Y. Accept?" for the owner of the actor. Everything it says is read from the documents, not from the payload, and an offer is only shown when the sender really owns the item and this user really owns the receiver. The answer is true only for Accept. */
export async function handleOffer(payload, options) {
  const sender = options?.user;
  const item = await fromUuid(payload?.itemUuid);
  const target = await fromUuid(payload?.targetUuid);
  if (!sender || item?.documentName !== "Item" || item.parent?.documentName !== "Actor" || target?.documentName !== "Actor") return false;
  if (!item.parent.testUserPermission(sender, "OWNER") || !target.testUserPermission(game.user, "OWNER") || problemOf(item, target)) return false;
  const { inside, label } = describeGift(item);
  const text = T("offer", { giver: item.parent.name, target: target.name, item: label, inside: inside ? T("inside", { count: inside }) : "" });
  return askYesNo({ title: T("offerTitle"), text, yes: T("accept"), no: T("decline") });
}

/** The chat card of a gift that was made: the item with its picture, quantity and what was in it, who gave it to whom. Built before the move, while the item is still there to read. */
function giftCard(item, target) {
  const { inside, label } = describeGift(item);
  const line = cardText("SCARMARK.Give.cardLine", { giver: actorName(item.parent.name), target: actorName(target.name), item: label });
  const body = cardLine(line) + (inside ? cardLine(esc(T("cardInside", { count: inside })), "effect-hint") : "");
  return cardHtml({ title: esc(T("cardTitle")), body });
}

/**
 * Offer an item to a character somebody else owns: ask the owner and, when they accept, have it moved. Tells the giver what happened.
 *
 * @param {Item} item the item of the giver (a container goes with its contents)
 * @param {Actor} target the receiving actor
 * @param {TokenDocument} [token] the token it was dropped on (a map drop)
 */
export async function offerItem(item, target, token = null) {
  const problem = problemOf(item, target) || blockedFor(target, token);
  if (problem) return void warn(`SCARMARK.Give.problem.${problem}`, { item: item.name, target: target.name });
  if (target.isOwner) return void (await handOver(item, target, giftCard(item, target)));
  const receiver = receiverOf(game.users.map(user => ({ id: user.id, isGM: user.isGM, active: user.active, owns: target.testUserPermission(user, "OWNER") })));
  if (!receiver.id) return void warn("SCARMARK.Give.offline", { name: target.name });
  const [itemName, card] = [item.name, giftCard(item, target)];
  ui.notifications.info(T("asked", { name: target.name, item: itemName }));
  let accepted;
  try {
    accepted = (await game.users.get(receiver.id).query(QUERIES.giveOffer, { itemUuid: item.uuid, targetUuid: target.uuid }, { timeout: GIVE_WAIT_MS })) === true;
  } catch (error) {
    // No answer in time, or the other client failed: not the same as "declined", so the giver is told what went wrong.
    return void fail("asking for the answer to a gift", "SCARMARK.Give.failed", error);
  }
  if (!accepted) return void warn("SCARMARK.Give.declined", { name: target.name, item: itemName });
  await handOver(item, target, card);
}

/** Move the item (the GM's client does it, or asks the GM to) and post the card when it was done; when the GM is the giver nothing is said in the chat. */
async function handOver(item, target, card) {
  const source = item.parent;
  try {
    if (await gmDoes(payload => performGive(payload, game.user), QUERIES.giveItem, { itemUuid: item.uuid, targetUuid: target.uuid }) && !game.user.isGM) await speak(source, card);
  } catch (error) {
    fail("give", "SCARMARK.Give.failed", error);
  }
}
