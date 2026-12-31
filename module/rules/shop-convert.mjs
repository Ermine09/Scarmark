/**
 * A shop made from an Item Piles merchant (helpers/shop-convert.mjs reads the documents, this works out the data). `pile` is the flag data of the merchant actor (flags.item-piles.data); an item is `{ id, name, type, quantity, value, tags, itemPiles }` with `itemPiles` the flag data of the item (flags.item-piles.item).
 *
 * Item Piles multiplies the modifiers of the merchant, of the item type and of the buyer, unless an entry says `override`, which replaces what came before; the shop multiplies them always, so an override becomes the percentage that gives the same product. Its "buy" is the customer buying from the merchant (our sell percent), its "sell" the customer selling to it (our buy percent).
 *
 * Pure: no Foundry globals.
 */
import { SHOP_ITEM_TYPES, COIN_TAG } from "../config/index.mjs";
import { nameKey } from "./names.mjs";

const percent = (modifier) => Math.max(0, Math.round((Number(modifier) || 0) * 100));

/** The percentage of an entry that, multiplied with `base`, gives what Item Piles gives: the entry itself, or for an override the ratio to what it replaces. */
function relative(entry, kind, base) {
  const value = Number(entry[`${kind}PriceModifier`]);
  if (!Number.isFinite(value)) return null;
  if (!entry.override) return percent(value);
  return base > 0 ? percent(value / base) : null;
}

/** The goods (`{ name }`) a shop does not hold yet, by name (case and the spaces around do not matter); a name that comes twice is taken once. */
export function missingGoods(haveNames, goods) {
  const have = new Set(haveNames.map(nameKey));
  return goods.filter(good => {
    if (have.has(nameKey(good.name))) return false;
    have.add(nameKey(good.name));
    return true;
  });
}

/**
 * @param {object} pile the flag data of the merchant
 * @param {object[]} items the items of the merchant actor
 * @returns {{system: object, marks: Object<string, object>, goods: string[], notes: string[]}} `system` the data of the shop, `marks` the shop marks by item id, `goods` the ids of the items that are goods; items that are not goods are services (in `system.services`) or left out (told in `notes`, each `{ key, ...data }` for SCARMARK.Shop.convert.note.<key>)
 */
export function shopFromPile(pile = {}, items = []) {
  const notes = [];
  const sellBase = Number.isFinite(Number(pile.buyPriceModifier)) ? Number(pile.buyPriceModifier) : 1;
  const buyBase = Number.isFinite(Number(pile.sellPriceModifier)) ? Number(pile.sellPriceModifier) : 0.5;
  const system = { closed: !!pile.closed, sellPercent: percent(sellBase), buyPercent: percent(buyBase), typePercents: [], characterPercents: [], services: [], buys: { all: buyBase > 0 } };

  for (const entry of pile.itemTypePriceModifiers ?? []) {
    if (!SHOP_ITEM_TYPES.includes(entry.type)) {
      notes.push({ key: "typeLeftOut", name: entry.type === "custom" ? entry.category : entry.type });
      continue;
    }
    system.typePercents.push({ type: entry.type, sell: relative(entry, "buy", sellBase), buy: relative(entry, "sell", buyBase) });
  }
  for (const entry of pile.actorPriceModifiers ?? []) {
    if (!entry.actorUuid) continue;
    system.characterPercents.push({ uuid: entry.actorUuid, name: entry.name ?? "", sell: relative(entry, "buy", sellBase), buy: relative(entry, "sell", buyBase) });
  }
  if (pile.openTimes?.enabled) notes.push({ key: "openingHours" });

  const marks = {};
  const goods = [];
  for (const item of items) {
    const data = item.itemPiles ?? {};
    if ((item.tags ?? []).includes(COIN_TAG)) continue;
    const endless = data.infiniteQuantity === "yes" || (data.infiniteQuantity !== "no" && !!pile.infiniteQuantity);
    if (data.isService) {
      system.services.push({ name: item.name, description: "", price: Math.ceil((Number(item.value) || 0) * (system.sellPercent / 100)), quantity: endless ? -1 : Math.max(0, Number(item.quantity) || 0) });
      continue;
    }
    if (!SHOP_ITEM_TYPES.includes(item.type)) {
      notes.push({ key: "itemLeftOut", name: item.name, type: item.type });
      continue;
    }
    goods.push(item.id);
    marks[item.id] = { ...(data.hidden ? { hidden: true } : {}), ...(data.notForSale ? { notForSale: true } : {}), ...(endless ? { infinite: true } : {}) };
    if (data.prices?.length && !data.disableNormalCost) notes.push({ key: "ownPrices", name: item.name });
    if (data.cantBeSoldToMerchants) notes.push({ key: "notSoldToShop", name: item.name });
  }
  return { system, marks, goods, notes };
}
