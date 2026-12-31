// Measured items (rules/measured.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { wholeValue, lumpOf, afterTaking, mergedLump, splitLump } from "../module/rules/measured.mjs";
import { isMeasuredItem, isMeasuredRow } from "../module/rules/tags.mjs";

test("isMeasuredItem and isMeasuredRow: the substances are measured, and so is the row that asks for fuel", () => {
  assert.strictEqual(isMeasuredItem(["wax"]), true);
  assert.strictEqual(isMeasuredItem(["steel", "scrap"]), false);
  assert.strictEqual(isMeasuredItem(undefined), false);
  assert.strictEqual(isMeasuredRow("fuel"), true);
  assert.strictEqual(isMeasuredRow("liquid+fuel"), true);
  assert.strictEqual(isMeasuredRow("cloth+strip"), false);
  assert.strictEqual(isMeasuredRow("liquid"), false);
});

test("lumpOf: a stack of units is the same amount as one lump", () => {
  assert.deepStrictEqual(lumpOf({ quantity: 5, weight: 0.1, value: 2 }), { amount: 0.5, value: 10 });
  assert.deepStrictEqual(lumpOf({ quantity: 1, weight: 0.35, value: 7 }), { amount: 0.35, value: 7 });
});

test("afterTaking: what is left is one lump with the value in proportion; nothing left is null", () => {
  assert.deepStrictEqual(afterTaking({ quantity: 1, weight: 0.5, value: 10 }, 0.1), { quantity: 1, weight: 0.4, value: 8 });
  assert.deepStrictEqual(afterTaking({ quantity: 5, weight: 0.1, value: 2 }, 0.15), { quantity: 1, weight: 0.35, value: 7 });
  assert.strictEqual(afterTaking({ quantity: 1, weight: 0.1, value: 1 }, 0.1), null);
  assert.strictEqual(afterTaking({ quantity: 1, weight: 0.1, value: 1 }, 0.2), null);
});

test("mergedLump and splitLump: amounts and values add up, and a lump halves", () => {
  assert.deepStrictEqual(mergedLump([{ quantity: 1, weight: 0.1, value: 1 }, { quantity: 1, weight: 0.2, value: 2 }, { quantity: 2, weight: 0.05, value: 1 }]), { quantity: 1, weight: 0.4, value: 5 });
  assert.deepStrictEqual(splitLump({ quantity: 1, weight: 0.5, value: 10 }), { keep: { quantity: 1, weight: 0.25, value: 5 }, moved: { quantity: 1, weight: 0.25, value: 5 } });
  assert.strictEqual(splitLump({ quantity: 1, weight: 0.0008, value: 1 }), null);
});

test("wholeValue: a value is always a whole number, rounded down (never below 0)", () => {
  assert.deepStrictEqual([wholeValue(2.9), wholeValue(0.9), wholeValue(3), wholeValue(0.1 * 30), wholeValue(-1), wholeValue("x")], [2, 0, 3, 3, 0, 0]);
  assert.strictEqual(splitLump({ quantity: 1, weight: 1, value: 5 }).keep.value, 2);
});
