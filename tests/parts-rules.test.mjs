// Parts of an item: the ways it can be destroyed and the items its parts become (rules/parts.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { hasDestroyContent, destroyTypesOf, destroyWaysOf, partsOfType, partItemData, madeItemData } from "../module/rules/parts.mjs";

test("destroy types: plain first, then the types of the parts and of the destroyed actions, once each", () => {
  const parts = [{ type: "Cut" }, { type: "" }, { type: "Break" }, { type: "Cut" }];
  const actions = [{ when: "destroyed", kind: "message", message: "x", set: "Tear" }, { when: "used", kind: "message", message: "x", set: "Other" }];
  assert.deepStrictEqual(destroyTypesOf({ parts, actions }), ["", "Cut", "Break", "Tear"]);
  assert.deepStrictEqual(destroyTypesOf({}), [""]);
});

test("partsOfType: the parts of one way, the plain way is the empty type", () => {
  const parts = [{ name: "a", type: "Cut" }, { name: "b", type: "" }, { name: "c" }];
  assert.deepStrictEqual(partsOfType(parts, "Cut").map(p => p.name), ["a"]);
  assert.deepStrictEqual(partsOfType(parts, "").map(p => p.name), ["b", "c"]);
});

test("partItemData: a blank part is gear, a snapshot keeps its data; quantity, container and carried come from the place", () => {
  const blank = partItemData({ name: "String", quantity: 3 }, undefined, { container: "c1", carried: true });
  assert.deepStrictEqual(blank, { name: "String", type: "gear", system: { quantity: 3, container: "c1", carried: true } });
  const snap = { _id: "x", _stats: {}, name: "Cord", type: "gear", system: { weight: 1, quantity: 9, container: "old" } };
  const made = partItemData({ name: "", quantity: 0 }, snap, { carried: false });
  assert.strictEqual(made._id, undefined);
  assert.deepStrictEqual(made.system, { weight: 1, quantity: 1, container: "", carried: false });
  assert.strictEqual(made.name, "Cord");
});

test("destroyWaysOf: a way is shown by the name of its action, else by its own text; the plain way has no label of its own", () => {
  const actions = [{ when: "destroyed", kind: "destroy", name: "Vylít", set: "vylit" }, { when: "destroyed", kind: "destroy", name: "", set: "Cut" }];
  assert.deepStrictEqual(destroyWaysOf({ parts: [{ type: "Break" }], actions }), [{ type: "", label: "" }, { type: "Break", label: "Break" }, { type: "vylit", label: "Vylít" }, { type: "Cut", label: "Cut" }]);
});

test("hasDestroyContent: parts or a switched-on destroyed action make destroying more than deleting", () => {
  assert.strictEqual(hasDestroyContent({}), false);
  assert.strictEqual(hasDestroyContent({ parts: [{ name: "a" }] }), true);
  assert.strictEqual(hasDestroyContent({ actions: [{ when: "destroyed", disabled: false }] }), true);
  assert.strictEqual(hasDestroyContent({ actions: [{ when: "destroyed", disabled: true }, { when: "used" }] }), false);
});

test("partItemData: a measured part is one lump whose weight is the quantity in kg and whose value follows the weight", () => {
  const snapshot = { name: "Tallow", type: "gear", system: { tags: ["fat"], weight: 0.3, value: 6, quantity: 1 } };
  const lump = partItemData({ name: "Lůj", quantity: 0.045 }, snapshot, { container: "", carried: true });
  assert.deepStrictEqual([lump.system.quantity, lump.system.weight, lump.system.value], [1, 0.045, 0]); // 0.9 pfennig is rounded down: a value is always whole
  const big = partItemData({ name: "Lůj", quantity: 0.5 }, { ...snapshot, system: { ...snapshot.system, value: 7 } }, {});
  assert.strictEqual(big.system.value, 11);
  const counted = partItemData({ name: "Cord", quantity: 3 }, { name: "Cord", type: "gear", system: { tags: ["string"], weight: 0.05, value: 1 } });
  assert.deepStrictEqual([counted.system.quantity, counted.system.weight], [3, 0.05]);
});

test("madeItemData: named by the player, parts are what was used, weight adds up, value is a whole number rounded down", () => {
  const rope = { id: "a", name: "Rope", quantity: 2, weight: 0.5, value: 3, snapshot: { name: "Rope", type: "gear", system: {} } };
  const wax = { id: "b", name: "Wax", quantity: 1, weight: 0.25, value: 5, measured: true, snapshot: { name: "Wax", type: "gear", system: { tags: ["wax"] } } };
  const made = madeItemData("  Bell pull ", [rope, wax]);
  assert.strictEqual(made.name, "Bell pull");
  assert.deepStrictEqual([made.system.weight, made.system.value], [1.25, 11]);
  assert.deepStrictEqual(made.system.parts.map(part => [part.name, part.quantity]), [["Rope", 2], ["Wax", 0.25]]);
  assert.strictEqual(made.system.partData.b, wax.snapshot);
  assert.strictEqual(madeItemData("", [rope]).name, "Rope");
});
