// What a carried character weighs for its carrier (rules/carrying.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { bodyWeightKg, carriedWeightKg, tokenAreaOf } from "../module/rules/index.mjs";

test("body weight: the default follows the size of the token, a cat to a horse to a giant", () => {
  const side = (side) => bodyWeightKg(side * side);
  assert.deepStrictEqual([0.3, 0.5, 1, 1.5, 2].map(side), [4, 15, 75, 200, 600]);
});

test("body weight: between the rows the weight rises smoothly, beyond them it goes on", () => {
  const kg = (side) => bodyWeightKg(side * side);
  assert.ok(kg(0.7) > 15 && kg(0.7) < 75);
  assert.ok(kg(1.2) > 75 && kg(1.2) < 200);
  assert.ok(kg(0.1) < 4 && kg(0.1) > 0);
  assert.ok(kg(3) > 600);
});

test("body weight: the sheet override wins when above 0, else the default; no area counts as one square", () => {
  assert.strictEqual(bodyWeightKg(1, 62), 62);
  assert.strictEqual(bodyWeightKg(1, 0), 75);
  assert.strictEqual(bodyWeightKg(1, null), 75);
  assert.strictEqual(bodyWeightKg(undefined), 75);
});

test("carried weight: the body plus the gear, rounded to a gram", () => {
  assert.strictEqual(carriedWeightKg(4, 1.5), 5.5);
  assert.strictEqual(carriedWeightKg(4), 4);
});

test("the scale of a token counts in its area, bigger and smaller", () => {
  assert.strictEqual(tokenAreaOf({ width: 1, height: 1 }), 1);
  assert.strictEqual(tokenAreaOf({ width: 1, height: 1, texture: { scaleX: 0.5, scaleY: 0.5 } }), 0.25);
  assert.strictEqual(tokenAreaOf({ width: 1, height: 1, texture: { scaleX: 2, scaleY: 2 } }), 4);
  assert.strictEqual(tokenAreaOf({ width: 1, height: 1, texture: { scaleX: -1, scaleY: 1 } }), 1);
  assert.strictEqual(tokenAreaOf({ width: 2, height: 2 }), 4);
  assert.strictEqual(tokenAreaOf(undefined), 1);
});
