/**
 * Barter with a shop (the Barter tab of the shop window; the shop must allow it, `system.barter`). The customer offers items of their character and names the items of the shop they would like; the GM's client works both sides out in pfennigs (what the shop would pay for the offered items, what it asks for the requested ones) and whispers a card to the GMs and the customer. The GM trades, refuses or alters the proposal with the buttons of the card (the quantities of the lines; the values are worked out again). Nothing moves until the GM presses Trade, and then both sides are checked again.
 */
import { SYSTEM_ID, FLAGS, QUERIES } from "../constants.mjs";
import { isPurchasable, sellPrice, buyPrice, marksOf, wholeCount } from "../rules/index.mjs";
import { documentFor, whisperGMsAnd, asPlayer, refusal, transferFailed } from "./gm-relay.mjs";
import { locked } from "./inventory.mjs";
import { openSides, buyerOf, isTradable, isCoin, shopItemOf, shopDataOf, tradeCopy, takeOff, moneyText, Refused, reasonOf } from "./shop-gm.mjs";
import { speak, cardHtml, cardLine, cardText, actorName } from "./chat.mjs";
import { fieldNumber } from "./form-fields.mjs";
import { esc, escAttr } from "./escape.mjs";
import { warn } from "./notify.mjs";
import { wireShopCard, shopButtons } from "./shop-cards.mjs";
import { localizer } from "./i18n.mjs";

const T = localizer("SCARMARK.Shop.barter");

/** The lines of a barter, worked out from the documents (never from what the client says): what the character gives with the value the shop puts on it and what the shop gives with the price it asks. Throws a Refused (shop-gm.mjs) with the reason. */
function barterLines({ shop, character }, data, { give = {}, take = {} }) {
  const context = buyerOf(character);
  const gives = [];
  for (const [id, wanted] of Object.entries(give)) {
    const quantity = wholeCount(wanted);
    if (!quantity) continue;
    const item = character.items.get(id);
    if (!item || !isTradable(item) || isCoin(item)) throw new Refused("gone");
    const plain = shopItemOf(item);
    if (quantity > plain.quantity) throw new Refused("stock");
    gives.push({ id, document: item, name: item.name, quantity, value: buyPrice(data, plain, context) * quantity });
  }
  const takes = [];
  for (const [id, wanted] of Object.entries(take)) {
    const quantity = wholeCount(wanted);
    if (!quantity) continue;
    const item = shop.items.get(id);
    if (!item || !isTradable(item)) throw new Refused("gone");
    const plain = shopItemOf(item);
    if (!isPurchasable(data, plain)) throw new Refused("notForSale");
    if (!marksOf(plain).infinite && quantity > plain.quantity) throw new Refused("stock");
    takes.push({ id, document: item, name: item.name, quantity, value: sellPrice(data, plain, context) * quantity, endless: marksOf(plain).infinite });
  }
  if (!gives.length || !takes.length) throw new Refused("empty");
  return { gives, takes };
}

const sum = (lines) => lines.reduce((total, line) => total + line.value, 0);
const listOf = (lines) => lines.map(line => `${line.quantity > 1 ? `${line.quantity}× ` : ""}${line.name}`).join(", ");

/** The card of a proposal: what is offered for what, both values, and the buttons for the GM (or what the GM did). */
function barterCard({ shop, character, lines, done }) {
  const body = cardLine(cardText("SCARMARK.Shop.barter.line", { who: actorName(character.name), give: listOf(lines.gives), take: listOf(lines.takes) }))
    + cardLine(esc(T("offeredValue", { sum: moneyText(sum(lines.gives)) })))
    + cardLine(esc(T("requestedValue", { sum: moneyText(sum(lines.takes)) })))
    + (done ? cardLine(`<em>${esc(T(`done.${done}`))}</em>`) : "");
  const buttons = done ? "" : shopButtons({ trade: T("gm.trade"), refuse: T("gm.refuse"), alter: T("gm.alter") });
  return cardHtml({ cls: "barter-request", title: esc(game.i18n.format("SCARMARK.Shop.barter.title", { shop: shop.name })), body, buttons });
}

/** The quantities of the lines as the flag keeps them. */
const quantitiesOf = (lines) => Object.fromEntries(lines.map(line => [line.id, line.quantity]));

/** A customer proposes a barter (the GM's side of the request): the card goes to the GMs and the customer. Answers { ok: true } or { ok: false, reason }. */
export async function shopBarterPropose(payload = {}, options) {
  const open = await openSides(payload, options);
  if (open.refused) return open.refused;
  const { found, data } = open;
  if (!data.barter) return refusal("noBarter");
  let lines;
  try {
    lines = barterLines(found, data, payload);
  } catch (error) {
    return refusal(reasonOf(error));
  }
  const flag = { shopUuid: found.shop.uuid, characterUuid: found.character.uuid, give: quantitiesOf(lines.gives), take: quantitiesOf(lines.takes), done: "" };
  await speak(found.character, barterCard({ shop: found.shop, character: found.character, lines, done: "" }), { flags: { [SYSTEM_ID]: { [FLAGS.shopBarter]: flag } }, whisper: whisperGMsAnd(found.user.id) });
  return { ok: true };
}

/** The request as a player's client makes it (a GM's client runs it at once). */
export const requestShopBarter = asPlayer(shopBarterPropose, QUERIES.shopBarter);

/** The shop and the character of a card, and the lines they still make (the documents may have changed since the card was made). */
async function resolve(flag, { mustBeOpen = false } = {}) {
  const shop = await documentFor(flag.shopUuid, document => document?.documentName === "Actor" && document.type === "shop");
  const character = await documentFor(flag.characterUuid, document => document?.documentName === "Actor");
  if (!shop || !character) throw new Refused("gone");
  const data = shopDataOf(shop);
  if (mustBeOpen && data.closed) throw new Refused("closed");
  return { shop, character, data, lines: barterLines({ shop, character }, data, flag) };
}

/** Trade: both sides move, the stacks are lowered or deleted, and the trade is told in public. */
async function trade(flag) {
  const { shop, character, lines } = await resolve(flag, { mustBeOpen: true });
  try {
    await locked([shop, character], async () => {
      for (const line of lines.takes) {
        await character.createEmbeddedDocuments("Item", [tradeCopy(line.document, line.quantity)]);
        await takeOff(line.document, line.quantity, line.endless);
      }
      for (const line of lines.gives) {
        await shop.createEmbeddedDocuments("Item", [tradeCopy(line.document, line.quantity)]);
        await takeOff(line.document, line.quantity);
      }
    });
  } catch (error) {
    console.warn("Scarmark | shop: the barter failed", error);
    throw new Refused(transferFailed(error).reason);
  }
  await speak(character, cardHtml({ title: esc(game.i18n.format("SCARMARK.Shop.card.title", { shop: shop.name })), body: cardLine(cardText("SCARMARK.Shop.barter.traded", { who: actorName(character.name), give: listOf(lines.gives), take: listOf(lines.takes), shop: actorName(shop.name) })) }));
  return { shop, character, lines };
}

/** The GM changes the quantities of the lines of a proposal (0 takes a line out); the card is written again with the values worked out again. */
async function alter(message, flag) {
  const { shop, character, lines } = await resolve(flag);
  const row = (side, line) => `<div class="form-group"><label>${esc(line.name)}</label><input type="number" name="${side}.${escAttr(line.id)}" value="${line.quantity}" min="0" step="1" /></div>`;
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("alterTitle") },
    content: `<h3>${esc(T("offering"))}</h3>${lines.gives.map(line => row("give", line)).join("")}<h3>${esc(T("wanting"))}</h3>${lines.takes.map(line => row("take", line)).join("")}`,
    ok: { label: T("gm.alterOk"), callback: (event, button) => ({
      give: Object.fromEntries(lines.gives.map(line => [line.id, wholeCount(fieldNumber(button.form, `give.${line.id}`, 0))])),
      take: Object.fromEntries(lines.takes.map(line => [line.id, wholeCount(fieldNumber(button.form, `take.${line.id}`, 0))]))
    }) },
    rejectClose: false
  });
  if (!answer) return;
  const next = { ...flag, ...answer };
  const changed = barterLines({ shop, character }, shopDataOf(shop), next);
  await message.update({ content: barterCard({ shop, character, lines: changed, done: "" }), [`flags.${SYSTEM_ID}.${FLAGS.shopBarter}`]: { ...next, give: quantitiesOf(changed.gives), take: quantitiesOf(changed.takes) } });
}

/** The cards whose answer is being made: a second press waits for nothing and does nothing. */
const answering = new Set();

/** A button of a proposal card: what the GM chose. */
async function answer(message, flag, action) {
  if (flag.done || answering.has(message.id)) return undefined;
  answering.add(message.id);
  try {
    if (action === "alter") return await alter(message, flag);
    // A trade hands back its lines: once a whole stack is gone the documents cannot say them again.
    const traded = action === "trade" ? await trade(flag) : await resolve(flag).catch(() => null);
    await message.update({ [`flags.${SYSTEM_ID}.${FLAGS.shopBarter}`]: { ...flag, done: action }, ...(traded ? { content: barterCard({ ...traded, done: action }) } : {}) });
    return undefined;
  } catch (error) {
    return warn(`SCARMARK.Shop.refused.${reasonOf(error)}`);
  } finally {
    answering.delete(message.id);
  }
}

/** Wire the buttons of a proposal card (renderChatMessageHTML). */
export const wireBarterCard = (message, element) => wireShopCard(message, element, { flagKey: FLAGS.shopBarter, answer });
