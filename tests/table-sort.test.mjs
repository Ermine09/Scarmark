// Sorting a table of an actor sheet by a column (view/table-sort.mjs; the wiring is sheets/table-sort.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { isSortableColumn, sortKey, sortedOrder } from "../module/view/table-sort.mjs";

test("isSortableColumn: every column with a label, never the notes or the icons", () => {
  assert.strictEqual(isSortableColumn(["col-num", "fold-2"], "B"), true);
  assert.strictEqual(isSortableColumn(["col-title"], " Name "), true);
  assert.strictEqual(isSortableColumn(["col-notes"], "Notes"), false);
  assert.strictEqual(isSortableColumn(["trait-notes"], "Notes"), false);
  assert.strictEqual(isSortableColumn(["col-actions", "add-gear"], "Add"), false);
  assert.strictEqual(isSortableColumn(["col-actions"], ""), false);
  assert.strictEqual(isSortableColumn(["col-num"], undefined), false);
});

test("sortKey: numbers (also with a unit or a comma), infinity, text, nothing", () => {
  assert.deepStrictEqual(["12", "-3", "1.5 kg", "2,5", "∞", "5/3", "Rope", "  ", null].map(sortKey), [12, -3, 1.5, 2.5, Infinity, "5/3", "Rope", null, null]);
});

test("sortedOrder: ascending, then descending; ties keep their order; empty cells stay last either way", () => {
  const keys = [3, null, 1, "b", 3, "a"];
  assert.deepStrictEqual(sortedOrder([3, 1, 2], false), [1, 2, 0]);
  assert.deepStrictEqual(sortedOrder([3, 1, 2], true), [0, 2, 1]);
  assert.deepStrictEqual(sortedOrder([2, 2, 1], false), [2, 0, 1]);
  assert.deepStrictEqual(sortedOrder([2, 2, 1], true), [0, 1, 2]);
  assert.strictEqual(sortedOrder(keys, false).at(-1), 1);
  assert.strictEqual(sortedOrder(keys, true).at(-1), 1);
  assert.deepStrictEqual(sortedOrder(["Rope 10", "rope 2", "Arrow"], false), [2, 1, 0]);
  assert.deepStrictEqual(sortedOrder([Infinity, 5, Infinity], false), [1, 0, 2]);
});
