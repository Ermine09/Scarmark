// Action sets: which actions a set picks, the sets a trigger has, and the grouping of the panel rows.
import { test } from "node:test";
import assert from "node:assert";
import { actionsFor, actionSetsOf, groupBySet } from "../module/rules/index.mjs";

const action = (set, effect = "x") => ({ when: "used", kind: "effect", effect, set });

test("actionsFor: a set picks its own actions, no set picks all", () => {
  const list = [action("Tear", "a"), action("Clean", "b"), action("", "c")];
  assert.deepStrictEqual(actionsFor(list, "used").map(a => a.effect), ["a", "b", "c"]);
  assert.deepStrictEqual(actionsFor(list, "used", "Clean").map(a => a.effect), ["b"]);
  assert.deepStrictEqual(actionsFor(list, "used", "").map(a => a.effect), ["c"]);
});

test("actionSetsOf: the sets with something to do, in order, once each; unfinished ones do not count", () => {
  const list = [action("Tear"), action("Clean"), action("Tear", "y"), { when: "used", kind: "effect", effect: "", set: "Empty" }];
  assert.deepStrictEqual(actionSetsOf(list, "used"), ["Tear", "Clean"]);
  assert.deepStrictEqual(actionSetsOf([action("")], "used"), [""]);
  assert.deepStrictEqual(actionSetsOf([], "used"), []);
});

test("groupBySet: plain first, named in order of appearance, followers stay under their test, headings only with a named set", () => {
  const rows = [{ setKey: "B", depth: 0, n: 1 }, { setKey: "B", depth: 1, n: 2 }, { setKey: "", depth: 0, n: 3 }, { setKey: "A", depth: 0, n: 4 }, { setKey: "B", depth: 0, n: 5 }];
  const out = groupBySet(rows);
  assert.deepStrictEqual(out.map(r => r.n), [3, 1, 2, 5, 4]);
  assert.deepStrictEqual(out.map(r => r.setHeading), ["", "B", null, null, "A"]);
  assert.deepStrictEqual(groupBySet([{ setKey: "", depth: 0 }]).map(r => r.setHeading), [null]);
});
