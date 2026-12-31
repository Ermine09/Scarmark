/**
 * Bargaining in a shop. A customer sends the lines of their basket with the prices they propose (a price for a whole line, in pfennigs); the GM's client works the list prices out from the documents and whispers a card to the GMs and the customer. The card goes back and forth: whoever's turn it is accepts the prices, refuses them, or alters them and sends the card back (Counter). An accepted card fixes its prices for the customer's next trade in this shop (helpers/shop-deals.mjs): the window shows them and the trade names the card. The shop's own prices never change. Everything the card shows is kept in its flag (FLAGS.shopBargain), so it is written again from it after every answer; a player cannot change a message of the GM, so the player's answers go through the GM's client.
 */
import { SYSTEM_ID, FLAGS, QUERIES } from "../constants.mjs";
import { sellPrice, buyPrice, wholeCount, priceInPfennigs } from "../rules/index.mjs";
import { openSides, linesOf, buyerOf, moneyText, reasonOf } from "./shop-gm.mjs";
import { whisperGMsAnd, asPlayer, askerOf, refusal } from "./gm-relay.mjs";
import { speak, cardHtml, cardLine } from "./chat.mjs";
import { esc, escAttr } from "./escape.mjs";
import { fieldNumber } from "./form-fields.mjs";
import { wireShopCard, shopButtons } from "./shop-cards.mjs";
import { localizer } from "./i18n.mjs";

const T = localizer("SCARMARK.Shop.bargain");
const hasOffer = (line) => Number.isFinite(line.offer);

/** The lines of a bargain as the documents say them: `lines` are { basket, id, quantity, offer } from the client; what comes out has the name and the list price of the whole line, and only lines that are possible in a trade. Throws a Refused (shop-gm.mjs) with the reason. */
function bargainLines(found, data, lines) {
  const wanted = { buy: {}, sell: {}, services: {} };
  const key = { buy: "buy", sell: "sell", service: "services" };
  for (const line of lines) if (key[line.basket] && wholeCount(line.quantity)) wanted[key[line.basket]][line.id] = wholeCount(line.quantity);
  const context = buyerOf(found.character);
  const worked = linesOf(wanted, found.shop, found.character, data);
  const given = (basket, id) => lines.find(line => line.basket === basket && String(line.id) === String(id))?.offer;
  const line = (basket, id, name, quantity, list) => {
    const offer = given(basket, id);
    return { basket, id: String(id), name, quantity, list, ...(offer === undefined || offer === null || offer === "" ? {} : { offer: wholeCount(offer) }) };
  };
  return [
    ...worked.buy.map(entry => line("buy", entry.document.id, entry.document.name, entry.quantity, sellPrice(data, entry.item, context) * entry.quantity)),
    ...worked.sell.map(entry => line("sell", entry.document.id, entry.document.name, entry.quantity, buyPrice(data, entry.item, context) * entry.quantity)),
    ...worked.services.map(entry => line("service", entry.index, entry.service.name, entry.quantity, priceInPfennigs(entry.service.price) * entry.quantity))
  ];
}

/** The card of a bargain, written from its flag: who bargains where, how easily the shopkeeper gives way, every line with its list price and the proposed one, whose turn it is, and the buttons (the wiring leaves them to the one whose turn it is). */
function bargainCard(flag) {
  const rows = flag.lines.map(line => cardLine(esc(`${line.basket === "sell" ? `${game.i18n.localize("SCARMARK.Shop.selling")}: ` : ""}${line.quantity}× ${line.name} (${moneyText(line.list)})${hasOffer(line) ? ` - ${T("offer", { sum: moneyText(line.offer) })}` : ""}`))).join("");
  const body = cardLine(esc(T("line", { who: flag.characterName, shop: flag.shopName, haggle: flag.haggle }))) + rows
    + (flag.done ? "" : cardLine(`<em>${esc(T(flag.turn === "gm" ? "turn.gm" : "turn.player", { who: flag.characterName }))}</em>`));
  const buttons = flag.done ? "" : shopButtons({ ...(flag.lines.some(hasOffer) ? { accept: T("gm.accept") } : {}), counter: T("gm.counter"), refuse: T("gm.refuse") });
  return cardHtml({ cls: "bargain-request", title: esc(T("title")), body, buttons });
}

/** A customer bargains (the GM's side of the request): the card goes to the GMs and the customer. Answers { ok: true } or { ok: false, reason }. */
export async function shopBargainPropose(payload = {}, options) {
  const open = await openSides(payload, options);
  if (open.refused) return open.refused;
  const { found, data } = open;
  let lines;
  try {
    lines = bargainLines(found, data, Array.isArray(payload.lines) ? payload.lines : []);
  } catch (error) {
    return refusal(reasonOf(error));
  }
  if (!lines.length) return refusal("empty");
  const flag = { shopUuid: found.shop.uuid, characterUuid: found.character.uuid, userId: found.user.id, shopName: found.shop.name, characterName: found.character.name, haggle: data.keeper.haggle, lines, turn: "gm", round: 1, done: "", used: false };
  await speak(found.character, bargainCard(flag), { flags: { [SYSTEM_ID]: { [FLAGS.shopBargain]: flag } }, whisper: whisperGMsAnd(found.user.id) });
  return { ok: true };
}

/** Whether a user may answer a card now: the GM when the shopkeeper's answer is awaited, the customer when theirs is. */
const mayAnswer = (flag, user) => !flag.done && (flag.turn === "gm" ? user.isGM : user.id === flag.userId);

/**
 * An answer to a bargain card (the GM's side; `messageId`, `action`: accept, refuse or counter, and for a counter `prices`: the new proposed price of every line, in order). Accept and refuse end the card; a counter writes the prices in, hands the turn to the other side and writes the card again.
 */
export async function shopBargainAnswer(payload = {}, options) {
  const user = askerOf(options, payload);
  const message = game.messages.get(payload.messageId);
  const flag = message?.getFlag(SYSTEM_ID, FLAGS.shopBargain);
  if (!user || !flag || !mayAnswer(flag, user)) return refusal("failed");
  const action = payload.action;
  if (action === "accept" ? !flag.lines.some(hasOffer) : !["refuse", "counter"].includes(action)) return refusal("failed");
  const next = action === "counter"
    ? { ...flag, lines: flag.lines.map((line, index) => ({ ...line, offer: wholeCount(payload.prices?.[index] ?? line.offer ?? line.list) })), turn: flag.turn === "gm" ? "player" : "gm", round: flag.round + 1 }
    : { ...flag, done: action };
  await message.update({ content: bargainCard(next), [`flags.${SYSTEM_ID}.${FLAGS.shopBargain}`]: next });
  return { ok: true };
}

/** The answer as the client of any user makes it (a GM's client runs it at once). */
const requestAnswer = asPlayer(shopBargainAnswer, QUERIES.shopBargainAnswer);

/** The request of a customer's bargain as a player's client makes it (a GM's client runs it at once). */
export const requestShopBargain = asPlayer(shopBargainPropose, QUERIES.shopBargain);

/** The prices of a counter: a dialog with a field for every line, starting with the price now proposed (or the list price). Returns the prices in the order of the lines, or null. */
async function askPrices(flag) {
  const rows = flag.lines.map((line, index) => `<div class="form-group"><label>${esc(`${line.quantity}× ${line.name} (${moneyText(line.list)})`)}</label><input type="number" name="price.${index}" value="${escAttr(hasOffer(line) ? line.offer : line.list)}" min="0" step="1" /></div>`).join("");
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("counterTitle") },
    content: `<p>${esc(T("counterHint"))}</p>${rows}`,
    ok: { label: T("gm.counterOk"), callback: (event, button) => flag.lines.map((line, index) => wholeCount(fieldNumber(button.form, `price.${index}`, 0))) },
    rejectClose: false
  });
  return answer ?? null;
}

/** A button of a bargain card. */
async function answer(message, flag, action) {
  if (!mayAnswer(flag, game.user)) return;
  const prices = action === "counter" ? await askPrices(flag) : undefined;
  if (action === "counter" && !prices) return;
  await requestAnswer({ messageId: message.id, action, ...(prices ? { prices } : {}) });
}

/** Wire the buttons of a bargain card (renderChatMessageHTML). */
export const wireBargainCard = (message, element) => wireShopCard(message, element, { flagKey: FLAGS.shopBargain, answer, mayAnswer: (flag) => mayAnswer(flag, game.user), doneLine: (flag) => (flag.done ? T(`done.${flag.done}`) : "") });
