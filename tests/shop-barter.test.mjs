// Barter with a shop (helpers/shop-barter.mjs): the proposal card, and the Trade, Refuse and Alter buttons of the GM, driven through the wired card.
import "./support/foundry-stub.mjs";
import { stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { shopBarterPropose, wireBarterCard, requestShopBarter } from "../module/helpers/shop-barter.mjs";
import { setupShopWorld, asUser, firstMessage, mark, holdCall, failCall, settle, PLAYER, OTHER } from "./support/shop-world.mjs";
import { good, coins } from "./support/fake-actors.mjs";

let world;
let prompts;
let answers;
const FLAG = (message) => message.getFlag("scarmark", "shopBarter");
const names = () => ({ shopUuid: "Actor.shop", characterUuid: "Actor.hero" });
const propose = (give, take, user = PLAYER) => shopBarterPropose({ ...names(), give, take }, asUser(user));
const qty = (doc, id) => doc.items.get(id)?.system.quantity;
const total = (doc, name) => doc.items.contents.filter(item => item.name === name).reduce((sum, item) => sum + item.system.quantity, 0);

/** A card element that keeps the click listener the wiring adds; `click(action)` presses a button and lets the work finish. */
globalThis.HTMLElement = class HTMLElement {};
function cardElement() {
  const element = Object.assign(new globalThis.HTMLElement(), { dataset: {}, removed: [], listener: null });
  element.querySelector = (selector) => ({ remove: () => element.removed.push(selector) });
  element.addEventListener = (type, listener) => { element.listener = listener; };
  element.click = async (action) => {
    element.listener({ target: { closest: () => ({ getAttribute: () => action }) }, preventDefault() {} });
    await settle();
  };
  return element;
}

/** The proposal is sent and its card wired for the GM. */
async function proposed(give = { knife: 1 }, take = { torch: 1 }) {
  assert.deepStrictEqual(await propose(give, take), { ok: true });
  const message = [...world.messages.values()].at(-1);
  const element = cardElement();
  wireBarterCard(message, element);
  return { message, element };
}

beforeEach(() => {
  world = setupShopWorld({
    shopData: { barter: true },
    shopItems: [good("torch", "Torch", 3, 10), good("lamp", "Lamp", 2, 40)],
    characterItems: [coins("c1", 50), good("knife", "Knife", 2, 20), good("pouch", "Pouch", 1, 5, { container: "bag" })]
  });
  prompts = [];
  answers = null;
  globalThis.foundry.applications.api.DialogV2.prompt = async (options) => {
    prompts.push(options);
    return answers === null ? null : options.ok.callback({}, { form: { elements: Object.fromEntries(Object.entries(answers).map(([name, value]) => [name, { value: String(value) }])) } });
  };
});

test("propose: the card names both sides with their values, goes to the GMs and the customer and holds the quantities in its flag", async () => {
  assert.deepStrictEqual(await propose({ knife: 2 }, { torch: 1, lamp: 1 }), { ok: true });
  const message = firstMessage(world);
  assert.deepStrictEqual([...message.whisper].sort(), ["gm", "p1"]);
  assert.deepStrictEqual(FLAG(message), { shopUuid: "Actor.shop", characterUuid: "Actor.hero", give: { knife: 2 }, take: { torch: 1, lamp: 1 }, done: "" });
  assert.match(message.content, /Knife/);
  assert.match(message.content, /offeredValue\{&quot;sum&quot;:&quot;2 SCARMARK.Shop.coin.10&quot;\}/, "two knives, 10 pfennigs each");
  assert.match(message.content, /requestedValue\{&quot;sum&quot;:&quot;5 SCARMARK.Shop.coin.10&quot;\}/, "a torch of 10 and a lamp of 40");
  for (const action of ["trade", "refuse", "alter"]) assert.match(message.content, new RegExp(`data-sm-shop="${action}"`));
  assert.strictEqual(qty(world.character, "knife"), 2, "nothing moves with a proposal");
});

test("propose: a shop that does not allow barter, a missing side or an empty side is refused", async () => {
  assert.deepStrictEqual(await propose({ knife: 1 }, {}), { ok: false, reason: "empty" });
  assert.deepStrictEqual(await propose({}, { torch: 1 }), { ok: false, reason: "empty" });
  assert.deepStrictEqual(await propose({ knife: 0 }, { torch: 1 }), { ok: false, reason: "empty" });
  assert.deepStrictEqual(await shopBarterPropose({ ...names() }, asUser(PLAYER)), { ok: false, reason: "empty" });
  const closedBarter = world.shop.system.toObject();
  world.shop.system = { toObject: () => ({ ...closedBarter, barter: false }) };
  assert.deepStrictEqual(await propose({ knife: 1 }, { torch: 1 }), { ok: false, reason: "noBarter" });
  assert.strictEqual(world.messages.size, 0);
});

test("propose: items that are gone, coins, items in a container, too many and goods not for sale are refused with their reason", async () => {
  const cases = [
    [{ nothing: 1 }, { torch: 1 }, "gone"],
    [{ c1: 1 }, { torch: 1 }, "gone"],
    [{ pouch: 1 }, { torch: 1 }, "gone"],
    [{ knife: 1 }, { nothing: 1 }, "gone"],
    [{ knife: 3 }, { torch: 1 }, "stock"],
    [{ knife: 1 }, { torch: 4 }, "stock"]
  ];
  for (const [give, take, reason] of cases) assert.deepStrictEqual(await propose(give, take), { ok: false, reason }, reason);
  mark(world.shop, "lamp", { notForSale: true });
  assert.deepStrictEqual(await propose({ knife: 1 }, { lamp: 1 }), { ok: false, reason: "notForSale" });
  mark(world.shop, "torch", { hidden: true });
  assert.deepStrictEqual(await propose({ knife: 1 }, { torch: 1 }), { ok: false, reason: "notForSale" });
  assert.strictEqual(world.messages.size, 0);
});

test("propose: endless stock may be asked for beyond its count, and the customer must own the character", async () => {
  mark(world.shop, "torch", { infinite: true });
  assert.deepStrictEqual(await propose({ knife: 1 }, { torch: 50 }), { ok: true });
  assert.deepStrictEqual(await propose({ knife: 1 }, { torch: 1 }, OTHER), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await shopBarterPropose({ ...names(), give: { knife: 1 }, take: { torch: 1 } }), { ok: false, reason: "failed" });
});

test("propose: a shop that is closed refuses", async () => {
  const open = world.shop.system.toObject();
  world.shop.system = { toObject: () => ({ ...open, hours: { from: "00:00", to: "01:00" } }) };
  assert.deepStrictEqual(await propose({ knife: 1 }, { torch: 1 }), { ok: false, reason: "closed" });
});

test("requestShopBarter: a player's client sends the proposal to the active GM with the user named", async () => {
  const sent = [];
  globalThis.game.user = PLAYER;
  globalThis.game.users.activeGM = { id: "gm", query: async (query, payload) => { sent.push({ query, payload }); return { ok: true }; } };
  assert.deepStrictEqual(await requestShopBarter({ ...names(), give: { knife: 1 }, take: { torch: 1 } }), { ok: true });
  assert.strictEqual(sent[0].query, "scarmark.shopBarter");
  assert.strictEqual(sent[0].payload.userId, "p1");
  assert.strictEqual(world.messages.size, 0, "the player's client made no card itself");
});

test("trade: both sides move, the stacks are lowered, the card shows what was done and the trade is told in public", async () => {
  const { message, element } = await proposed({ knife: 1 }, { torch: 1 });
  await element.click("trade");
  assert.strictEqual(qty(world.character, "knife"), 1);
  assert.strictEqual(qty(world.shop, "torch"), 2);
  const torch = world.character.items.contents.find(item => item.name === "Torch");
  assert.deepStrictEqual([torch.system.quantity, torch.system.carried, torch.system.container], [1, true, ""]);
  const knife = world.shop.items.contents.find(item => item.name === "Knife");
  assert.deepStrictEqual([knife.system.quantity, knife.system.carried, knife.system.container], [1, true, ""]);
  assert.strictEqual(FLAG(message).done, "trade");
  assert.match(message.content, /barter\.done\.trade/);
  assert.doesNotMatch(message.content, /data-sm-shop=/);
  assert.strictEqual(stubState.chat.length, 2);
  assert.strictEqual(stubState.chat[1].whisper, undefined, "the trade is told to everybody");
  assert.match(stubState.chat[1].content, /barter\.traded/);
  assert.deepStrictEqual(world.warnings, []);
});

test("trade: a whole stack given away is deleted, endless stock stays whole", async () => {
  mark(world.shop, "lamp", { infinite: true });
  const { element } = await proposed({ knife: 2 }, { lamp: 2 });
  await element.click("trade");
  assert.strictEqual(world.character.items.get("knife"), undefined);
  assert.strictEqual(qty(world.shop, "lamp"), 2);
  assert.strictEqual(total(world.character, "Lamp"), 2);
});

test("trade: goods that changed since the card was made refuse the trade and nothing moves", async () => {
  for (const [change, reason] of [
    [() => { world.shop.items.get("torch").data.system.quantity = 2; }, "stock"],
    [() => { world.character.items.delete("knife"); }, "gone"],
    [() => { mark(world.shop, "torch", { notForSale: true }); }, "notForSale"]
  ]) {
    setupAgain();
    const { message, element } = await proposed({ knife: 1 }, { torch: 3 });
    change();
    await element.click("trade");
    assert.deepStrictEqual(world.warnings, [`SCARMARK.Shop.refused.${reason}`], reason);
    assert.strictEqual(FLAG(message).done, "", "the card stays open");
    assert.strictEqual(total(world.character, "Torch"), 0);
    assert.strictEqual(stubState.chat.length, 1);
  }
});

test("trade: goods that are sold out since the card was made are refused (as not for sale)", async () => {
  const { element } = await proposed();
  world.shop.items.get("torch").data.system.quantity = 0;
  await element.click("trade");
  assert.deepStrictEqual(world.warnings, ["SCARMARK.Shop.refused.notForSale"]);
});

/** A fresh world for the next case of a loop. */
function setupAgain() {
  world = setupShopWorld({ shopData: { barter: true }, shopItems: [good("torch", "Torch", 3, 10), good("lamp", "Lamp", 2, 40)], characterItems: [coins("c1", 50), good("knife", "Knife", 2, 20)] });
}

test("trade: a shop that closed or was deleted since the card was made refuses and nothing moves", async () => {
  const { element, message } = await proposed();
  const open = world.shop.system.toObject();
  world.shop.system = { toObject: () => ({ ...open, hours: { from: "00:00", to: "01:00" } }) };
  await element.click("trade");
  assert.strictEqual(world.warnings.length, 1, "the trade is refused");
  assert.strictEqual(qty(world.character, "knife"), 2);
  world.shop.system = { toObject: () => open };
  world.registry.delete("Actor.shop");
  await element.click("trade");
  assert.strictEqual(world.warnings.at(-1), "SCARMARK.Shop.refused.failed", "a missing shop is refused by documentFor, so the reason is failed, not gone");
  assert.strictEqual(FLAG(message).done, "");
  assert.strictEqual(qty(world.character, "knife"), 2);
});

test("trade: a shop that closed since the card was made is refused as closed", async () => {
  const { element } = await proposed();
  const open = world.shop.system.toObject();
  world.shop.system = { toObject: () => ({ ...open, hours: { from: "00:00", to: "01:00" } }) };
  await element.click("trade");
  assert.deepStrictEqual(world.warnings, ["SCARMARK.Shop.refused.closed"]);
});

test("trade: a trade that takes a whole stack still shows the done text and no buttons on the card", async () => {
  const { message, element } = await proposed({ knife: 1 }, { torch: 3 });
  await element.click("trade");
  assert.strictEqual(total(world.character, "Torch"), 3, "the trade itself worked");
  assert.strictEqual(FLAG(message).done, "trade");
  assert.match(message.content, /barter\.done\.trade/);
  assert.doesNotMatch(message.content, /data-sm-shop=/);
});

test("refuse: nothing moves, the card is done and nothing is told in public", async () => {
  const { message, element } = await proposed();
  await element.click("refuse");
  assert.strictEqual(FLAG(message).done, "refuse");
  assert.match(message.content, /barter\.done\.refuse/);
  assert.strictEqual(qty(world.character, "knife"), 2);
  assert.strictEqual(qty(world.shop, "torch"), 3);
  assert.strictEqual(stubState.chat.length, 1);
});

test("refuse: a card whose shop is gone is still marked done, without a new text", async () => {
  const { message, element } = await proposed();
  world.registry.delete("Actor.shop");
  await element.click("refuse");
  assert.strictEqual(FLAG(message).done, "refuse");
  assert.deepStrictEqual(world.warnings, []);
});

test("alter: the dialog shows every line with its quantity, the new quantities are written in and the values worked out again", async () => {
  const { message, element } = await proposed({ knife: 1 }, { torch: 1, lamp: 1 });
  answers = { "give.knife": 2, "take.torch": 3, "take.lamp": 0 };
  await element.click("alter");
  assert.match(prompts[0].content, /name="give.knife" value="1"/);
  assert.match(prompts[0].content, /name="take.torch" value="1"/);
  assert.match(prompts[0].content, /name="take.lamp" value="1"/);
  assert.deepStrictEqual(FLAG(message), { shopUuid: "Actor.shop", characterUuid: "Actor.hero", give: { knife: 2 }, take: { torch: 3 }, done: "" });
  assert.match(message.content, /offeredValue\{&quot;sum&quot;:&quot;2 SCARMARK.Shop.coin.10&quot;\}/);
  assert.match(message.content, /requestedValue\{&quot;sum&quot;:&quot;3 SCARMARK.Shop.coin.10&quot;\}/);
  assert.match(message.content, /data-sm-shop="trade"/, "the card stays open");
  assert.strictEqual(qty(world.character, "knife"), 2, "an alter moves nothing");
  await element.click("trade");
  assert.strictEqual(world.shop.items.get("torch"), undefined, "the whole stack went");
  assert.strictEqual(total(world.character, "Torch"), 3);
});

test("alter: a cancelled dialog changes nothing", async () => {
  const { message, element } = await proposed();
  answers = null;
  await element.click("alter");
  assert.strictEqual(message.updates, 0);
  assert.deepStrictEqual(world.warnings, []);
});

test("alter: a side emptied or a quantity above the stock is refused with the reason and the card stays", async () => {
  const { message, element } = await proposed();
  answers = { "give.knife": 0, "take.torch": 1 };
  await element.click("alter");
  answers = { "give.knife": 1, "take.torch": 9 };
  await element.click("alter");
  answers = { "give.knife": 5, "take.torch": 1 };
  await element.click("alter");
  assert.deepStrictEqual(world.warnings, ["SCARMARK.Shop.refused.empty", "SCARMARK.Shop.refused.stock", "SCARMARK.Shop.refused.stock"]);
  assert.strictEqual(message.updates, 0);
});

test("trade: a first row that works and a later row that fails is refused with failed and the card stays open", async () => {
  const { message, element } = await proposed({ knife: 1 }, { torch: 1, lamp: 1 });
  failCall(world.character, "createEmbeddedDocuments", 2);
  await element.click("trade");
  assert.deepStrictEqual(world.warnings, ["SCARMARK.Shop.refused.failed"]);
  assert.strictEqual(FLAG(message).done, "");
  assert.strictEqual(stubState.chat.length, 1);
});

test("trade: a failure halfway puts back what was already moved", { todo: "the barter has no rollback: the torch is already with the character and off the shop when the second row throws" }, async () => {
  const { element } = await proposed({ knife: 1 }, { torch: 1, lamp: 1 });
  failCall(world.character, "createEmbeddedDocuments", 2);
  await element.click("trade");
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 3);
});

test("trade: a failure while the shop takes the offered goods puts the whole barter back", { todo: "the barter has no rollback: the goods taken from the shop stay with the character when giving the knife to the shop throws" }, async () => {
  const { element } = await proposed({ knife: 1 }, { torch: 1 });
  failCall(world.shop, "createEmbeddedDocuments", 1);
  await element.click("trade");
  assert.strictEqual(total(world.character, "Torch"), 0);
  assert.strictEqual(qty(world.shop, "torch"), 3);
  assert.strictEqual(qty(world.character, "knife"), 2);
});

test("trade: answering the same card twice in a row trades once", async () => {
  const { message, element } = await proposed({ knife: 1 }, { torch: 1 });
  const held = holdCall(message, "update", 1);
  const first = element.click("trade");
  await held.reached;
  await element.click("trade");
  held.release();
  await first;
  assert.strictEqual(total(world.character, "Torch"), 1);
  assert.strictEqual(qty(world.character, "knife"), 1);
});

test("trade: a card that was answered is not traded again by a button pressed afterwards", async () => {
  const { element } = await proposed({ knife: 1 }, { torch: 1 });
  await element.click("trade");
  await element.click("trade");
  assert.strictEqual(total(world.character, "Torch"), 1);
});
