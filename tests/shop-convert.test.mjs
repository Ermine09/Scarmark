// A shop made from an Item Piles merchant (rules/shop-convert.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { shopFromPile } from "../module/rules/index.mjs";

const item = (extra = {}) => ({ id: "a", name: "Sword", type: "weapon", quantity: 2, value: 100, tags: [], itemPiles: {}, ...extra });

test("shop from a merchant: the buy modifier is what the shop asks, the sell modifier what it pays", () => {
  const { system } = shopFromPile({ buyPriceModifier: 1.2, sellPriceModifier: 0.4, closed: true });
  assert.deepStrictEqual([system.sellPercent, system.buyPercent, system.closed], [120, 40, true]);
  assert.deepStrictEqual(shopFromPile({}).system.buyPercent, 50);
});

test("shop from a merchant: a type modifier multiplies, an override becomes the ratio that gives the same price", () => {
  const { system } = shopFromPile({ buyPriceModifier: 2, sellPriceModifier: 0.5, itemTypePriceModifiers: [
    { type: "weapon", buyPriceModifier: 0.5, sellPriceModifier: 1 },
    { type: "armor", override: true, buyPriceModifier: 3, sellPriceModifier: 0.25 }
  ] });
  assert.deepStrictEqual(system.typePercents, [{ type: "weapon", sell: 50, buy: 100 }, { type: "armor", sell: 150, buy: 50 }]);
});

test("shop from a merchant: a modifier for something the shop does not trade in is left out and told", () => {
  const { system, notes } = shopFromPile({ itemTypePriceModifiers: [{ type: "custom", category: "gems", buyPriceModifier: 2, sellPriceModifier: 1 }] });
  assert.strictEqual(system.typePercents.length, 0);
  assert.deepStrictEqual(notes, [{ key: "typeLeftOut", name: "gems" }]);
});

test("shop from a merchant: the modifiers for a buyer carry over", () => {
  const { system } = shopFromPile({ actorPriceModifiers: [{ actorUuid: "Actor.x", buyPriceModifier: 0.8, sellPriceModifier: 1.1 }] });
  assert.deepStrictEqual(system.characterPercents, [{ uuid: "Actor.x", name: "", sell: 80, buy: 110 }]);
});

test("shop from a merchant: hidden, not for sale and endless items get their marks; the pile can make everything endless unless an item says no", () => {
  const result = shopFromPile({ infiniteQuantity: true }, [
    item({ id: "h", itemPiles: { hidden: true } }),
    item({ id: "n", itemPiles: { notForSale: true, infiniteQuantity: "no" } }),
    item({ id: "e", itemPiles: { infiniteQuantity: "yes" } })
  ]);
  assert.deepStrictEqual(result.marks.h, { hidden: true, infinite: true });
  assert.deepStrictEqual(result.marks.n, { notForSale: true });
  assert.deepStrictEqual(result.marks.e, { infinite: true });
  assert.deepStrictEqual(result.goods, ["h", "n", "e"]);
});

test("shop from a merchant: a service becomes a service of the shop, not a good; coins are left out and a container is a good", () => {
  const result = shopFromPile({ buyPriceModifier: 1.5 }, [
    item({ id: "s", name: "Mercenary", value: 200, quantity: 3, itemPiles: { isService: true } }),
    item({ id: "c", name: "Gulden", type: "gear", tags: ["coin"] }),
    item({ id: "b", name: "Backpack", type: "container" })
  ]);
  assert.deepStrictEqual(result.system.services, [{ name: "Mercenary", description: "", price: 300, quantity: 3 }]);
  assert.deepStrictEqual(result.goods, ["b"]);
  assert.deepStrictEqual(result.notes, []);
});

test("shop from a merchant: prices of an item's own in other things are told, and opening hours too", () => {
  const result = shopFromPile({ openTimes: { enabled: true } }, [item({ itemPiles: { prices: [{ type: "item" }] } })]);
  assert.strictEqual(result.notes.length, 2);
});

import { missingGoods } from "../module/rules/index.mjs";

test("shop from a merchant: a shop that is filled again only gets the goods it does not hold, by name", () => {
  const goods = [{ name: "Sword" }, { name: " dagger " }, { name: "Sword" }, { name: "Rope" }];
  assert.deepStrictEqual(missingGoods(["sword", "Rope "], goods).map(good => good.name), [" dagger "]);
  assert.deepStrictEqual(missingGoods([], goods).map(good => good.name), ["Sword", " dagger ", "Rope"]);
  assert.deepStrictEqual(missingGoods(["a"], []), []);
});
