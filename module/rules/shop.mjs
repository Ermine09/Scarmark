/**
 * The rules of a shop: what it sells, what it takes, and at what price. Prices are whole pfennigs (rules/money.mjs). The shop's own stock is real items; a shop only decides which of them it offers and what it asks.
 *
 * An item here is `{ id, name, type, quantity, value, tags, shop }`: `value` the price of one unit, `shop` the shop's own marks on the item ({ hidden, notForSale, infinite, price } - `price` a price of its own, which no percentage changes). A rule is `{ names, tags, types, minPrice, maxPrice }`: an item passes when it passes every part the rule has, and a part with a list passes an item that is on the list (a name part: that has the text in its name).
 *
 * Pure: no Foundry globals.
 */
import { wholeCount } from "./money.mjs";
import { nameKey } from "./names.mjs";

/** The minutes since midnight of a time typed as "HH:MM", or null when it is not one. */
const minutesOf = (text) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? "").trim());
  return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * Whether a shop is open at a time of day (the world time of the Scarmark clock). `hours` is { from, to } as "HH:MM"; a shop with one of them empty (or both the same) is always open, one whose `to` is before its `from` stays open past midnight. The shop is open from the minute `from` up to, not including, the minute `to`.
 */
export function isOpenAt(hours, hour, minute = 0) {
  const from = minutesOf(hours?.from);
  const to = minutesOf(hours?.to);
  if (from === null || to === null || from === to) return true;
  const now = Math.trunc(hour) * 60 + Math.trunc(minute);
  return from < to ? now >= from && now < to : now >= from || now < to;
}

/** Whether a rule says anything at all. */
export const ruleActive = (rule) => !!rule && ((rule.names?.length ?? 0) > 0 || (rule.tags?.length ?? 0) > 0 || (rule.types?.length ?? 0) > 0 || Number.isFinite(rule.minPrice) || Number.isFinite(rule.maxPrice));

/** Whether an item passes a rule (an empty rule passes everything). */
export function ruleMatches(rule, item) {
  if (!ruleActive(rule)) return true;
  const value = Number(item.value) || 0;
  if (rule.names?.length && !rule.names.some(name => String(item.name ?? "").toLowerCase().includes(String(name).toLowerCase()))) return false;
  if (rule.tags?.length && !rule.tags.some(tag => (item.tags ?? []).includes(tag))) return false;
  if (rule.types?.length && !rule.types.includes(item.type)) return false;
  if (Number.isFinite(rule.minPrice) && value < rule.minPrice) return false;
  if (Number.isFinite(rule.maxPrice) && value > rule.maxPrice) return false;
  return true;
}

/** The marks of the shop on an item, with their defaults. */
export const marksOf = (item) => ({ hidden: false, notForSale: false, infinite: false, price: null, ...(item.shop ?? {}) });

/** Whether two species are the same (case and the spaces around do not matter). */
const sameSpecies = (a, b) => nameKey(a) !== "" && nameKey(a) === nameKey(b);

/** The multiplier of a price: the shop's percentage, then the one of the item type, then the one of the species of the buyer or seller (and the older one of the character itself), each only when it exists. `kind` is "sell" (the shop sells) or "buy" (the shop buys). */
export function multiplierFor(shop, kind, { type, characterUuid, species } = {}) {
  const percent = (entry) => (Number.isFinite(entry?.[kind]) ? entry[kind] / 100 : 1);
  const base = Number.isFinite(shop[`${kind}Percent`]) ? shop[`${kind}Percent`] / 100 : 1;
  return base * percent((shop.typePercents ?? []).find(entry => entry.type === type)) * percent((shop.speciesPercents ?? []).find(entry => sameSpecies(entry.species, species))) * percent((shop.characterPercents ?? []).find(entry => entry.uuid === characterUuid));
}

/** Whether the shop shows this item: open, not hidden, and passing its sell rule; an item that is gone (and not endless) is not shown. */
export function isOffered(shop, item) {
  const marks = marksOf(item);
  if (shop.closed || marks.hidden) return false;
  if (!marks.infinite && !(Number(item.quantity) > 0)) return false;
  return ruleMatches(shop.sells, item);
}

/** Whether the item can be bought now: offered and not marked not for sale (those are shown, but locked). */
export const isPurchasable = (shop, item) => isOffered(shop, item) && !marksOf(item).notForSale;

/** The price of one unit the shop asks, in whole pfennigs, rounded up. */
export function sellPrice(shop, item, context = {}) {
  const { price } = marksOf(item);
  if (Number.isFinite(price)) return Math.max(0, Math.ceil(price));
  return Math.max(0, Math.ceil((Number(item.value) || 0) * multiplierFor(shop, "sell", { ...context, type: item.type })));
}

/** Whether the shop takes this item from a customer. A shop takes nothing unless it takes all (`buys.all`) or has a rule that says something. */
export function isTaken(shop, item) {
  if (shop.closed) return false;
  if (!(Number(item.quantity) > 0) || (Number(item.value) || 0) <= 0) return false;
  return !!shop.buys?.all || (ruleActive(shop.buys) && ruleMatches(shop.buys, item));
}

/** The price of one unit the shop pays, in whole pfennigs, rounded down. */
export const buyPrice = (shop, item, context = {}) => Math.max(0, Math.floor((Number(item.value) || 0) * multiplierFor(shop, "buy", { ...context, type: item.type })));

/** What a price agreed in a bargain does to the sum of a trade: above 0 the customer pays more than the list says. `kind` is "sell" for an item the customer sells to the shop (the shop pays the agreed sum instead of the list one), anything else for goods and services the customer buys. */
export const dealDelta = (kind, listTotal, agreed) => (kind === "sell" ? listTotal - agreed : agreed - listTotal);

/**
 * The sums of a trade. `buy` and `sell` are lines `{ item, quantity }` (what the customer buys from the shop, what they sell to it), `services` lines `{ service, quantity }`.
 *
 * @returns {{bought: number, services: number, sold: number, tip: number, net: number}} `net` above 0 is what the customer pays, below 0 what the shop pays them
 */
export function tradeTotals(shop, { buy = [], sell = [], services = [], tip = 0 }, context = {}) {
  const bought = buy.reduce((sum, line) => sum + sellPrice(shop, line.item, context) * line.quantity, 0);
  const serviced = services.reduce((sum, line) => sum + Math.max(0, Math.ceil(Number(line.service.price) || 0)) * line.quantity, 0);
  const sold = sell.reduce((sum, line) => sum + buyPrice(shop, line.item, context) * line.quantity, 0);
  const given = wholeCount(tip);
  return { bought, services: serviced, sold, tip: given, net: bought + serviced + given - sold };
}
