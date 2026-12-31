// Looting a corpse: the pure rules (the list, the lock and its lease, when the items appear) and the GM's side (start, take, end) against a fake body and a fake character. The window is not tested here (it needs Foundry).
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { LOOT_ITEM_TYPES, LOOT_LEASE_MS } from "../module/config/index.mjs";
import { conditionOfBody, isLootable, lootEntries, newLock, renewedLock, canStartLoot, sessionState, revealDelays } from "../module/rules/index.mjs";
import { lootStart, lootTake, lootEnd } from "../module/helpers/loot-gm.mjs";

// ---- the rules
test("isLootable: only a body whose Condition is used up", () => {
  assert.deepStrictEqual([0, -3, 1, 12].map(isLootable), [true, true, false, false]);
  assert.strictEqual(isLootable(undefined), false, "an actor with no Condition is not a body");
  assert.deepStrictEqual([isLootable(12, true), isLootable(12, false)], [true, false], "an unconscious body is lootable at any Condition");
  assert.strictEqual(conditionOfBody({ resources: { condition: { value: 0 } } }), 0);
  assert.strictEqual(conditionOfBody({ condition: { value: 0 } }), undefined, "Condition is a resource, not a field of the system");
});

const piece = (id, type, system = {}) => ({ id, name: id, type, system });
test("lootEntries: gear, weapons, missiles, armor and containers on the body itself; a container counts once and says what it holds; natural armor stays", () => {
  const items = [piece("sword", "weapon"), piece("rope", "gear", { quantity: 3 }), piece("bag", "container"), piece("coin", "gear", { container: "bag" }), piece("mail", "armor", { quality: 3 }), piece("hide", "armor", { quality: -1 }), piece("sneak", "skill"), piece("sling", "missile")];
  const entries = lootEntries(items, LOOT_ITEM_TYPES);
  assert.deepStrictEqual(entries.map(entry => entry.id), ["sword", "rope", "bag", "mail", "sling"]);
  assert.strictEqual(entries[1].quantity, 3);
  assert.strictEqual(entries[2].contents, 1);
});

test("the lock: free, held by somebody else, run out, or the same user's own", () => {
  const lock = newLock({ userId: "u1", sessionId: "s1", now: 1000, lease: 500 });
  assert.deepStrictEqual(lock, { userId: "u1", sessionId: "s1", openedAt: 1000, expiresAt: 1500 });
  assert.deepStrictEqual([canStartLoot(undefined, 1200, "u2"), canStartLoot(lock, 1200, "u2"), canStartLoot(lock, 1500, "u2"), canStartLoot(lock, 1200, "u1")], [true, false, true, true]);
  assert.deepStrictEqual([sessionState(lock, 1200, "u1", "s1"), sessionState(lock, 1500, "u1", "s1"), sessionState(lock, 1200, "u2", "s1"), sessionState(lock, 1200, "u1", "other"), sessionState(undefined, 1200, "u1", "s1"), sessionState(lock, 1600, "u2", "s1")], ["ok", "expired", "notYours", "notYours", "expired", "expired"]);
  assert.strictEqual(renewedLock(lock, 1400, 500).expiresAt, 1900);
});

test("revealDelays: one moment per item inside the scan, in order", () => {
  const picks = [0.9, 0.1, 0.5];
  assert.deepStrictEqual(revealDelays(3, 10000, () => picks.shift()), [1000, 5000, 9000]);
  assert.deepStrictEqual(revealDelays(0, 10000, () => 0.5), []);
});

// ---- the GM's side
let clock;
const flagsOf = new Map();
beforeEach(() => {
  resetStubState();
  clock = 1000000;
  flagsOf.clear();
  Date.now = () => clock;
  globalThis.game.users = new Map([["u1", { id: "u1", name: "Mara" }], ["u2", { id: "u2", name: "Tom" }]]);
  globalThis.foundry.utils.randomID = (() => { let n = 0; return () => `r${++n}`; })();
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
  globalThis.ui.notifications.error = () => {};
  console.warn = () => {};
  console.error = () => {};
});

const registry = new Map();
/** An actor with items: `owners` are the user ids that own it; `failCreate` makes the creation of items fail. */
function actor(id, { type = "npc", condition = 0, items = [], owners = [], failCreate = false } = {}) {
  const store = new Map(items.map(item => [item.id, { ...item, toObject: () => structuredClone({ _id: item.id, name: item.name, type: item.type, system: item.system ?? {} }) }]));
  const doc = {
    documentName: "Actor", id, uuid: `Actor.${id}`, name: id, type, isOwner: true, system: { resources: { condition: { value: condition } } },
    items: Object.defineProperties(store, { contents: { get: () => [...store.values()] }, map: { value: (fn) => [...store.values()].map(fn) } }),
    testUserPermission: (user) => owners.includes(user.id),
    getFlag: (scope, key) => flagsOf.get(`${id}.${key}`),
    setFlag: async (scope, key, value) => { flagsOf.set(`${id}.${key}`, value); },
    unsetFlag: async (scope, key) => { flagsOf.delete(`${id}.${key}`); },
    createEmbeddedDocuments: async (kind, data) => {
      if (failCreate) throw new Error("create failed");
      data.forEach(entry => store.set(entry._id, { id: entry._id, name: entry.name, type: entry.type, system: entry.system, toObject: () => structuredClone(entry) }));
    },
    deleteEmbeddedDocuments: async (kind, ids) => { ids.forEach(item => store.delete(item)); }
  };
  registry.set(doc.uuid, doc);
  return doc;
}
function body(items, extra) {
  const corpse = actor("orc", { items, ...extra });
  const token = { documentName: "Token", uuid: "Scene.s.Token.t", name: "Dead orc", actor: corpse };
  registry.set(token.uuid, token);
  return corpse;
}
const loot = () => [piece("sword", "weapon", { quantity: 1 }), piece("bag", "container", { quantity: 1 }), piece("coin", "gear", { container: "bag", quantity: 5 }), piece("hide", "armor", { quality: -1 })];
const start = (userId = "u1") => lootStart({ tokenUuid: "Scene.s.Token.t", userId });
const mara = () => actor("mara", { type: "character", owners: ["u1"] });
/** Whether an actor holds an item of this name (a moved item gets a new id). */
const holds = (owner, name) => owner.items.contents.some(item => item.name === name);

test("start: the lock is taken and the items listed; a second user is told the body is taken, until the lock runs out", async () => {
  const corpse = body(loot());
  const first = await start("u1");
  assert.deepStrictEqual([first.ok, first.name, first.items.map(entry => entry.id)], [true, "Dead orc", ["sword", "bag"]]);
  assert.strictEqual(flagsOf.get("orc.lootLock").userId, "u1");
  assert.deepStrictEqual(await start("u2"), { ok: false, reason: "locked" });
  clock += LOOT_LEASE_MS;
  assert.strictEqual((await start("u2")).ok, true, "a lock that ran out is free");
  assert.ok(corpse);
});

test("start: two requests at once, the first one wins", async () => {
  body(loot());
  const [a, b] = await Promise.all([start("u1"), start("u2")]);
  assert.deepStrictEqual([a.ok, b.ok, b.reason], [true, false, "locked"]);
});

test("start: a body with Condition left, a body the user owns and a container actor are not lootable", async () => {
  body(loot(), { condition: 4 });
  assert.deepStrictEqual(await start(), { ok: false, reason: "notLootable" });
  body(loot(), { owners: ["u1"] });
  assert.deepStrictEqual(await start(), { ok: false, reason: "own" });
  body(loot(), { type: "container" });
  assert.deepStrictEqual(await start(), { ok: false, reason: "notLootable" });
});

const take = (session, itemId, target = "Actor.mara", userId = "u1") => lootTake({ tokenUuid: "Scene.s.Token.t", sessionId: session, itemId, targetUuid: target, userId });

test("take: an item moves to the character, a container goes with its contents, and the lock is kept alive", async () => {
  const corpse = body(loot());
  const hero = mara();
  const { sessionId } = await start();
  clock += 60000;
  const one = await take(sessionId, "sword");
  assert.deepStrictEqual([one.ok, one.items.map(entry => entry.id), holds(corpse, "sword"), holds(hero, "sword")], [true, ["bag"], false, true]);
  assert.strictEqual(flagsOf.get("orc.lootLock").expiresAt, clock + LOOT_LEASE_MS, "renewed by the take");
  clock += 100000;
  const two = await take(sessionId, "bag");
  assert.strictEqual(two.ok, true, "100 s after the last take is still inside the lease");
  assert.deepStrictEqual([holds(hero, "bag"), holds(hero, "coin"), holds(corpse, "coin")], [true, true, false]);
});

test("take: a session that is not the user's, a lock that ran out, an item that is not on the list and a character that is not theirs are refused, and nothing moves", async () => {
  const corpse = body(loot());
  const hero = mara();
  actor("tom", { type: "character", owners: ["u2"] });
  const { sessionId } = await start();
  assert.strictEqual((await take("wrong", "sword")).reason, "notYours");
  assert.strictEqual((await take(sessionId, "sword", "Actor.mara", "u2")).reason, "notYours");
  assert.strictEqual((await take(sessionId, "hide")).reason, "gone", "natural armor is not on the list");
  assert.strictEqual((await take(sessionId, "coin")).reason, "gone", "an item inside a container is not on the list");
  assert.strictEqual((await take(sessionId, "sword", "Actor.tom")).reason, "badTarget");
  clock += LOOT_LEASE_MS + 1;
  assert.strictEqual((await take(sessionId, "sword")).reason, "expired");
  assert.deepStrictEqual([holds(corpse, "sword"), holds(hero, "sword")], [true, false]);
});

test("take: a transfer that fails leaves the item on the body, the lock stays, and the user can try again", async () => {
  const corpse = body(loot());
  const hero = actor("mara", { type: "character", owners: ["u1"], failCreate: true });
  const { sessionId } = await start();
  const result = await take(sessionId, "sword");
  assert.deepStrictEqual([result.ok, result.reason, holds(corpse, "sword"), holds(hero, "sword")], [false, "failed", true, false]);
  assert.strictEqual(flagsOf.get("orc.lootLock").sessionId, sessionId);
});

test("take: a lease that cannot be renewed after the item moved still counts as a take", async () => {
  const corpse = body(loot());
  const hero = mara();
  const { sessionId } = await start();
  corpse.setFlag = async () => { throw new Error("flag failed"); };
  const result = await take(sessionId, "sword");
  assert.deepStrictEqual([result.ok, holds(corpse, "sword"), holds(hero, "sword")], [true, false, true]);
});

test("end: the user's own session lets the body go; another session leaves the lock alone", async () => {
  body(loot());
  const { sessionId } = await start();
  await lootEnd({ tokenUuid: "Scene.s.Token.t", sessionId: "other", userId: "u1" });
  assert.ok(flagsOf.has("orc.lootLock"));
  await lootEnd({ tokenUuid: "Scene.s.Token.t", sessionId, userId: "u2" });
  assert.ok(flagsOf.has("orc.lootLock"));
  assert.deepStrictEqual(await lootEnd({ tokenUuid: "Scene.s.Token.t", sessionId, userId: "u1" }), { ok: true });
  assert.ok(!flagsOf.has("orc.lootLock"));
  assert.strictEqual((await start("u2")).ok, true);
});

import { isProtectedItem } from "../module/rules/index.mjs";
test("only a GM moves skills, natural weapons and natural armor: they are protected and never on a loot list", () => {
  assert.ok(isProtectedItem({ type: "skill", system: {} }));
  assert.ok(isProtectedItem({ type: "weapon", system: { natural: true, quality: 8 } }));
  assert.ok(isProtectedItem({ type: "weapon", system: { quality: 0 } }));
  assert.ok(isProtectedItem({ type: "armor", system: { quality: -1 } }));
  assert.ok(!isProtectedItem({ type: "weapon", system: { quality: 8 } }));
  assert.ok(!isProtectedItem({ type: "gear", system: {} }));
});
