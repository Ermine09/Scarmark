// The updates that belong to somebody else (combat/gm-update.mjs): the owner does them, anybody else asks the active GM, and the GM-side handlers accept only what combat wears or breaks.
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { updateCombatItem, spendOnHitCharge, registerCombatQueries, markRegionSpent, pauseForAll } from "../module/helpers/combat/gm-update.mjs";
import { QUERIES, FLAGS } from "../module/constants.mjs";

const GLOBALS = ["Item", "Actor", "ActiveEffect", "fromUuid"];
const saved = {};
let warnings;
let queries;
let gmAnswer;

class FakeItem {
  constructor(type, system = {}, coverage) {
    this.type = type;
    this.updates = [];
    this._source = { system: { coverage } };
    this.system = system;
  }
  async update(changes) { this.updates.push(changes); }
}
class FakeActor {}
class FakeEffect {
  constructor(parentType, flags = {}) {
    this.parent = { type: parentType };
    this.flags = new Map(Object.entries(flags));
    this.deleted = false;
    this.flagWrites = [];
  }
  getFlag(scope, key) { return this.flags.get(key); }
  async setFlag(scope, key, value) { this.flagWrites.push([key, value]); this.flags.set(key, value); }
  async delete() { this.deleted = true; }
}

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  saved.warn = globalThis.ui.notifications.warn;
  saved.users = globalThis.game.users;
  saved.user = globalThis.game.user;
  saved.log = console.warn;
  saved.queries = globalThis.CONFIG.queries;
  saved.togglePause = globalThis.game.togglePause;
  globalThis.Item = FakeItem;
  globalThis.Actor = FakeActor;
  globalThis.ActiveEffect = FakeEffect;
  warnings = [];
  queries = [];
  gmAnswer = () => true;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  console.warn = () => {};
  globalThis.game.user = { id: "player", isGM: false };
  globalThis.game.users = { activeGM: { id: "gm", query: async (name, payload) => { queries.push({ name, payload }); return gmAnswer(name, payload); } } };
  globalThis.CONFIG.queries = {};
  registerCombatQueries();
});
afterEach(() => {
  for (const name of GLOBALS) globalThis[name] = saved[name];
  Object.assign(globalThis.game, { users: saved.users, user: saved.user, togglePause: saved.togglePause });
  globalThis.ui.notifications.warn = saved.warn;
  console.warn = saved.log;
  globalThis.CONFIG.queries = saved.queries;
});

const owned = (item, isOwner = true) => Object.assign(item, { isOwner, uuid: "Item.x" });
const handler = (name) => globalThis.CONFIG.queries[name];
const serve = (document) => { globalThis.fromUuid = async () => document; };

test("registerCombatQueries: the five combat queries are answered", () => {
  for (const name of ["updateCombatItem", "spendOnHitCharge", "removeEffects", "spendRegionBehavior", "pauseGame"]) assert.equal(typeof handler(QUERIES[name]), "function", name);
});

test("updateCombatItem: the owner updates at once and no GM is asked", async () => {
  const item = owned(new FakeItem("weapon"));
  assert.equal(await updateCombatItem(item, { "system.broken": true }), true);
  assert.deepEqual(item.updates, [{ "system.broken": true }]);
  assert.deepEqual(queries, []);
});

test("updateCombatItem: a user who does not own it asks the active GM with the uuid and the changes", async () => {
  const item = owned(new FakeItem("weapon"), false);
  assert.equal(await updateCombatItem(item, { "system.quality": 4 }), true);
  assert.deepEqual(item.updates, [], "not touched locally");
  assert.deepEqual(queries, [{ name: QUERIES.updateCombatItem, payload: { uuid: "Item.x", changes: { "system.quality": 4 } } }]);
});

test("updateCombatItem: with no GM online the user is told and nothing is done", async () => {
  globalThis.game.users = { activeGM: null };
  const item = owned(new FakeItem("weapon"), false);
  assert.equal(await updateCombatItem(item, { "system.broken": true }), false);
  assert.deepEqual(warnings, ["SCARMARK.CombatAuto.needGM"]);
});

test("updateCombatItem: a GM who refuses is reported, not mistaken for a missing GM", async () => {
  gmAnswer = () => { throw new Error("refused"); };
  const item = owned(new FakeItem("weapon"), false);
  assert.equal(await updateCombatItem(item, { "system.broken": true }), false);
  assert.deepEqual(warnings, ["SCARMARK.CombatAuto.gmFailed"]);
});

test("the GM-side update applies only broken and quality, cleaned, and leaves everything else out", async () => {
  const weapon = new FakeItem("weapon");
  serve(weapon);
  const done = await handler(QUERIES.updateCombatItem)({ uuid: "Item.x", changes: { "system.broken": 1, "system.quality": "6.8", name: "Hacked", "system.impact.blunt": 99 } });
  assert.equal(done, true);
  assert.deepEqual(weapon.updates, [{ "system.broken": true, "system.quality": 6 }]);
});

test("the GM-side update of armor takes the wear of its locations and nothing else of the coverage", async () => {
  const coverage = [{ type: "head", side: "", wear: 0 }, { type: "torso", side: "", wear: 1 }];
  const armor = new FakeItem("armor", {}, coverage);
  serve(armor);
  await handler(QUERIES.updateCombatItem)({ uuid: "Item.x", changes: { "system.coverage": [{ type: "head", side: "", wear: 2 }, { type: "torso", side: "", wear: 1 }] } });
  assert.deepEqual(armor.updates, [{ "system.coverage": [{ type: "head", side: "", wear: 2 }, { type: "torso", side: "", wear: 1 }] }]);
  const other = new FakeItem("armor", {}, coverage);
  serve(other);
  await assert.rejects(handler(QUERIES.updateCombatItem)({ uuid: "Item.x", changes: { "system.coverage": [{ type: "legs", side: "", wear: 2 }, { type: "torso", side: "", wear: 1 }] } }), /nothingToUpdate/);
  assert.deepEqual(other.updates, [], "a changed location list is not wear");
});

test("the GM-side update refuses a document that is not a weapon or armor item, and a changes list with nothing allowed", async () => {
  for (const document of [new FakeItem("gear"), new FakeItem("injury"), new FakeActor(), null]) {
    serve(document);
    await assert.rejects(handler(QUERIES.updateCombatItem)({ uuid: "x", changes: { "system.broken": true } }), /invalidCombatItem/);
    if (document?.updates) assert.deepEqual(document.updates, []);
  }
  const weapon = new FakeItem("weapon");
  serve(weapon);
  await assert.rejects(handler(QUERIES.updateCombatItem)({ uuid: "x", changes: { name: "x", "system.quality": "abc" } }), /nothingToUpdate/);
  await assert.rejects(handler(QUERIES.updateCombatItem)(), /nothingToUpdate/);
  assert.deepEqual(weapon.updates, []);
});

test("the GM-side update does not let a non-owner write any whole number into quality", { todo: "rules/combat-update.mjs allowedCombatChanges: system.quality is only truncated, so a client can ask the GM to set 9999 or -3 on a weapon it does not own; wear only ever lowers it and WQ 0 is the body-part sentinel (it should be clamped to 1..current)" }, async () => {
  const weapon = new FakeItem("weapon", { quality: 5 });
  serve(weapon);
  await handler(QUERIES.updateCombatItem)({ uuid: "x", changes: { "system.quality": 9999 } }).catch(() => {});
  const raised = weapon.updates.at(-1)?.["system.quality"];
  assert.ok(raised === undefined || raised <= 5, `quality raised to ${raised}`);
  await handler(QUERIES.updateCombatItem)({ uuid: "x", changes: { "system.quality": -3 } }).catch(() => {});
  const negative = weapon.updates.at(-1)?.["system.quality"];
  assert.ok(negative === undefined || negative >= 1, `quality set to ${negative}`);
});

// ---------- on-hit charges ----------

const poisonedBlade = (charges) => Object.assign(new FakeEffect("weapon", { [FLAGS.onHit]: true, ...(charges !== undefined && { [FLAGS.charges]: charges }) }), { isOwner: true, uuid: "Effect.x" });

test("spendOnHitCharge: one charge fewer; the last charge deletes the effect; no limit is left alone", async () => {
  const three = poisonedBlade(3);
  await spendOnHitCharge(three);
  assert.deepEqual(three.flagWrites, [[FLAGS.charges, 2]]);
  assert.equal(three.deleted, false);
  const one = poisonedBlade(1);
  await spendOnHitCharge(one);
  assert.equal(one.deleted, true);
  const unlimited = poisonedBlade();
  assert.equal(await spendOnHitCharge(unlimited), true);
  assert.deepEqual(unlimited.flagWrites, []);
  assert.equal(unlimited.deleted, false);
});

test("spendOnHitCharge: somebody else's effect goes through the GM", async () => {
  const effect = Object.assign(poisonedBlade(2), { isOwner: false });
  assert.equal(await spendOnHitCharge(effect), true);
  assert.deepEqual(queries, [{ name: QUERIES.spendOnHitCharge, payload: { uuid: "Effect.x" } }]);
  assert.deepEqual(effect.flagWrites, []);
});

test("the GM-side charge handler takes only an on-hit effect of a weapon", async () => {
  const good = poisonedBlade(2);
  serve(good);
  assert.equal(await handler(QUERIES.spendOnHitCharge)({ uuid: "x" }), true);
  assert.deepEqual(good.flagWrites, [[FLAGS.charges, 1]]);
  const onArmor = new FakeEffect("armor", { [FLAGS.onHit]: true, [FLAGS.charges]: 2 });
  const notOnHit = new FakeEffect("weapon", { [FLAGS.charges]: 2 });
  for (const document of [onArmor, notOnHit, new FakeItem("weapon"), null]) {
    serve(document);
    await assert.rejects(handler(QUERIES.spendOnHitCharge)({ uuid: "x" }), /invalidCombatItem/);
  }
  assert.deepEqual([onArmor.flagWrites, notOnHit.flagWrites], [[], []]);
});

// ---------- effects, regions, pause ----------

test("the GM-side removal deletes only the effects that are on the actor and refuses anything but an actor", async () => {
  const deleted = [];
  const actor = Object.assign(new FakeActor(), {
    effects: new Set(["e1"]), items: new Set(["i1"]),
    async deleteEmbeddedDocuments(type, ids) { deleted.push([type, ids]); }
  });
  serve(actor);
  assert.equal(await handler(QUERIES.removeEffects)({ uuid: "a", ids: ["e1", "gone"], itemIds: ["i1"] }), true);
  assert.deepEqual(deleted, [["ActiveEffect", ["e1"]], ["Item", ["i1"]]]);
  serve(new FakeItem("weapon"));
  await assert.rejects(handler(QUERIES.removeEffects)({ uuid: "a", ids: ["e1"] }), /invalidCombatItem/);
});

test("markRegionSpent marks the behavior as spent and pauseForAll pauses the game for everybody", async () => {
  const updates = [];
  await markRegionSpent({ update: async (changes) => { updates.push(changes); } });
  assert.deepEqual(updates, [{ "system.spent": true }]);
  const calls = [];
  globalThis.game.togglePause = (...args) => calls.push(args);
  pauseForAll();
  assert.deepEqual(calls, [[true, { broadcast: true }]]);
});

test("the pause query pauses the game, and the region query marks only a step behavior of the system", async () => {
  const calls = [];
  globalThis.game.togglePause = (...args) => calls.push(args);
  assert.equal(await handler(QUERIES.pauseGame)(), true);
  assert.deepEqual(calls, [[true, { broadcast: true }]]);
  const saveRegion = globalThis.foundry.documents;
  class RegionBehavior {}
  globalThis.foundry.documents = { RegionBehavior };
  try {
    const step = Object.assign(new RegionBehavior(), { type: "step", updates: [], async update(changes) { this.updates.push(changes); } });
    serve(step);
    assert.equal(await handler(QUERIES.spendRegionBehavior)({ uuid: "r" }), true);
    assert.deepEqual(step.updates, [{ "system.spent": true }]);
    const other = Object.assign(new RegionBehavior(), { type: "teleport", updates: [], async update(changes) { this.updates.push(changes); } });
    serve(other);
    await assert.rejects(handler(QUERIES.spendRegionBehavior)({ uuid: "r" }), /invalidCombatItem/);
    assert.deepEqual(other.updates, []);
  } finally {
    if (saveRegion === undefined) delete globalThis.foundry.documents; else globalThis.foundry.documents = saveRegion;
  }
});
