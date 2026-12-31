// The undo of a move of the time: what time changes, and the plan that gives it back.
import { test } from "node:test";
import assert from "node:assert";
import { isTimeDriven, planUndo, withMove, entryKey } from "../module/rules/index.mjs";
import { FLAGS } from "../module/constants.mjs";

const AT = 1_000_000;
const WINDOW = 10_000;
const when = { at: AT, windowMs: WINDOW };
const S = FLAGS.scope;

const wound = (id, o = {}) => ({ kind: "wound", uuid: `Actor.a.Item.${id}`, parent: "Actor.a", id, data: { _id: id, system: { woundLevel: 3, healDays: 7, healStamp: 100, vital: "", ...o } } });
const effect = (id, data = {}, entry = {}) => ({ kind: "effect", uuid: `Actor.a.ActiveEffect.${id}`, parent: "Actor.a", id, created: 0, data: { _id: id, disabled: false, start: { time: 0 }, duration: { value: 1, units: "hours", expired: false }, flags: {}, ...data }, ...entry });
const plan = (saved, now) => planUndo(saved, now, when);

test("isTimeDriven: a duration in world time, an end stamp, a wait or an item to take away; nothing else", () => {
  assert.strictEqual(isTimeDriven({ duration: { value: 2, units: "hours" } }), true);
  assert.strictEqual(isTimeDriven({ flags: { [S]: { [FLAGS.expireWorldTime]: 500 } } }), true);
  assert.strictEqual(isTimeDriven({ flags: { [S]: { [FLAGS.startsAt]: 500 } } }), true);
  assert.strictEqual(isTimeDriven({ flags: { [S]: { [FLAGS.removeItemOnExpiry]: true } } }), true);
  assert.strictEqual(isTimeDriven({ duration: { units: "rounds", value: 3 } }), false);
  assert.strictEqual(isTimeDriven({ flags: { [S]: { [FLAGS.startsAt]: null } } }), false);
  assert.strictEqual(isTimeDriven({}), false);
  assert.strictEqual(isTimeDriven(undefined), false);
});

test("undo: nothing changed, nothing to do", () => {
  const state = [wound("w1"), effect("e1")];
  assert.deepStrictEqual(plan(state, state), { create: [], update: [], remove: [] });
  assert.deepStrictEqual(plan([], []), { create: [], update: [], remove: [] });
});

test("undo: a wound that healed in place gets its days, level, clock and vital state back", () => {
  const before = wound("w1", { woundLevel: 5, healDays: 20, healStamp: 100, vital: "out" });
  const after = wound("w1", { woundLevel: 2, healDays: 3, healStamp: 86500, vital: "" });
  assert.deepStrictEqual(plan([before], [after]).update, [{
    kind: "wound", parent: "Actor.a",
    changes: { _id: "w1", "system.woundLevel": 5, "system.healDays": 20, "system.healStamp": 100, "system.vital": "out" }
  }]);
});

test("undo: only the fields time changes are put back, a name the GM edited since stays", () => {
  const before = wound("w1");
  const after = { ...wound("w1", { healDays: 2 }), data: { _id: "w1", name: "Edited", system: { woundLevel: 3, healDays: 2, healStamp: 100, vital: "" } } };
  assert.deepStrictEqual(plan([before], [after]).update[0].changes, { _id: "w1", "system.healDays": 7 });
});

test("undo: a wound that healed away (deleted) is made again with its data", () => {
  const before = wound("w1", { woundLevel: 1, healDays: 1 });
  assert.deepStrictEqual(plan([before], []).create, [{ kind: "wound", parent: "Actor.a", data: before.data }]);
});

test("undo: an effect that ran out (deleted) is made again", () => {
  const before = effect("e1");
  assert.deepStrictEqual(plan([before], []).create, [{ kind: "effect", parent: "Actor.a", data: before.data }]);
});

test("undo: a waiting effect that started goes back to waiting, and the end stamp the start gave it is removed", () => {
  const before = effect("e1", { disabled: true, start: { time: 0 }, flags: { [S]: { [FLAGS.startsAt]: 600 } } });
  const after = effect("e1", { disabled: false, start: { time: 600 }, flags: { [S]: { [FLAGS.startsAt]: null, [FLAGS.expireWorldTime]: 4200 } } });
  assert.deepStrictEqual(plan([before], [after]).update[0].changes, {
    _id: "e1",
    disabled: true,
    "start.time": 0,
    [`flags.${S}.-=${FLAGS.expireWorldTime}`]: null,
    [`flags.${S}.${FLAGS.startsAt}`]: 600
  });
});

test("undo: an effect Foundry marked as run out is not run out again", () => {
  const before = effect("e1");
  const after = effect("e1", { duration: { value: 1, units: "hours", expired: true } });
  assert.deepStrictEqual(plan([before], [after]).update[0].changes, { _id: "e1", "duration.expired": false });
});

test("undo: an item an effect took away comes back with its effects, which are not made a second time", () => {
  const item = { kind: "item", uuid: "Actor.a.Item.i1", parent: "Actor.a", id: "i1", data: { _id: "i1", effects: [{ _id: "e9" }] } };
  const inside = { ...effect("e9"), uuid: "Actor.a.Item.i1.ActiveEffect.e9", parent: "Actor.a.Item.i1" };
  const result = plan([item, inside], []);
  assert.deepStrictEqual(result.create, [{ kind: "item", parent: "Actor.a", data: item.data }]);
});

test("undo: a follower put on in the moments after the move is taken away; one made by hand later is left", () => {
  const follower = effect("f1", {}, { created: AT + 400 });
  const late = effect("f2", {}, { created: AT + WINDOW + 1 });
  const early = effect("f3", {}, { created: AT - 1 });
  assert.deepStrictEqual(plan([], [follower, late, early]).remove, [{ kind: "effect", parent: "Actor.a", id: "f1" }]);
});

test("undo: a wound made since is never taken away", () => {
  assert.deepStrictEqual(plan([], [wound("new")]).remove, []);
});

test("entryKey: the same id on two holders is two entries", () => {
  assert.notStrictEqual(entryKey({ parent: "Actor.a", id: "x" }), entryKey({ parent: "Actor.b", id: "x" }));
});

test("withMove: keeps the last moves, the newest at the end", () => {
  let moves = [];
  for (const n of [1, 2, 3, 4, 5]) moves = withMove(moves, { n }, 3);
  assert.deepStrictEqual(moves, [{ n: 3 }, { n: 4 }, { n: 5 }]);
});
