// Bargaining in a shop (helpers/shop-bargain.mjs, shop-deals.mjs): the proposal card, the turns and who may answer, and the accepted prices a trade uses and uses up.
import "./support/foundry-stub.mjs";
import { stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { shopBargainPropose, shopBargainAnswer, requestShopBargain } from "../module/helpers/shop-bargain.mjs";
import { shopTrade } from "../module/helpers/shop-gm.mjs";
import { setupShopWorld, asUser, firstMessage, coinPack, holdCall, GM, PLAYER, OTHER } from "./support/shop-world.mjs";
import { good } from "./support/fake-actors.mjs";

let world;
const FLAG = (message) => message.getFlag("scarmark", "shopBargain");
const names = () => ({ shopUuid: "Actor.shop", characterUuid: "Actor.hero" });
const propose = (lines, user = PLAYER) => shopBargainPropose({ ...names(), lines }, asUser(user));
const answer = (id, action, extra = {}, user = GM) => shopBargainAnswer({ messageId: id, action, ...extra }, asUser(user));
const trade = (payload, user = PLAYER) => shopTrade({ ...names(), ...payload }, asUser(user));
const torches = (quantity, offer) => ({ basket: "buy", id: "torch", quantity, ...(offer === undefined ? {} : { offer }) });

/** A card the GM accepted: the customer proposed `lines`. */
async function accepted(lines) {
  await propose(lines);
  const message = [...world.messages.values()].at(-1);
  assert.deepStrictEqual(await answer(message.id, "accept"), { ok: true });
  return message;
}

beforeEach(() => {
  world = setupShopWorld({ shopData: { services: [{ name: "Shoeing", price: 15, quantity: -1 }] }, shopItems: [good("torch", "Torch", 10, 10)] });
});

test("propose: the card goes to the GMs and the customer and its flag keeps the lines worked out from the documents", async () => {
  const answerOf = await propose([torches(2, 12), { basket: "sell", id: "knife", quantity: 1, offer: 15 }, { basket: "service", id: 0, quantity: 2 }]);
  assert.deepStrictEqual(answerOf, { ok: true });
  assert.strictEqual(stubState.chat.length, 1);
  const message = firstMessage(world);
  assert.deepStrictEqual([...message.whisper].sort(), ["gm", "p1"]);
  assert.deepStrictEqual(FLAG(message), {
    shopUuid: "Actor.shop", characterUuid: "Actor.hero", userId: "p1", shopName: "Actor.shop", characterName: "Actor.hero", haggle: 3,
    lines: [
      { basket: "buy", id: "torch", name: "Torch", quantity: 2, list: 20, offer: 12 },
      { basket: "sell", id: "knife", name: "Knife", quantity: 1, list: 10, offer: 15 },
      { basket: "service", id: "0", name: "Shoeing", quantity: 2, list: 30 }
    ],
    turn: "gm", round: 1, done: "", used: false
  });
  assert.match(message.content, /data-sm-shop="accept"/);
  assert.match(message.content, /data-sm-shop="counter"/);
  assert.match(message.content, /data-sm-shop="refuse"/);
});

test("propose: a card without any proposed price cannot be accepted, only countered or refused", async () => {
  await propose([torches(1), torches(1, "")]);
  const message = firstMessage(world);
  assert.ok(FLAG(message).lines.every(line => !("offer" in line)));
  assert.doesNotMatch(message.content, /data-sm-shop="accept"/);
  assert.match(message.content, /data-sm-shop="counter"/);
  assert.deepStrictEqual(await answer(message.id, "accept"), { ok: false, reason: "failed" });
  assert.strictEqual(FLAG(message).done, "");
});

test("propose: a price below zero becomes 0, a count with a fraction is cut, and what the client says about the list price is ignored", async () => {
  await propose([{ ...torches(2.9, -5), list: 1, name: "Free gold" }]);
  assert.deepStrictEqual(FLAG(firstMessage(world)).lines, [{ basket: "buy", id: "torch", name: "Torch", quantity: 2, list: 20, offer: 0 }]);
});

test("propose: refusals with their reason and no card", async () => {
  const cases = [
    [[], "empty"],
    [[torches(0, 5)], "empty"],
    [[{ basket: "gift", id: "torch", quantity: 1 }], "empty"],
    [[{ basket: "buy", id: "nothing", quantity: 1 }], "gone"],
    [[torches(11, 5)], "stock"],
    [[{ basket: "sell", id: "c1", quantity: 1 }], "gone"],
    [[{ basket: "service", id: 4, quantity: 1 }], "stock"]
  ];
  for (const [lines, reason] of cases) assert.deepStrictEqual(await propose(lines), { ok: false, reason }, reason);
  assert.deepStrictEqual(await shopBargainPropose({ ...names(), lines: "torch" }, asUser(PLAYER)), { ok: false, reason: "empty" });
  assert.strictEqual(world.messages.size, 0);
});

test("propose: a shop that is closed, a character the user does not own and a missing user are refused", async () => {
  assert.deepStrictEqual(await propose([torches(1, 5)], OTHER), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await shopBargainPropose({ ...names(), lines: [torches(1, 5)] }, undefined), { ok: false, reason: "failed" });
  const open = world.shop.system.toObject();
  world.shop.system = { toObject: () => ({ ...open, hours: { from: "00:00", to: "01:00" } }) };
  assert.deepStrictEqual(await propose([torches(1, 5)]), { ok: false, reason: "closed" });
  assert.strictEqual(world.messages.size, 0);
});

test("propose: the user may be named in the payload when the query has no sender (the GM's own client)", async () => {
  assert.deepStrictEqual(await shopBargainPropose({ ...names(), userId: "p1", lines: [torches(1, 5)] }), { ok: true });
  assert.strictEqual(FLAG(firstMessage(world)).userId, "p1");
});

test("answer: the GM accepts, refuses or counters on the GM turn; the player cannot answer then", async () => {
  await propose([torches(2, 12)]);
  const { id } = firstMessage(world);
  assert.deepStrictEqual(await answer(id, "accept", {}, PLAYER), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await answer(id, "accept", {}, OTHER), { ok: false, reason: "failed" });
  assert.strictEqual(FLAG(firstMessage(world)).done, "");
  assert.deepStrictEqual(await answer(id, "accept"), { ok: true });
  const flag = FLAG(firstMessage(world));
  assert.strictEqual(flag.done, "accept");
  assert.doesNotMatch(firstMessage(world).content, /data-sm-shop=/, "the buttons are gone");
});

test("answer: a refused card is done, and a card that is done takes no more answers", async () => {
  await propose([torches(2, 12)]);
  const message = firstMessage(world);
  assert.deepStrictEqual(await answer(message.id, "refuse"), { ok: true });
  assert.strictEqual(FLAG(message).done, "refuse");
  for (const action of ["accept", "refuse", "counter"]) assert.deepStrictEqual(await answer(message.id, action, { prices: [1] }), { ok: false, reason: "failed" });
  assert.strictEqual(message.updates, 1);
});

test("answer: the card goes back and forth, each counter writes the prices in, changes the turn and counts the round", async () => {
  await propose([torches(2, 12), { basket: "service", id: 0, quantity: 1 }]);
  const message = firstMessage(world);
  assert.deepStrictEqual(await answer(message.id, "counter", { prices: [18, 14] }), { ok: true });
  let flag = FLAG(message);
  assert.deepStrictEqual([flag.turn, flag.round, flag.lines.map(line => line.offer)], ["player", 2, [18, 14]]);
  assert.match(message.content, /turn\.player/);
  assert.deepStrictEqual(await answer(message.id, "counter", { prices: [1, 1] }), { ok: false, reason: "failed" }, "the GM may not answer twice in a row");
  assert.deepStrictEqual(await answer(message.id, "counter", { prices: [15, -3] }, PLAYER), { ok: true });
  flag = FLAG(message);
  assert.deepStrictEqual([flag.turn, flag.round, flag.lines.map(line => line.offer)], ["gm", 3, [15, 0]]);
  assert.match(message.content, /turn\.gm/);
  assert.deepStrictEqual(await answer(message.id, "accept", {}, OTHER), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await answer(message.id, "accept"), { ok: true });
  assert.strictEqual(FLAG(message).done, "accept");
});

test("answer: a counter without a price for a line keeps the price now proposed, or the list price", async () => {
  await propose([torches(2, 12), { basket: "service", id: 0, quantity: 1 }]);
  const message = firstMessage(world);
  await answer(message.id, "counter", { prices: [] });
  assert.deepStrictEqual(FLAG(message).lines.map(line => line.offer), [12, 15]);
});

test("answer: the player answers only on their own turn, and only the customer of the card", async () => {
  await propose([torches(2, 12)]);
  const message = firstMessage(world);
  await answer(message.id, "counter", { prices: [14] });
  assert.deepStrictEqual(await answer(message.id, "accept", {}, OTHER), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await answer(message.id, "refuse", {}, GM), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await answer(message.id, "refuse", {}, PLAYER), { ok: true });
  assert.strictEqual(FLAG(message).done, "refuse");
});

test("answer: an unknown card, action or user is refused and changes nothing", async () => {
  await propose([torches(2, 12)]);
  const message = firstMessage(world);
  assert.deepStrictEqual(await answer("nope", "accept"), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await answer(message.id, "haggle"), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await shopBargainAnswer({ messageId: message.id, action: "accept" }, undefined), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await shopBargainAnswer({ messageId: message.id, action: "accept", userId: "gm" }), { ok: true }, "the GM's own client names the user in the payload");
  assert.strictEqual(message.updates, 1);
});

test("requestShopBargain: a GM's client runs the proposal at once, a player's client sends it to the active GM", async () => {
  world.character.testUserPermission = () => true;
  assert.deepStrictEqual(await requestShopBargain({ ...names(), lines: [torches(1, 5)] }), { ok: true });
  assert.strictEqual(FLAG(firstMessage(world)).userId, "gm", "the customer is the user of this client");
  const sent = [];
  globalThis.game.user = PLAYER;
  globalThis.game.users.activeGM = { id: "gm", query: async (query, payload) => { sent.push({ query, payload }); return { ok: true }; } };
  assert.deepStrictEqual(await requestShopBargain({ ...names(), lines: [] }), { ok: true });
  assert.strictEqual(sent[0].query, "scarmark.shopBargain");
  assert.strictEqual(sent[0].payload.userId, "p1");
  delete globalThis.game.users.activeGM;
  assert.strictEqual(await requestShopBargain({ ...names(), lines: [] }), null);
  assert.ok(world.warnings.length > 0, "the user is told that no GM is there");
});

test("deals: an accepted price replaces the list price of the line in the trade, once", async () => {
  const card = await accepted([torches(2, 12)]);
  assert.deepStrictEqual(await trade({ buy: { torch: 2 }, deals: [card.id] }), { ok: true, net: 12 });
  assert.strictEqual(world.character.items.get("c1").system.quantity, 38);
  assert.strictEqual(FLAG(card).used, true);
  assert.deepStrictEqual(await trade({ buy: { torch: 2 }, deals: [card.id] }), { ok: true, net: 20 }, "the used card holds no more");
  assert.strictEqual(world.character.items.get("c1").system.quantity, 18);
});

test("deals: a price above the list price is paid, a price of 0 is free", async () => {
  const dear = await accepted([torches(1, 25)]);
  assert.strictEqual((await trade({ buy: { torch: 1 }, deals: [dear.id] })).net, 25);
  const free = await accepted([torches(1, 0)]);
  assert.strictEqual((await trade({ buy: { torch: 1 }, deals: [free.id] })).net, 0);
  assert.strictEqual(FLAG(free).used, true);
});

test("deals: a sold item is paid the agreed sum, with the change given", async () => {
  coinPack();
  const card = await accepted([{ basket: "sell", id: "knife", quantity: 1, offer: 15 }]);
  assert.deepStrictEqual(await trade({ sell: { knife: 1 }, deals: [card.id] }), { ok: true, net: -15 });
  assert.strictEqual(world.character.items.get("knife").system.quantity, 1);
  assert.strictEqual(world.shop.items.contents.find(item => item.name === "Knife").system.quantity, 1);
  const pile = (value) => world.character.items.contents.filter(item => Number(item.system.value) === value && item.system.tags.includes("coin")).reduce((sum, item) => sum + item.system.quantity, 0);
  assert.strictEqual(pile(10), 1);
  assert.strictEqual(pile(1), 55);
});

test("deals: a service line takes its agreed price too", async () => {
  const card = await accepted([{ basket: "service", id: 0, quantity: 1, offer: 5 }]);
  assert.strictEqual((await trade({ services: { 0: 1 }, deals: [card.id] })).net, 5);
});

test("deals: a line whose quantity differs from the bargain keeps its list price and the card stays unused", async () => {
  const card = await accepted([torches(2, 12)]);
  assert.strictEqual((await trade({ buy: { torch: 1 }, deals: [card.id] })).net, 10);
  assert.strictEqual(FLAG(card).used, false);
  assert.strictEqual((await trade({ buy: { torch: 2 }, deals: [card.id] })).net, 12);
});

test("deals: a card that is not accepted, from another customer or shop, or unknown is not believed", async () => {
  await propose([torches(1, 3)]);
  const pending = [...world.messages.values()].at(-1);
  const other = await accepted([torches(1, 3)]);
  other.data.flags.scarmark.shopBargain.userId = "p2";
  const elsewhere = await accepted([torches(1, 3)]);
  elsewhere.data.flags.scarmark.shopBargain.shopUuid = "Actor.other";
  const stranger = await accepted([torches(1, 3)]);
  stranger.data.flags.scarmark.shopBargain.characterUuid = "Actor.other";
  const refused = await propose([torches(1, 3)]).then(() => [...world.messages.values()].at(-1));
  await answer(refused.id, "refuse");
  const deals = [pending.id, other.id, elsewhere.id, stranger.id, refused.id, "nope", undefined];
  assert.strictEqual((await trade({ buy: { torch: 1 }, deals })).net, 10);
  assert.strictEqual(FLAG(pending).used, false);
  assert.strictEqual(FLAG(other).used, false);
  assert.strictEqual((await trade({ buy: { torch: 1 }, deals: "torch" })).net, 10, "deals that are not a list are ignored");
});

test("deals: the same card named twice counts once, and a line takes the price of the first card only", async () => {
  const first = await accepted([torches(2, 12)]);
  const second = await accepted([torches(2, 5)]);
  assert.strictEqual((await trade({ buy: { torch: 2 }, deals: [first.id, first.id] })).net, 12);
  assert.strictEqual((await trade({ buy: { torch: 2 }, deals: [second.id, first.id] })).net, 5, "the used card is skipped, the next one holds");
  const again = await accepted([torches(2, 12)]);
  const cheaper = await accepted([torches(2, 5)]);
  assert.strictEqual((await trade({ buy: { torch: 2 }, deals: [again.id, cheaper.id] })).net, 12);
  assert.strictEqual(FLAG(again).used, true);
  assert.strictEqual(FLAG(cheaper).used, false, "a card that priced no line is not used up");
});

test("deals: a trade that is refused uses no card", async () => {
  const card = await accepted([torches(2, 12)]);
  world.character.items.get("c1").data.system.quantity = 3;
  assert.deepStrictEqual(await trade({ buy: { torch: 2 }, deals: [card.id] }), { ok: false, reason: "poor" });
  assert.strictEqual(FLAG(card).used, false);
});

test("deals: two quick trades cannot use one accepted card twice", { todo: "spendDeals runs after the lock is released, so a second trade started before the card is written used still gets the price" }, async () => {
  const card = await accepted([torches(2, 12)]);
  const held = holdCall(card, "update");
  const first = trade({ buy: { torch: 2 }, deals: [card.id] });
  await held.reached;
  let second;
  try {
    second = await trade({ buy: { torch: 2 }, deals: [card.id] });
  } finally {
    held.release();
    await first;
  }
  assert.strictEqual(second.net, 20);
});

test("deals: a card that cannot be written used after the goods moved does not make the trade throw", async () => {
  const card = await accepted([torches(2, 12)]);
  card.failUpdate = true;
  const answerOf = await trade({ buy: { torch: 2 }, deals: [card.id] });
  assert.strictEqual(answerOf.ok, true);
  assert.strictEqual(stubState.chat.length, 2, "the proposal and the trade card");
});

test("deals: the trade card is told once the price is used", async () => {
  const card = await accepted([torches(2, 12)]);
  const before = stubState.chat.length;
  await trade({ buy: { torch: 2 }, deals: [card.id] });
  assert.strictEqual(stubState.chat.length, before + 1);
  assert.match(stubState.chat.at(-1).content, /SCARMARK.Shop.card.bought/);
});
