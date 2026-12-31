// The steps of bleeding outside combat (rules/healing.mjs bleedTicks).
import { test } from "node:test";
import assert from "node:assert/strict";
import { bleedTicks } from "../module/rules/healing.mjs";

test("one step per full interval, the rest is kept", () => {
  assert.deepEqual(bleedTicks(100, 750, 300), { ticks: 2, stamp: 700 });
  assert.deepEqual(bleedTicks(100, 399, 300), { ticks: 0, stamp: 100 });
});

test("no stamp or a clock moved back starts counting now", () => {
  assert.deepEqual(bleedTicks(undefined, 500, 300), { ticks: 0, stamp: 500 });
  assert.deepEqual(bleedTicks(900, 500, 300), { ticks: 0, stamp: 500 });
});
