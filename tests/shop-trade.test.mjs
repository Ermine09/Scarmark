// shopTrade, the GM's side of a purchase: the coins are taken, the goods change hands, and when a later step fails the coins are given back. Fake actors with a few items; the dice of the card and the chat are the stub's.
import { resetStubState, stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { shopTrade } from "../module/helpers/shop-gm.mjs";
import { actor, good, coins } from "./support/fake-actors.mjs";

const shopData = { hours: { from: "", to: "" }, sellPercent: 100, buyPercent: 50, typePercents: [], speciesPercents: [], characterPercents: [], sells: {}, buys: {}, services: [], keeper: {}, barter: false };

let shop;
let character;
const registry = new Map();
beforeEach(() => {
  resetStubState();
  registry.clear();
  shop = actor("Actor.shop", "shop", [good("torch", "Torch", 3, 10)], shopData);
  character = actor("Actor.hero", "character", [coins("c1", 50)]);
  [shop, character].forEach(doc => registry.set(doc.uuid, doc));
  globalThis.game.packs = { get: () => null };
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
  globalThis.game.time = { worldTime: 0, components: { year: 1, month: 0, dayOfMonth: 0, dayOfWeek: 0, hour: 12, minute: 0 } };
  globalThis.game.user = { id: "u1", isGM: true };
  globalThis.game.users = new Map();
  globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
  console.warn = () => {};
  console.error = () => {};
});

const asHero = { user: { id: "u1", isGM: true } };
const buyTorches = (count) => shopTrade({ shopUuid: shop.uuid, characterUuid: character.uuid, buy: { torch: count } }, asHero);

test("shopTrade: the coins are spent, the goods move to the character and the trade is told", async () => {
  const answer = await buyTorches(2);
  assert.deepStrictEqual(answer, { ok: true, net: 20 });
  assert.strictEqual(character.items.get("c1").system.quantity, 30);
  assert.strictEqual(shop.items.get("torch").system.quantity, 1);
  const bought = character.items.contents.find(item => item.name === "Torch");
  assert.strictEqual(bought.system.quantity, 2);
  assert.strictEqual(stubState.chat.length, 1);
});

test("shopTrade: a customer who cannot pay is refused and nothing moves", async () => {
  character.items.get("c1").data.system.quantity = 5;
  assert.deepStrictEqual(await buyTorches(1), { ok: false, reason: "poor" });
  assert.strictEqual(character.items.get("c1").system.quantity, 5);
  assert.strictEqual(shop.items.get("torch").system.quantity, 3);
});

test("shopTrade: when the goods cannot be given the coins come back", async () => {
  character.failCreate = true;
  const answer = await buyTorches(2);
  assert.deepStrictEqual(answer, { ok: false, reason: "failed" });
  assert.strictEqual(character.items.get("c1").system.quantity, 50, "the coins taken first were given back");
  assert.strictEqual(shop.items.get("torch").system.quantity, 3);
  assert.strictEqual(stubState.chat.length, 0);
});

test("shopTrade: more than the shop has, or an empty list, is refused with its reason", async () => {
  assert.deepStrictEqual(await buyTorches(9), { ok: false, reason: "stock" });
  assert.deepStrictEqual(await shopTrade({ shopUuid: shop.uuid, characterUuid: character.uuid }, asHero), { ok: false, reason: "empty" });
});
