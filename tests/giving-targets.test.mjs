// Giving an item on the map (helpers/giving.mjs): why a token cannot be given anything, and which token a drop lands on. Fake tokens only.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { blockedFor, giveTargetAt, offerItem } from "../module/helpers/giving.mjs";

/** A token document: `riding` puts it on a carrier, `grouped` in a group. */
function tokenDoc(id, { riding = false, grouped = false } = {}) {
  const flags = { ...(riding ? { carriedBy: "carrier" } : {}), ...(grouped ? { groupId: "g" } : {}) };
  return { id, parent: null, sort: 0, getFlag: (scope, key) => flags[key] };
}

function sceneOf(...docs) {
  const scene = { tokens: { get: (id) => docs.find(doc => doc.id === id), filter: (fn) => docs.filter(fn) } };
  for (const doc of docs) doc.parent = scene;
  return scene;
}

test("blockedFor: a token that rides or is grouped cannot be given anything; an actor is blocked only when all its tokens are", () => {
  const riding = tokenDoc("riding", { riding: true });
  const grouped = tokenDoc("grouped", { grouped: true });
  const free = tokenDoc("free");
  const scene = sceneOf(tokenDoc("carrier"), riding, grouped, free, tokenDoc("mate", { grouped: true }));
  globalThis.canvas = { scene };
  const actorWith = (...tokens) => ({ getActiveTokens: () => tokens });
  assert.strictEqual(blockedFor(null, riding), "riding");
  assert.strictEqual(blockedFor(null, grouped), "grouped");
  assert.strictEqual(blockedFor(null, free), "");
  scene.tokens.filter = (fn) => [riding, grouped, free].filter(fn);
  const onScene = (...tokens) => ({ getActiveTokens: () => tokens.map(token => Object.assign(token, { parent: scene })) });
  assert.strictEqual(blockedFor(onScene(riding, grouped), null), "riding", "every token is stopped: the first reason");
  assert.strictEqual(blockedFor(onScene(riding, free), null), "", "one free token is enough");
  assert.strictEqual(blockedFor(actorWith(), null), "", "no token on this scene: nothing stops it");
});

test("giveTargetAt: the token under the point whose actor can take the item; a free token wins over a stopped one under it", () => {
  const item = { id: "i1", type: "gear", parent: { id: "giver", documentName: "Actor", isOwner: true, items: { contents: [] } } };
  const before = globalThis.game.user;
  globalThis.game.user = { ...before, isGM: true };
  try {
    const free = tokenDoc("free");
    const stopped = tokenDoc("stopped", { riding: true });
    sceneOf(free, stopped, tokenDoc("carrier"));
    const placeable = (doc, sort) => ({ visible: true, actor: { id: "taker", type: "character", documentName: "Actor", isOwner: false }, bounds: { contains: () => true }, document: Object.assign(doc, { sort }) });
    const board = { tokens: { placeables: [placeable(stopped, 5), placeable(free, 1)] } };
    assert.strictEqual(giveTargetAt(item, board, { x: 1, y: 1 }), free);
    const none = { tokens: { placeables: [{ ...placeable(free, 1), visible: false }] } };
    assert.strictEqual(giveTargetAt(item, none, { x: 1, y: 1 }), null);
  } finally { globalThis.game.user = before; }
});

test("offerItem: when nobody answers in time the giver is told it failed, not that it was declined", async () => {
  const messages = [];
  const saved = { warn: globalThis.ui.notifications.warn, error: globalThis.ui.notifications.error, info: globalThis.ui.notifications.info, i18n: globalThis.game.i18n, users: globalThis.game.users, errors: console.error };
  globalThis.ui.notifications.warn = (text) => messages.push(["warn", text]);
  globalThis.ui.notifications.error = (text) => messages.push(["error", text]);
  globalThis.ui.notifications.info = () => {};
  console.error = () => {};
  globalThis.game.i18n = { localize: (key) => key, format: (key, data) => `${key} ${data?.error ?? ""}`.trim() };
  const owner = { id: "u2", isGM: false, active: true, query: async () => { throw new Error("timeout"); } };
  globalThis.game.users = Object.assign([owner], { get: () => owner });
  const item = { id: "i1", type: "gear", name: "Rope", uuid: "i", system: {}, parent: { id: "giver", documentName: "Actor", name: "Mara", isOwner: true, items: { contents: [] }, testUserPermission: () => true } };
  const target = { id: "taker", type: "character", documentName: "Actor", name: "Bo", uuid: "t", isOwner: false, testUserPermission: () => true, getActiveTokens: () => [] };
  globalThis.canvas = { scene: null };
  try {
    await offerItem(item, target);
    assert.deepStrictEqual(messages.map(([kind]) => kind), ["error"]);
    assert.match(messages[0][1], /SCARMARK\.Give\.failed timeout/);
  } finally {
    Object.assign(globalThis.ui.notifications, { warn: saved.warn, error: saved.error, info: saved.info });
    globalThis.game.i18n = saved.i18n;
    globalThis.game.users = saved.users;
    console.error = saved.errors;
  }
});
