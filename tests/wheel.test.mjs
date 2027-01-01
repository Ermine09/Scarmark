import { test } from "node:test";
import assert from "node:assert/strict";
import { wheelTurn } from "../module/helpers/wheel.mjs";

test("the wheel stops with the chosen field under the pointer on the right", () => {
  for (let index = 0; index < 12; index++) {
    for (const offset of [-10, 0, 10]) {
      // The pointer is at 90 degrees from the top; field `index` starts there + 30 * index at rest.
      const underPointer = Math.floor((((-wheelTurn(index, offset)) % 360) + 360) % 360 / 30);
      assert.strictEqual(underPointer, index);
    }
  }
});
