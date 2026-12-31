// The order of the containers (the Containers section and the store dialog): rules/inventory.mjs containerTree.
import { test } from "node:test";
import assert from "node:assert";
import { containerTree, canBeStored } from "../module/rules/index.mjs";

const box = (id, sort, container = "") => ({ id, type: "container", sort, system: { container, quantity: 1, weight: 1, maxCapacity: 10 } });

test("containerTree: top level by sort, each followed by the containers in it, one level deeper; a container whose own is gone is top level", () => {
  const items = [box("b", 20), box("a", 10), box("pouch", 5, "a"), box("purse", 1, "pouch"), box("lost", 30, "gone")];
  assert.deepStrictEqual(containerTree(items).map(({ box: { id }, depth }) => `${id}:${depth}`), ["a:0", "pouch:1", "purse:2", "b:0", "lost:0"]);
  assert.deepStrictEqual(containerTree([box("x", 1, "y"), box("y", 2, "x")]).map(({ box: { id } }) => id), []);
});

test("canBeStored: a container that holds no container may be stored, one that holds a pouch may not", () => {
  const items = [box("pack", 1), box("pouch", 2, "pack"), box("purse", 3)];
  assert.strictEqual(canBeStored(items, "purse"), true);
  assert.strictEqual(canBeStored(items, "pouch"), true);
  assert.strictEqual(canBeStored(items, "pack"), false);
});
