// A trade that fails halfway (helpers/shop-gm.mjs moveTrade): the coins come back, and what should come back with them; a busy actor; endless stock, services and sold goods in a trade that works.
import "./support/foundry-stub.mjs";
import { stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { shopTrade } from "../module/helpers/shop-gm.mjs";
import { setupShopWorld, asUser, mark, holdCall, failCall, PLAYER } from "./support/shop-world.mjs";
import { good, coins } from "./support/fake-actors.mjs";

let world;
const trade = (payload) => shopTrade({ shopUuid: "Actor.shop", characterUuid: "Actor.hero", ...payload }, asUser(PLAYER));
const qty = (doc, id) => doc.items.get(id)?.system.quantity;
const named = (doc, name) => doc.items.contents.filter(item => item.name === name);
const total = (doc, name) => named(doc, name).reduce((sum, item) => sum + item.system.quantity, 0);

beforeEach(() => {
  world = setupShopWorld({
    shopData: { services: [{ name: "Shoeing", price: 15, quantity: 3 }] },
    shopItems: [good("torch", "Torch", 5, 10), good("lamp", "Lamp", 5, 20)],
    characterItems: [coins("c1", 100), good("knife", "Knife", 2, 20)]
  });
});

test("a second buy row that fails gives the coins back and answers failed", async () => {
  failCall(world.character, "createEmbeddedDocuments", 2);
  assert.deepStrictEqual(await trade({ buy: { torch: 1, lamp: 1 } }), { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "c1"), 100, "the coins taken first were given back");
  assert.strictEqual(stubState.chat.length, 0);
});

test("a second buy row that fails takes the goods of the first row back too", async () => {
  failCall(world.character, "createEmbeddedDocuments", 2);
  await trade({ buy: { torch: 1, lamp: 1 } });
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 5);
});

test("a failure at the first step moves nothing", async () => {
  failCall(world.shop, "createEmbeddedDocuments", 1);
  assert.deepStrictEqual(await trade({ sell: { knife: 1 } }), { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "knife"), 2);
  assert.strictEqual(named(world.shop, "Knife").length, 0);
});

test("a sell row that fails after a buy row gives the coins back", async () => {
  failCall(world.shop, "createEmbeddedDocuments", 1);
  assert.deepStrictEqual(await trade({ buy: { torch: 1 }, sell: { knife: 1 } }), { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "c1"), 100, "net 0: nothing was paid and nothing is owed");
  assert.strictEqual(stubState.chat.length, 0);
});

test("a sell row that fails after a buy row takes the bought goods back", async () => {
  failCall(world.shop, "createEmbeddedDocuments", 1);
  await trade({ buy: { torch: 2 }, sell: { knife: 1 } });
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 5);
  assert.strictEqual(qty(world.character, "c1"), 100);
});

test("a service update that fails gives the coins back and the service keeps its count", async () => {
  failCall(world.shop, "update", 1);
  assert.deepStrictEqual(await trade({ buy: { torch: 1 }, services: { 0: 1 } }), { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "c1"), 100);
  assert.strictEqual(world.shop.system.toObject().services[0].quantity, 3);
});

test("a service update that fails takes the bought goods back", async () => {
  failCall(world.shop, "update", 1);
  await trade({ buy: { torch: 1 }, services: { 0: 1 } });
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 5);
});

test("a change that cannot be given fails the trade and leaves the coins as they were", async () => {
  // Net -10: the shop owes a coin of 10 and the currencies pack has none, after the knives have changed hands.
  const answer = await trade({ buy: { torch: 1 }, sell: { knife: 2 } });
  assert.deepStrictEqual(answer, { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "c1"), 100);
  assert.strictEqual(stubState.chat.length, 0);
});

test("a change that cannot be given puts the sold and bought goods back", async () => {
  await trade({ buy: { torch: 1 }, sell: { knife: 2 } });
  assert.strictEqual(qty(world.character, "knife"), 2);
  assert.strictEqual(total(world.shop, "Knife"), 0);
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 5);
});

test("a trade while the actors are held by another transfer is refused as busy and does nothing", async () => {
  const held = holdCall(world.character, "createEmbeddedDocuments", 1);
  const first = trade({ buy: { torch: 1 } });
  await held.reached;
  assert.deepStrictEqual(await trade({ buy: { lamp: 1 } }), { ok: false, reason: "busy" });
  assert.strictEqual(qty(world.shop, "lamp"), 5);
  held.release();
  assert.deepStrictEqual(await first, { ok: true, net: 10 });
  assert.deepStrictEqual(await trade({ buy: { lamp: 1 } }), { ok: true, net: 20 }, "the lock is let go");
});

test("a customer or shop the GM does not own is refused and nothing moves", async () => {
  world.shop.isOwner = false;
  assert.deepStrictEqual(await trade({ buy: { torch: 1 } }), { ok: false, reason: "failed" });
  assert.strictEqual(qty(world.character, "c1"), 100);
  assert.strictEqual(qty(world.shop, "torch"), 5);
});

test("a trade that works moves every row: endless stock stays, a sold stack is loose and carried, the service is counted, the tip is paid", async () => {
  world.character.items.get("c1").data.system.quantity = 300;
  mark(world.shop, "lamp", { infinite: true, hidden: false });
  world.character.items.get("knife").data.system.container = "";
  const updates = [];
  world.shop.update = async (changes) => { updates.push(changes); };
  const answer = await trade({ buy: { torch: 5, lamp: 3 }, sell: { knife: 2 }, services: { 0: 2 }, tip: 7 });
  // torches 50 + lamps 60 + services 30 + tip 7 - knives 2 x 10
  assert.deepStrictEqual(answer, { ok: true, net: 127 });
  assert.strictEqual(qty(world.shop, "torch"), undefined, "the last torches are gone from the shop");
  assert.strictEqual(qty(world.shop, "lamp"), 5, "endless stock is not lowered");
  assert.strictEqual(total(world.character, "Torch"), 5);
  assert.strictEqual(total(world.character, "Lamp"), 3);
  assert.strictEqual(qty(world.character, "knife"), undefined);
  const sold = named(world.shop, "Knife")[0];
  assert.strictEqual(sold.system.quantity, 2);
  assert.strictEqual(sold.system.carried, true);
  assert.strictEqual(sold.system.container, "");
  assert.deepStrictEqual(updates, [{ "system.services": [{ name: "Shoeing", price: 15, quantity: 1 }] }]);
  assert.strictEqual(stubState.chat.length, 1);
});

test("a trade with only a tip or only unknown lines is refused as empty", async () => {
  assert.deepStrictEqual(await trade({ tip: 5 }), { ok: false, reason: "empty" });
  assert.deepStrictEqual(await trade({ buy: { torch: 0 } }), { ok: false, reason: "empty" });
});
