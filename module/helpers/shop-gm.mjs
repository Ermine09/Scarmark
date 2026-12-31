/**
 * Shops, the GM's side. A player's client cannot read or change the items of a shop, so it asks the active GM (helpers/gm-relay.mjs): `shopOpen` answers with what the shop shows, `shopTrade` makes a trade. The GM's client works the prices out again from the shop itself; what the client says about prices and sums is never believed. The rules are rules/shop.mjs and rules/money.mjs.
 */
import { SYSTEM_ID, QUERIES } from "../constants.mjs";
import { COIN_TAG, COIN_PACK, COIN_CHANGE_VALUES, SHOP_ITEM_TYPES } from "../config/index.mjs";
import { isOpenAt, isOffered, isPurchasable, isTaken, sellPrice, tradeTotals, marksOf, defaultPayment, paymentWith, changeCoins, coinPiles, spreadCoins, wholeCount } from "../rules/index.mjs";
import { documentFor, asPlayer, askerOf, ownedCharacter, refusal, transferFailed } from "./gm-relay.mjs";
import { locked, setItemQuantity, stackCopyOf } from "./inventory.mjs";
import { speak, cardHtml, cardLine, cardText, actorName } from "./chat.mjs";
import { esc } from "./escape.mjs";
import { worldNow } from "./world-time.mjs";
import { itemTooltipModel } from "./item-tooltip.mjs";
import { appliedDeals, spendDeals } from "./shop-deals.mjs";

/** A loose item that can be traded: a stackable type, not in a container. */
export const isTradable = (item) => SHOP_ITEM_TYPES.includes(item.type) && !item.system.container;

/** Whether an item is a coin: a gear item with the coin tag, a copy of a coin of the currencies compendium or one named like such a coin (older coins carry no tag). */
export const isCoin = (item) => item.type === "gear" && ((item.system.tags ?? []).includes(COIN_TAG)
  || String(item._stats?.compendiumSource ?? "").startsWith(`Compendium.${COIN_PACK}.`)
  || Array.from(game.packs?.get(COIN_PACK)?.index ?? [], entry => entry.name).includes(item.name));

/** The species of a customer's character (the race of a character, the species of a creature) as the price rules read it. */
export const speciesOf = (actor) => String(actor.system.race ?? actor.system.species ?? "").trim();

/** Who is buying or selling, for the percentages of a price. */
export const buyerOf = (character) => ({ characterUuid: character.uuid, species: speciesOf(character) });

/** An item as the rules read it. */
export const shopItemOf = (item) => ({
  id: item.id,
  name: item.name,
  type: item.type,
  quantity: Number(item.system.quantity) || 0,
  value: Number(item.system.value) || 0,
  tags: item.system.tags ?? [],
  shop: item.getFlag(SYSTEM_ID, "shop") ?? {}
});

/** The shop as the rules read it (its data without the description); it is closed outside its hours by the time of the world now. */
export function shopDataOf(actor) {
  const data = actor.system.toObject();
  delete data.description;
  const { hour, minute } = worldNow();
  data.closed = !isOpenAt(data.hours, hour, minute);
  return data;
}

/** How deep an item lies: 0 loose on the person, 1 in a container, 2 in a container in a container. */
function depthOf(actor, item) {
  const seen = new Set();
  let depth = 0;
  for (let current = item; current?.system.container && !seen.has(current.id); depth += 1) {
    seen.add(current.id);
    current = actor.items.get(current.system.container);
    if (!current) break;
  }
  return depth;
}

/** The coins a character has as the shop shows them: one pile per coin value, however many stacks of it are in pockets, purses and bags (rules/money.mjs coinPiles); the id of a pile is its value. */
export const coinsOf = (actor) => coinPiles(actor.items.filter(item => isCoin(item) && Number(item.system.value) > 0)
  .map(item => ({ id: item.id, value: Number(item.system.value), count: Number(item.system.quantity) || 0, depth: depthOf(actor, item), name: item.name, img: item.img })));

/** Take `count` coins of a pile off the character: from the person first, then from the container, then from the nested one. */
export async function takeCoins(actor, pile, count) {
  for (const part of spreadCoins(pile, count)) {
    const stack = pile.stacks.find(entry => entry.id === part.id);
    await setItemQuantity(actor.items.get(part.id), stack.count - part.count);
  }
}

/** Give an actor coins ({ value, count } of each): to a stack of the same coin it has, or a new one made from the currencies compendium. */
export async function giveCoins(actor, coins) {
  for (const { value, count } of coins) {
    const have = actor.items.find(item => isCoin(item) && !item.system.container && Number(item.system.value) === value);
    if (have) {
      await have.update({ "system.quantity": (Number(have.system.quantity) || 0) + count });
      continue;
    }
    const pack = game.packs.get(COIN_PACK);
    const source = (await pack?.getDocuments())?.find(doc => Number(doc.system.value) === value);
    if (!source) throw new Error(`no coin worth ${value} in ${COIN_PACK}`);
    const copy = stackCopyOf(source, count);
    copy.system.container = "";
    copy.system.carried = true;
    copy.system.tags = [...new Set([...(copy.system.tags ?? []), COIN_TAG])];
    await actor.createEmbeddedDocuments("Item", [copy]);
  }
}

/** A sum in pfennigs as the coins that make it, written out ("1 gulden, 7 pfennig"). */
export function moneyText(amount) {
  const parts = changeCoins(amount, COIN_CHANGE_VALUES).map(coin => `${coin.count} ${game.i18n.localize(`SCARMARK.Shop.coin.${coin.value}`)}`);
  return parts.length ? parts.join(", ") : `0 ${game.i18n.localize("SCARMARK.Shop.coin.1")}`;
}

/** The shop a request names and the character that is trading, when the user owns the character. */
export async function sides(payload, options) {
  const user = askerOf(options, payload);
  if (!user) return null;
  const shop = await documentFor(payload.shopUuid, document => document?.documentName === "Actor" && document.type === "shop");
  const character = await ownedCharacter(payload.characterUuid, user);
  return character ? { user, shop, character } : null;
}

/** The shop and character a request names, with the shop's data, when the shop is open: `{ found, data }`; else `{ refused }`, the refusal to answer with ("failed" when a side is missing or cannot be read, "closed"). */
export async function openSides(payload, options) {
  let found;
  try {
    found = await sides(payload, options);
  } catch {
    return { refused: refusal("failed") };
  }
  if (!found) return { refused: refusal("failed") };
  const data = shopDataOf(found.shop);
  return data.closed ? { refused: refusal("closed") } : { found, data };
}

/** What a shop shows a customer: its percentages and rules (so the customer's client can price what they would sell), the goods on offer, the services. Refused when the shop is closed. */
export async function shopOpen(payload = {}, options) {
  const found = await sides(payload, options);
  if (!found) return refusal("failed");
  const { shop, character } = found;
  const data = shopDataOf(shop);
  if (data.closed) return refusal("closed");
  const context = buyerOf(character);
  const goods = shop.items.filter(isTradable).map(item => ({ item, plain: shopItemOf(item) })).filter(({ plain }) => isOffered(data, plain)).map(({ item, plain }) => ({
    id: item.id,
    name: item.name,
    img: item.img,
    type: item.type,
    quantity: marksOf(plain).infinite ? null : plain.quantity,
    price: sellPrice(data, plain, context),
    forSale: isPurchasable(data, plain),
    tip: itemTooltipModel(item, shop.items.contents)
  }));
  return {
    ok: true,
    shopUuid: shop.uuid,
    name: shop.name,
    img: shop.img,
    greeting: data.keeper.greeting,
    haggle: data.keeper.haggle,
    barter: !!data.barter,
    shop: { sellPercent: data.sellPercent, buyPercent: data.buyPercent, typePercents: data.typePercents, speciesPercents: data.speciesPercents, characterPercents: data.characterPercents, buys: data.buys },
    goods,
    services: data.services.map((service, index) => ({ index, ...service, tip: service.description ? { title: service.name, img: "", subtitle: "", quantity: "", badges: [], sections: [], notes: service.description } : null })).filter(service => service.quantity !== 0)
  };
}

/** The lines of a trade, worked out from the documents (never from what the client says it costs): { buy, sell, services } as the rules read them, with the documents beside them. Throws a Refused (shop-gm.mjs) with the reason. */
export function linesOf(payload, shop, character, data) {
  const buy = [];
  for (const [id, wanted] of Object.entries(payload.buy ?? {})) {
    const quantity = wholeCount(wanted);
    if (!quantity) continue;
    const item = shop.items.get(id);
    if (!item || !isTradable(item)) throw new Refused("gone");
    const plain = shopItemOf(item);
    if (!isPurchasable(data, plain)) throw new Refused("notForSale");
    if (!marksOf(plain).infinite && quantity > plain.quantity) throw new Refused("stock");
    buy.push({ item: plain, document: item, quantity });
  }
  const sell = [];
  for (const [id, wanted] of Object.entries(payload.sell ?? {})) {
    const quantity = wholeCount(wanted);
    if (!quantity) continue;
    const item = character.items.get(id);
    if (!item || !isTradable(item) || isCoin(item)) throw new Refused("gone");
    const plain = shopItemOf(item);
    if (!isTaken(data, plain)) throw new Refused("notTaken");
    if (quantity > plain.quantity) throw new Refused("stock");
    sell.push({ item: plain, document: item, quantity });
  }
  const services = [];
  for (const [index, wanted] of Object.entries(payload.services ?? {})) {
    const quantity = wholeCount(wanted);
    if (!quantity) continue;
    const service = data.services[Number(index)];
    if (!service || (service.quantity >= 0 && quantity > service.quantity)) throw new Refused("stock");
    services.push({ service, index: Number(index), quantity });
  }
  return { buy, sell, services };
}

/** A refusal of a trade that is thrown up to the card or request that answers it, with the reason (the end of SCARMARK.Shop.refused.<reason>). */
export class Refused extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

/** The reason to refuse with for whatever was thrown: the reason of a Refused, else "failed". */
export const reasonOf = (error) => (error instanceof Refused ? error.reason : "failed");

/** A copy of a stack made for the other side of a trade: its own quantity, loose, carried, without the marks of the shop. */
export function tradeCopy(item, quantity) {
  const copy = stackCopyOf(item, quantity);
  copy.system.container = "";
  copy.system.carried = true;
  if (copy.flags?.[SYSTEM_ID]) delete copy.flags[SYSTEM_ID].shop;
  return copy;
}

/** Take `quantity` off a stack: it is lowered, or deleted when nothing is left. An endless stack stays as it is. */
export const takeOff = (item, quantity, endless = false) => (endless ? undefined : setItemQuantity(item, (Number(item.system.quantity) || 0) - quantity));

/** The chat card of a trade. */
function tradeCard({ shop, character, buy, sell, services, totals, paid, change, tip }) {
  const lines = [];
  const names = (rows, name) => rows.map(row => `${row.quantity > 1 ? `${row.quantity}× ` : ""}${name(row)}`).join(", ");
  if (buy.length) lines.push(cardLine(cardText("SCARMARK.Shop.card.bought", { who: actorName(character.name), what: names(buy, row => row.item.name), shop: actorName(shop.name) })));
  if (sell.length) lines.push(cardLine(cardText("SCARMARK.Shop.card.sold", { who: actorName(character.name), what: names(sell, row => row.item.name), shop: actorName(shop.name) })));
  if (services.length) lines.push(cardLine(cardText("SCARMARK.Shop.card.services", { who: actorName(character.name), what: names(services, row => row.service.name) })));
  if (paid.length) lines.push(cardLine(esc(game.i18n.format("SCARMARK.Shop.card.paid", { coins: paid.map(coin => `${coin.count}× ${coin.name}`).join(", ") }))));
  if (change.length) lines.push(cardLine(esc(game.i18n.format("SCARMARK.Shop.card.change", { coins: change.map(coin => `${coin.count}× ${game.i18n.localize(`SCARMARK.Shop.coin.${coin.value}`)}`).join(", ") }))));
  if (totals.net < 0) lines.push(cardLine(esc(game.i18n.format("SCARMARK.Shop.card.received", { sum: moneyText(-totals.net) }))));
  if (tip) lines.push(cardLine(esc(game.i18n.format("SCARMARK.Shop.card.tip", { sum: moneyText(tip) }))));
  return cardHtml({ title: esc(game.i18n.format("SCARMARK.Shop.card.title", { shop: shop.name })), body: lines.join("") });
}

/**
 * Make a trade. The payload: shopUuid, characterUuid, `buy` ({ item id of the shop: quantity }), `sell` ({ item id of the character: quantity }), `services` ({ index: quantity }), `tip` (pfennigs) `deals` (the ids of the accepted bargain cards whose prices hold, helpers/shop-bargain.mjs) and, when the player chose the coins, `coins` ({ coin value in pfennigs: count }; the coins of one value are taken from the person first, then from the containers); without it the system picks the coins (rules/money.mjs defaultPayment). Answers { ok: true } or { ok: false, reason }.
 */
export async function shopTrade(payload = {}, options) {
  const open = await openSides(payload, options);
  if (open.refused) return open.refused;
  const { found, data } = open;
  const { shop, character } = found;
  let lines;
  try {
    lines = linesOf(payload, shop, character, data);
  } catch (error) {
    return refusal(reasonOf(error));
  }
  const { buy, sell, services } = lines;
  if (!buy.length && !sell.length && !services.length) return refusal("empty");
  const context = buyerOf(character);
  const tip = wholeCount(payload.tip);
  const totals = tradeTotals(data, { buy, sell, services, tip }, context);
  const deals = await appliedDeals(payload, found, data, lines, context);
  totals.net += deals.delta;
  const purse = coinsOf(character);
  const payment = totals.net > 0 ? (payload.coins ? paymentWith(totals.net, purse, payload.coins, COIN_CHANGE_VALUES) : defaultPayment(totals.net, purse, COIN_CHANGE_VALUES)) : null;
  if (payment && !payment.ok) return refusal("poor");
  const paid = payment ? purse.filter(pile => payment.used[pile.id]).map(pile => ({ ...pile, count: payment.used[pile.id] })) : [];
  const change = payment ? payment.change : (totals.net < 0 ? changeCoins(-totals.net, COIN_CHANGE_VALUES) : []);
  try {
    await locked([shop, character], () => moveTrade({ shop, character, data, lines, paid, change }));
  } catch (error) {
    console.warn("Scarmark | shop: the trade failed", error);
    return transferFailed(error);
  }
  await spendDeals(deals.messages);
  await speak(character, tradeCard({ shop, character, buy, sell, services, totals, paid, change, tip }));
  return { ok: true, net: totals.net };
}

/**
 * The moves of a trade, inside the lock: the coins are taken first, then the goods and services change hands and the change is given; when a later step fails everything done so far is undone (the goods back where they were, the coins given back) and the error goes on (the caller tells the user).
 */
async function moveTrade({ shop, character, data, lines: { buy, sell, services }, paid, change }) {
  for (const coin of paid) await takeCoins(character, coin, coin.count);
  // How to take back each step done, in the order done.
  const undo = [];
  /** A copy of the stack for `to`; taken back by deleting what was made. */
  const give = async (to, row) => {
    const made = await to.createEmbeddedDocuments("Item", [tradeCopy(row.document, row.quantity)]);
    undo.push(() => to.deleteEmbeddedDocuments("Item", made.map(item => item.id)));
  };
  /** The stack lowered or deleted; taken back by its old quantity, or by making it again when it was deleted. An endless stack is not touched. */
  const lower = async (row, endless = false) => {
    if (endless) return;
    const { document } = row;
    const holder = document.parent;
    const before = { ...document.toObject(), _id: document.id };
    await takeOff(document, row.quantity);
    undo.push(() => (holder.items.has(before._id) ? setItemQuantity(holder.items.get(before._id), before.system.quantity) : holder.createEmbeddedDocuments("Item", [before], { keepId: true })));
  };
  try {
    for (const row of buy) {
      await give(character, row);
      await lower(row, marksOf(row.item).infinite);
    }
    for (const row of sell) {
      await give(shop, row);
      await lower(row);
    }
    for (const row of services) {
      if (row.service.quantity >= 0) {
        await shop.update({ "system.services": data.services.map((service, index) => (index === row.index ? { ...service, quantity: service.quantity - row.quantity } : service)) });
        undo.push(() => shop.update({ "system.services": data.services }));
      }
    }
    if (change.length) await giveCoins(character, change);
  } catch (error) {
    console.error("Scarmark | shop: a trade failed halfway, the goods and the coins are given back", error);
    for (const back of undo.reverse()) {
      try { await back(); } catch (rollback) { console.error("Scarmark | shop: a step of the trade could not be taken back", rollback); }
    }
    if (paid.length) await giveCoins(character, paid.map(coin => ({ value: coin.value, count: coin.count })));
    throw error;
  }
}

/** The requests as a player's client makes them (a GM's client runs them at once). */
export const requestShopOpen = asPlayer(shopOpen, QUERIES.shopOpen);
export const requestShopTrade = asPlayer(shopTrade, QUERIES.shopTrade);
