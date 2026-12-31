// A run of the actions of an item (helpers/actions/run.mjs): one runner per kind of action in a fixed order, and what a run says in the chat and in warnings. Fake items and actors only.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_KINDS, ACTION_KIND_EFFECT, ACTION_KIND_MACRO, ACTION_TRIGGER_USED } from "../module/config/index.mjs";
import { ACTION_RUNNERS, runActions } from "../module/helpers/actions/run.mjs";
import { ACTION_KIND_FUNCTIONS } from "../module/helpers/actions/kinds.mjs";

const warnings = [];
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
});

const actor = { documentName: "Actor", id: "a1", name: "Mara" };
const itemWith = (actions, parent = actor) => ({ name: "Whetstone", uuid: "Item.w", parent, system: { actions }, effects: { get: () => undefined } });
const message = (text, extra = {}) => ({ kind: "message", when: ACTION_TRIGGER_USED, message: text, ...extra });

test("every kind of action has a runner and every runner a kind, the effects first and the macros last", () => {
  assert.deepStrictEqual(Object.keys(ACTION_RUNNERS).sort(), Object.keys(ACTION_KINDS).sort());
  const order = Object.keys(ACTION_RUNNERS);
  assert.strictEqual(order[0], ACTION_KIND_EFFECT);
  assert.strictEqual(order.at(-1), ACTION_KIND_MACRO);
  assert.ok(Object.values(ACTION_KIND_FUNCTIONS).every(kind => typeof kind.one === "function"), "every kind can be done as one action (the ones that wait for a test, a trap going off)");
});

test("a run says what its actions did in one card, the verb first and only once", async () => {
  const done = await runActions(itemWith([message("It hums."), message("It glows.")]), ACTION_TRIGGER_USED);
  assert.strictEqual(done, 2);
  assert.strictEqual(stubState.chat.length, 1);
  const content = stubState.chat[0].content;
  assert.match(content, /It hums\./);
  assert.match(content, /It glows\./);
  assert.ok(content.indexOf("It hums.") < content.indexOf("It glows."));
  assert.strictEqual(content.match(/SCARMARK\.Action\.verbUsed/g).length, 1, "the verb is said once");
  assert.doesNotMatch(content, /data-sm-chain/, "a run without a chain has no tooltip");
  assert.deepStrictEqual(warnings, []);
});

test("a use whose actions did nothing still says the item was used", async () => {
  const done = await runActions(itemWith([]), ACTION_TRIGGER_USED);
  assert.strictEqual(done, 0);
  assert.strictEqual(stubState.chat.length, 1);
  assert.match(stubState.chat[0].content, /SCARMARK\.Action\.verbUsed/);
});

test("an action that names nothing yet is reported, not skipped quietly", async () => {
  await runActions(itemWith([message("   ")]), ACTION_TRIGGER_USED);
  assert.strictEqual(warnings.length, 1);
  assert.match(warnings[0], /SCARMARK\.Action\.unfinished/);
});

test("an item that is on no character cannot act, and says so", async () => {
  const done = await runActions(itemWith([message("It hums.")], null), ACTION_TRIGGER_USED);
  assert.strictEqual(done, 0);
  assert.deepStrictEqual(stubState.chat, []);
  assert.match(warnings.join(" "), /SCARMARK\.Action\.noOwner/);
});

test("a message says {character} as the name of the character that carries the item", async () => {
  await runActions(itemWith([message("Hello, {character}!")]), ACTION_TRIGGER_USED);
  assert.match(stubState.chat.map(card => card.content).join(" "), /Hello, Mara!/);
});
