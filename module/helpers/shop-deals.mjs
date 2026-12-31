/**
 * The prices a GM accepted in a bargain (helpers/shop-bargain.mjs) and the trade that uses them. A trade names the accepted bargain cards (`deals`); the GM's client reads each card itself, never what the customer says it holds: the card must be accepted, not used yet, from this customer, character and shop, and the line of the trade must have the quantity the bargain was about. A line that does not match keeps its list price. Once the trade is made the cards are used up.
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { sellPrice, buyPrice, dealDelta, priceInPfennigs } from "../rules/index.mjs";

/** The message of an accepted bargain card that may still be used by this customer in this shop, or null. */
function usable(id, { shop, character, user }) {
  const message = game.messages.get(id);
  const flag = message?.getFlag(SYSTEM_ID, FLAGS.shopBargain);
  if (!flag || flag.done !== "accept" || flag.used) return null;
  if (flag.shopUuid !== shop.uuid || flag.characterUuid !== character.uuid || flag.userId !== user.id) return null;
  return { message, flag };
}

/**
 * What the accepted prices do to a trade.
 *
 * @param {object} payload the trade (`deals`: ids of bargain cards)
 * @param {{shop: Actor, character: Actor, user: User}} found
 * @param {object} data the shop as the rules read it
 * @param {{buy: object[], sell: object[], services: object[]}} lines the lines of the trade (helpers/shop-gm.mjs linesOf)
 * @param {object} context who is buying (shop-gm.mjs buyerOf)
 * @returns {Promise<{delta: number, messages: ChatMessage[]}>} the change of the sum the customer pays, and the cards whose price was used
 */
export async function appliedDeals(payload, found, data, { buy = [], sell = [], services = [] }, context) {
  const lists = {
    buy: new Map(buy.map(line => [line.document.id, { quantity: line.quantity, total: sellPrice(data, line.item, context) * line.quantity }])),
    sell: new Map(sell.map(line => [line.document.id, { quantity: line.quantity, total: buyPrice(data, line.item, context) * line.quantity }])),
    service: new Map(services.map(line => [String(line.index), { quantity: line.quantity, total: priceInPfennigs(line.service.price) * line.quantity }]))
  };
  const taken = new Set();
  let delta = 0;
  const messages = [];
  for (const id of new Set(payload.deals ?? [])) {
    const deal = usable(id, found);
    if (!deal) continue;
    let used = false;
    for (const { basket, id: lineId, quantity, offer } of deal.flag.lines) {
      const line = lists[basket]?.get(String(lineId));
      const key = `${basket}:${lineId}`;
      if (!line || taken.has(key) || !Number.isFinite(offer) || line.quantity !== quantity) continue;
      taken.add(key);
      delta += dealDelta(basket, line.total, Math.max(0, Math.trunc(offer)));
      used = true;
    }
    if (used) messages.push(deal.message);
  }
  return { delta, messages };
}

/** The cards whose prices a trade used are used up. */
export const spendDeals = (messages) => Promise.all(messages.map(message => message.update({ [`flags.${SYSTEM_ID}.${FLAGS.shopBargain}.used`]: true })
  .catch(error => console.warn("Scarmark | shop: a used bargain card could not be marked", error))));
