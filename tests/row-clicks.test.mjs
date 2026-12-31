// The pure part of the row clicks of the actor sheets (sheets/row-clicks.mjs isPlainClick): which press and release counts as a click that opens a sheet. The timers and the wiring need Foundry (docs/SMOKE_TEST.md).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { isPlainClick } from "../module/sheets/row-clicks.mjs";
import { CLICK_MAX_MS, CLICK_MAX_PX } from "../module/config/index.mjs";

const press = (over = {}) => ({ released: true, time: 1000, releaseTime: 1050, x: 10, y: 10, releaseX: 12, releaseY: 11, ...over });

test("a short press that stays where it started is a click", () => {
  assert.strictEqual(isPlainClick(press(), 1), true);
});

test("no press, a press that was not released, or part of a double click is not a click", () => {
  assert.strictEqual(isPlainClick(null, 1), false);
  assert.strictEqual(isPlainClick(press({ released: false }), 1), false);
  assert.strictEqual(isPlainClick(press(), 2), false);
});

test("a press held longer than CLICK_MAX_MS or moved further than CLICK_MAX_PX is a drag, not a click", () => {
  assert.strictEqual(isPlainClick(press({ releaseTime: 1000 + CLICK_MAX_MS }), 1), true);
  assert.strictEqual(isPlainClick(press({ releaseTime: 1001 + CLICK_MAX_MS }), 1), false);
  assert.strictEqual(isPlainClick(press({ releaseX: 10 + CLICK_MAX_PX, releaseY: 10 }), 1), true);
  assert.strictEqual(isPlainClick(press({ releaseX: 10 + CLICK_MAX_PX + 1, releaseY: 10 }), 1), false);
});
