// Copy and paste of linked tokens (helpers/paste-stacks.mjs): the others come along and the links point at the copies. Fake tokens and scenes only.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { registerPasteStacks } from "../module/helpers/paste-stacks.mjs";

function makeScene() {
  const list = [];
  const scene = { updates: [], tokens: { get: id => list.find(t => t.id === id), filter: fn => list.filter(fn) } };
  scene.updateEmbeddedDocuments = async (name, updates) => { scene.updates.push(...updates); };
  scene.add = (id, flags, x = 0) => {
    const doc = { id, parent: scene, x, y: 0, flags: { scarmark: flags }, getFlag: (scope, key) => doc.flags[scope]?.[key] };
    doc.toObject = () => structuredClone({ _id: id, x, y: 0, flags: doc.flags });
    list.push(doc);
    return doc;
  };
  return scene;
}

test("pasting the bottom of a stack in a chain brings the riders and the chained, linked to the copies", async () => {
  globalThis.foundry.data ??= {};
  globalThis.foundry.data.operators ??= {};
  globalThis.foundry.data.operators.ForcedDeletion ??= class ForcedDeletion {};
  let ids = 0;
  globalThis.foundry.utils.randomID ??= () => `id${++ids}`;
  const hooks = {};
  const before = { hooks: globalThis.Hooks, game: globalThis.game };
  globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
  globalThis.game = { ...before.game, user: { id: "gm", isGM: true } };
  try {
    registerPasteStacks();
    const from = makeScene();
    const z = from.add("z", { groupId: "g", groupLeader: "z" }, 100);
    from.add("y", { carriedBy: "z" }, 100);
    from.add("x", { carriedBy: "y" }, 100);
    from.add("friend", { groupId: "g", groupLeader: "z" }, 300);
    const data = [{ x: 500, y: 0, flags: structuredClone(z.flags) }];
    hooks.pasteToken([{ document: z }], data, { cut: false });
    assert.deepStrictEqual(data.map(made => made.x), [500, 500, 700, 500]);
    const to = makeScene();
    const made = data.map(entry => to.add(`new-${entry.flags.scarmark.pasteOf.id}`, entry.flags.scarmark));
    for (const token of made) hooks.createToken(token, {}, "gm");
    await new Promise(resolve => setImmediate(resolve));
    const byId = new Map(to.updates.map(update => [update._id, update]));
    assert.strictEqual(to.updates.length, 4);
    assert.strictEqual(byId.get("new-y")["flags.scarmark.carriedBy"], "new-z");
    assert.strictEqual(byId.get("new-x")["flags.scarmark.carriedBy"], "new-y");
    assert.strictEqual(byId.get("new-friend")["flags.scarmark.groupLeader"], "new-z");
    assert.strictEqual(byId.get("new-friend")["flags.scarmark.groupId"], byId.get("new-z")["flags.scarmark.groupId"]);
    assert.notStrictEqual(byId.get("new-z")["flags.scarmark.groupId"], "g");
  } finally {
    globalThis.Hooks = before.hooks;
    globalThis.game = before.game;
  }
});
