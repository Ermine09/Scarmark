import { test } from "node:test";
import assert from "node:assert";
import { dropPlace } from "../module/view/section-layout.mjs";

const s = (id, left, top, right, bottom) => ({ id, rect: { left, top, right, bottom } });
// a over the whole width, then b beside c over d
const rows = [[[s("a", 0, 0, 800, 100)]], [[s("b", 0, 110, 395, 410)], [s("c", 405, 110, 800, 180), s("d", 405, 190, 800, 260)]]];
const at = (x, y, dragged) => {
  const place = dropPlace(rows, { x, y }, dragged);
  return place && [place.target, place.zone, place.band];
};

test("above the two columns, and above or below a block inside a column", () => {
  assert.deepStrictEqual(at(200, 115, "d"), ["b", "before", true]);
  assert.deepStrictEqual(at(600, 195, "a"), ["d", "before", false]);
  assert.deepStrictEqual(at(600, 250, "a"), ["d", "after", false]);
});

test("the empty room under a shorter column, a block alone, and the dragged block itself", () => {
  assert.deepStrictEqual(at(600, 350, "a"), ["d", "after", false]);
  assert.deepStrictEqual(at(200, 50, "d"), ["a", "left", false]);
  assert.deepStrictEqual(at(200, 3, "d"), ["a", "before", true]);
  assert.strictEqual(at(200, 50, "a"), null);
});
