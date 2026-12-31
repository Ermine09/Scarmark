// The toxicity effect of a consumable: the pure plan (rules/toxicity.mjs) and the hook that writes it (foundry/toxicity-effect.mjs).
import "./support/foundry-stub.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert";
import { toxicityEffectData, toxicityPlan, isEditedToxicityEffect, isToxicityEffect, uniqueConflict } from "../module/rules/index.mjs";
import { rememberToxicity, syncToxicityEffect } from "../module/foundry/toxicity-effect.mjs";

const ME = "me";
let hadUser;
before(() => { hadUser = Object.hasOwn(globalThis.game, "user") ? globalThis.game.user : undefined; globalThis.game.user = { id: ME }; });
after(() => { if (hadUser === undefined) delete globalThis.game.user; else globalThis.game.user = hadUser; });

const made = (toxicity, extra = {}) => ({ id: "e1", ...toxicityEffectData({ name: "Beer", img: "b.svg", toxicity }), ...extra });

test("toxicityEffectData: named like the item, -toxicity on Vitality, 3 hours, flagged as the system's own", () => {
  const data = toxicityEffectData({ name: "Beer", img: "b.svg", toxicity: 5 });
  assert.strictEqual(data.name, "Beer");
  assert.deepStrictEqual(data.duration, { value: 10800, units: "seconds" });
  assert.strictEqual(data.transfer, false);
  assert.strictEqual(data.system.changes.length, 1);
  assert.deepStrictEqual([data.system.changes[0].type, data.system.changes[0].value, data.system.changes[0].priority], ["add", -5, 20]);
  assert.match(data.system.changes[0].key, /Vitality$/);
  assert.ok(isToxicityEffect(data));
  assert.ok(!isToxicityEffect({ name: "Mine", flags: {} }));
});

test("toxicityPlan: a toxicity of 0 on a consumable does nothing; a toxicity above 0 makes the effect", () => {
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 0, now: 0, effects: [] }), { kind: "none" });
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 0, now: 3, effects: [] }), { kind: "create" });
});

test("toxicityPlan: an item that is not consumable gets nothing, whatever its toxicity", () => {
  assert.deepStrictEqual(toxicityPlan({ consumable: false, was: 0, now: 3, effects: [] }), { kind: "none" });
  assert.deepStrictEqual(toxicityPlan({ consumable: false, was: 3, now: 0, effects: [made(3)] }), { kind: "none" });
});

test("toxicityPlan: an effect the author deleted is not made again by a change from 3 to 4, only by 0 to above 0", () => {
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 4, effects: [] }), { kind: "none" });
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 0, now: 4, effects: [] }), { kind: "create" });
});

test("toxicityPlan: a new toxicity changes only the value of the Vitality change, the rest of the effect stays", () => {
  const extra = { key: "x", type: "add", value: 1 };
  const effect = made(3);
  effect.name = "Strong beer";
  effect.duration = { value: 6, units: "hours" };
  effect.system.changes.push(extra);
  const plan = toxicityPlan({ consumable: true, was: 3, now: 7, effects: [effect] });
  assert.strictEqual(plan.kind, "update");
  assert.deepStrictEqual(plan.changes.map(c => c.value), [-7, 1]);
  assert.deepStrictEqual(plan.changes[1], extra);
  assert.strictEqual(plan.id, "e1");
});

test("toxicityPlan: the same toxicity, or a Vitality change the author took out, does nothing", () => {
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 3, effects: [made(3)] }), { kind: "none" });
  const stripped = made(3);
  stripped.system.changes = [];
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 4, effects: [stripped] }), { kind: "none" });
});

test("toxicityPlan: an effect the author made is never touched", () => {
  const own = { id: "o", name: "Mine", flags: {}, system: { changes: [] } };
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 0, effects: [own] }), { kind: "none" });
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 5, effects: [own] }), { kind: "none" });
});

test("toxicityPlan: toxicity 0 removes the effect, and says whether it had been edited", () => {
  assert.deepStrictEqual(toxicityPlan({ consumable: true, was: 3, now: 0, effects: [made(3)] }), { kind: "remove", id: "e1", edited: false });
  const longer = made(3, { duration: { value: 6, units: "hours" } });
  assert.strictEqual(toxicityPlan({ consumable: true, was: 3, now: 0, effects: [longer] }).edited, true);
});

test("isEditedToxicityEffect: another length, more changes or switched off count as edited; another value or name does not", () => {
  assert.ok(!isEditedToxicityEffect(made(3)));
  assert.ok(!isEditedToxicityEffect({ ...made(3), name: "Renamed" }));
  const changed = made(3);
  changed.system.changes[0].value = -9;
  assert.ok(!isEditedToxicityEffect(changed));
  assert.ok(isEditedToxicityEffect(made(3, { disabled: true })));
  assert.ok(isEditedToxicityEffect(made(3, { duration: { value: 1, units: "hours" } })));
  const more = made(3);
  more.system.changes.push({ key: "x", type: "add", value: 1 });
  assert.ok(isEditedToxicityEffect(more));
});

/** A gear item with embedded-effect writes recorded. */
function gear({ toxicity, consumable = true, effects = [], parent = null }) {
  const calls = [];
  const item = {
    type: "gear", name: "Beer", img: "b.svg", parent,
    system: { toxicity, consumable },
    effects: effects.map(e => ({ id: e.id, toObject: () => structuredClone(e) })),
    createEmbeddedDocuments: async (type, data) => { calls.push(["create", data]); },
    updateEmbeddedDocuments: async (type, data) => { calls.push(["update", data]); },
    deleteEmbeddedDocuments: async (type, ids) => { calls.push(["delete", ids]); }
  };
  return { item, calls };
}
const saved = async ({ was, ...spec }, userId = ME) => {
  const { item, calls } = gear(spec);
  const options = {};
  rememberToxicity({ ...item, system: { ...item.system, toxicity: was } }, { system: { toxicity: spec.toxicity } }, options);
  await syncToxicityEffect(item, { system: { toxicity: spec.toxicity } }, options, userId);
  return calls;
};

test("hook: raising the toxicity of a consumable from 0 creates the effect on the item", async () => {
  const calls = await saved({ was: 0, toxicity: 4 });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0][0], "create");
  assert.strictEqual(calls[0][1][0].system.changes[0].value, -4);
});

test("hook: a change of the toxicity updates only the Vitality change", async () => {
  const calls = await saved({ was: 4, toxicity: 6, effects: [made(4)] });
  assert.deepStrictEqual(calls.map(c => c[0]), ["update"]);
  assert.strictEqual(calls[0][1][0]["system.changes"][0].value, -6);
});

test("hook: toxicity 0 deletes the effect, and an edited one gives a warning first", async () => {
  const warnings = [];
  const keep = globalThis.ui.notifications.warn;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  try {
    assert.deepStrictEqual((await saved({ was: 4, toxicity: 0, effects: [made(4)] })).map(c => c[0]), ["delete"]);
    assert.strictEqual(warnings.length, 0, "an untouched effect goes without a warning");
    const calls = await saved({ was: 4, toxicity: 0, effects: [made(4, { duration: { value: 9, units: "hours" } })] });
    assert.deepStrictEqual(calls.map(c => c[0]), ["delete"], "it is removed all the same");
    assert.match(warnings.join(" "), /toxicityEffectRemovedEdited/);
  } finally { globalThis.ui.notifications.warn = keep; }
});

test("hook: an item on a character, another user's change, and an update that is not about toxicity are left alone", async () => {
  assert.deepStrictEqual(await saved({ was: 0, toxicity: 4, parent: { documentName: "Actor" } }), []);
  assert.deepStrictEqual(await saved({ was: 0, toxicity: 4 }, "someone-else"), []);
  const { item, calls } = gear({ toxicity: 4 });
  await syncToxicityEffect(item, { name: "x" }, {}, ME);
  assert.deepStrictEqual(calls, []);
});

test("hook: a failed write is logged and does not throw", async () => {
  const { item } = gear({ toxicity: 4 });
  item.createEmbeddedDocuments = async () => { throw new Error("nope"); };
  const keep = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args);
  try {
    await syncToxicityEffect(item, { system: { toxicity: 4 } }, { scarmarkToxicityWas: 0 }, ME);
  } finally { console.error = keep; }
  assert.strictEqual(logged.length, 1);
});

test("the toxicity effect is named like the item but never counts as the same effect as the item's own unique one, in either direction", () => {
  const own = { name: "Vetměkuk", flags: { scarmark: { unique: true } } };
  const toxicity = toxicityEffectData({ name: "Vetměkuk", toxicity: 20 });
  assert.strictEqual(uniqueConflict([own], toxicity), null, "the potion's effect is already there, the toxicity still goes on");
  assert.strictEqual(uniqueConflict([toxicity], own), null, "the toxicity is already there, the potion's effect still goes on");
  assert.strictEqual(uniqueConflict([toxicity], { ...toxicity }), null, "two drinks add two toxicities");
  assert.strictEqual(uniqueConflict([own], own), own, "other unique effects still refuse a second copy");
});
