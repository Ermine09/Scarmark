// The Action Card API of a macro: the macros of a run start after the card is posted, get it as `actionCard`, and what they append goes into the same chat message (helpers/actions/action-card.mjs, view/action-card.mjs withAppended, helpers/actions/run.mjs).
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { withAppended } from "../module/view/action-card.mjs";
import { createActionCard } from "../module/helpers/actions/action-card.mjs";
import { runActions } from "../module/helpers/actions/run.mjs";

const savedCreate = globalThis.ChatMessage.create;
const savedCallAll = globalThis.Hooks.callAll;
beforeEach(() => {
  resetStubState();
  globalThis.game.user = { isGM: false };
  globalThis.game.macros = [];
  globalThis.game.packs = [];
});
afterEach(() => {
  globalThis.ChatMessage.create = savedCreate;
  globalThis.Hooks.callAll = savedCallAll;
});

/** A chat message that records its updates. */
const fakeMessage = (content = '<div class="scarmark-card"><div class="card-line">Mara used Torch.</div></div>') => {
  const message = { content, updates: 0, update: async (data) => { message.updates++; message.content = data.content; } };
  return message;
};

test("withAppended: the new content goes inside the frame of the card, before its last closing div", () => {
  assert.strictEqual(withAppended('<div class="c"><div>a</div></div>', "<p>x</p>"), '<div class="c"><div>a</div><p>x</p></div>');
  assert.strictEqual(withAppended("plain", "<p>x</p>"), "plain<p>x</p>", "no frame: at the end");
  assert.strictEqual(withAppended(undefined, "<p>x</p>"), "<p>x</p>");
});

test("actionCard: appendText escapes, appendHTML does not, and both change the one message", async () => {
  const message = fakeMessage();
  const card = createActionCard({ message });
  await card.appendText("Extra <b>info</b> & more");
  await card.appendHTML("<p>Custom</p>");
  assert.strictEqual(message.updates, 2);
  assert.match(message.content, /Extra &lt;b&gt;info&lt;\/b&gt; &amp; more/);
  assert.match(message.content, /<p>Custom<\/p><\/div>$/);
  assert.strictEqual(card.message, message);
  assert.strictEqual(stubState.chat.length, 0, "no second chat message");
});

test("actionCard: appends that are not awaited still land one after the other, in the order called, and a failed one does not stop the next", async () => {
  const message = fakeMessage('<div class="scarmark-card"></div>');
  const card = createActionCard({ message });
  const failing = card.appendText("fails");
  const original = message.update;
  let first = true;
  message.update = async (data) => {
    if (first) { first = false; throw new Error("no permission"); }
    return original(data);
  };
  const second = card.appendText("one");
  const third = card.appendText("two");
  await assert.rejects(failing);
  await Promise.all([second, third]);
  assert.match(message.content, /one<\/div>.*two<\/div>/);
});

test("actionCard: with no card yet the first append makes one and the next change it", async () => {
  const made = fakeMessage('<div class="scarmark-card"></div>');
  let created = 0;
  globalThis.ChatMessage.create = async (data) => { created++; made.content = data.content; return made; };
  const card = createActionCard({ message: null, actor: { id: "mara" }, alias: "Torch" });
  await card.appendText("first");
  await card.appendText("second");
  assert.strictEqual(created, 1);
  assert.strictEqual(made.updates, 1, "the second append changed the card made by the first");
  assert.match(made.content, /first/);
  assert.match(made.content, /second/);
  assert.strictEqual(card.message, made);
});

const mara = { documentName: "Actor", id: "mara", uuid: "Actor.mara", name: "Mara" };
const itemWith = (actions) => ({ name: "Torch", uuid: "Item.t", parent: mara, system: { actions }, effects: { get: () => undefined }, getFlag: () => undefined, setFlag: async () => {} });
const macroAction = { id: "m1", kind: "macro", when: "used", macro: "Macro.m1" };

test("a run posts its card first, then runs the macro, which gets the card, and the hook fires once", async () => {
  const order = [];
  const message = fakeMessage();
  globalThis.ChatMessage.create = async () => { order.push("card"); return message; };
  const hooks = [];
  globalThis.Hooks.callAll = (name, payload) => { order.push("hook"); hooks.push([name, payload]); return true; };
  const scopes = [];
  const macro = { uuid: "Macro.m1", name: "Extra", canUserExecute: () => true, execute: async (scope) => { order.push("macro"); scopes.push(scope); await scope.actionCard.appendText("Extra"); } };
  globalThis.fromUuid = async (uuid) => (uuid === "Macro.m1" ? macro : null);

  const done = await runActions(itemWith([{ id: "x1", kind: "message", when: "used", message: "It hums." }, macroAction]), "used");
  assert.strictEqual(done, 2, "the message and the macro were both done");
  assert.deepStrictEqual(order, ["card", "hook", "macro"]);
  assert.strictEqual(hooks[0][0], "scarmark.actionCardCreated");
  assert.strictEqual(hooks[0][1].message, message);
  assert.strictEqual(hooks[0][1].trigger, "used");
  assert.strictEqual(scopes[0].actionCard.message, message);
  assert.strictEqual(message.updates, 1, "the macro changed the card that was already posted");
  assert.match(message.content, /Extra/);
  assert.deepStrictEqual([scopes[0].actor, scopes[0].item.name], [mara, "Torch"], "the old arguments are still there");
  assert.ok(scopes[0].speaker, "speaker too");
});
