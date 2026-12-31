// The rules of a shop (rules/shop.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { ruleActive, ruleMatches, multiplierFor, isOffered, isPurchasable, sellPrice, isTaken, buyPrice, tradeTotals, dealDelta, isOpenAt } from "../module/rules/index.mjs";

const item = (extra = {}) => ({ id: "i", name: "Iron sword", type: "weapon", quantity: 2, value: 100, tags: ["metal"], shop: {}, ...extra });
const shop = (extra = {}) => ({ closed: false, sellPercent: 100, buyPercent: 50, typePercents: [], characterPercents: [], sells: {}, buys: {}, services: [], ...extra });

test("shop: a rule without any part says nothing and passes everything; a part with a list needs an item on it", () => {
  assert.strictEqual(ruleActive({}), false);
  assert.strictEqual(ruleMatches({}, item()), true);
  assert.strictEqual(ruleMatches({ tags: ["metal"] }, item()), true);
  assert.strictEqual(ruleMatches({ tags: ["herb"] }, item()), false);
  assert.strictEqual(ruleMatches({ types: ["armor", "weapon"] }, item()), true);
  assert.strictEqual(ruleMatches({ names: ["SWORD"] }, item()), true);
  assert.strictEqual(ruleMatches({ names: ["axe"] }, item()), false);
});

test("shop: a rule needs every part it has, the price parts as a bottom and a top", () => {
  assert.strictEqual(ruleMatches({ tags: ["metal"], types: ["armor"] }, item()), false);
  assert.strictEqual(ruleMatches({ minPrice: 100, maxPrice: 100 }, item()), true);
  assert.strictEqual(ruleMatches({ minPrice: 101 }, item()), false);
  assert.strictEqual(ruleMatches({ maxPrice: 99 }, item()), false);
});

test("shop: the percentages of the shop, the item type and the customer multiply", () => {
  const s = shop({ sellPercent: 120, typePercents: [{ type: "weapon", sell: 50 }], characterPercents: [{ uuid: "Actor.a", sell: 50 }] });
  assert.strictEqual(multiplierFor(s, "sell", { type: "weapon", characterUuid: "Actor.a" }), 0.3);
  assert.strictEqual(multiplierFor(s, "sell", { type: "gear" }), 1.2);
});

test("shop: what the shop asks is rounded up, what it pays is rounded down, and an own price of an item is final", () => {
  const s = shop({ sellPercent: 110, buyPercent: 33 });
  assert.strictEqual(sellPrice(s, item({ value: 7 })), 8);
  assert.strictEqual(buyPrice(s, item({ value: 10 })), 3);
  assert.strictEqual(sellPrice(s, item({ shop: { price: 55 } })), 55);
});

test("shop: hidden, closed, gone and not matching items are not offered; not for sale is shown but cannot be bought; endless stock is never gone", () => {
  assert.strictEqual(isOffered(shop(), item()), true);
  assert.strictEqual(isOffered(shop(), item({ shop: { hidden: true } })), false);
  assert.strictEqual(isOffered(shop({ closed: true }), item()), false);
  assert.strictEqual(isOffered(shop(), item({ quantity: 0 })), false);
  assert.strictEqual(isOffered(shop(), item({ quantity: 0, shop: { infinite: true } })), true);
  assert.strictEqual(isOffered(shop({ sells: { tags: ["herb"] } }), item()), false);
  assert.strictEqual(isPurchasable(shop(), item({ shop: { notForSale: true } })), false);
});

test("shop: a shop takes nothing without a rule, everything when it takes all, and never what is worth nothing", () => {
  assert.strictEqual(isTaken(shop(), item()), false);
  assert.strictEqual(isTaken(shop({ buys: { all: true } }), item()), true);
  assert.strictEqual(isTaken(shop({ buys: { types: ["weapon"], minPrice: 50 } }), item()), true);
  assert.strictEqual(isTaken(shop({ buys: { types: ["armor"] } }), item()), false);
  assert.strictEqual(isTaken(shop({ buys: { all: true } }), item({ value: 0 })), false);
});

test("shop: the sums of a trade: what is bought, the services, the tip, minus what is sold", () => {
  const s = shop({ sellPercent: 100, buyPercent: 50 });
  const totals = tradeTotals(s, { buy: [{ item: item({ value: 100 }), quantity: 2 }], services: [{ service: { price: 30 }, quantity: 1 }], sell: [{ item: item({ value: 40 }), quantity: 3 }], tip: 5 });
  assert.deepStrictEqual(totals, { bought: 200, services: 30, sold: 60, tip: 5, net: 175 });
  assert.strictEqual(tradeTotals(s, { sell: [{ item: item({ value: 40 }), quantity: 3 }] }).net, -60);
});

test("shop: the percentage of a species multiplies with the others; the spelling of the species does not matter", () => {
  const s = shop({ sellPercent: 100, speciesPercents: [{ species: "Dwarf", sell: 50, buy: 120 }] });
  assert.strictEqual(multiplierFor(s, "sell", { type: "gear", species: " dwarf " }), 0.5);
  assert.strictEqual(multiplierFor(s, "buy", { type: "gear", species: "Dwarf" }), 0.5 * 1.2);
  assert.strictEqual(multiplierFor(s, "sell", { type: "gear", species: "Elf" }), 1);
  assert.strictEqual(multiplierFor(s, "sell", { type: "gear", species: "" }), 1);
});

test("shop: a price agreed in a bargain moves the sum of the trade the way the customer gains", () => {
  assert.strictEqual(dealDelta("buy", 100, 80), -20);
  assert.strictEqual(dealDelta("service", 100, 130), 30);
  assert.strictEqual(dealDelta("sell", 40, 60), -20);
});

test("shop: the hours of a shop, by the time of the world", () => {
  const day = { from: "08:00", to: "18:00" };
  assert.strictEqual(isOpenAt(day, 8, 0), true);
  assert.strictEqual(isOpenAt(day, 17, 59), true);
  assert.strictEqual(isOpenAt(day, 18, 0), false);
  assert.strictEqual(isOpenAt(day, 3, 30), false);
  const night = { from: "20:00", to: "04:00" };
  assert.strictEqual(isOpenAt(night, 23, 0), true);
  assert.strictEqual(isOpenAt(night, 3, 59), true);
  assert.strictEqual(isOpenAt(night, 12, 0), false);
  assert.strictEqual(isOpenAt({ from: "", to: "" }, 3, 0), true);
  assert.strictEqual(isOpenAt({ from: "08:00", to: "" }, 3, 0), true);
  assert.strictEqual(isOpenAt({ from: "9:00", to: "09:00" }, 3, 0), true);
  assert.strictEqual(isOpenAt(undefined, 3, 0), true);
});
