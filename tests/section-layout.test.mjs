import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeBands, bandsFromOrder, readLayout, writeLayout, arrangeBands, toggleFolded, dropKind, dropOnSection, dropOnBand
} from "../module/view/section-layout.mjs";

const alone = (...ids) => ids.map(id => [[id]]);

test("normalizeBands drops empty stacks and repeats, and splits a one-stack band into bands of one", () => {
  assert.deepEqual(normalizeBands([[["a", "b"]]]), [[["a"]], [["b"]]]);
  assert.deepEqual(normalizeBands([[["a"], []], [["a"], ["b"]]]), [[["a"]], [["b"]]]);
  assert.deepEqual(normalizeBands([[["b"], ["a", "c"]]]), [[["b"], ["a", "c"]]]);
  assert.deepEqual(normalizeBands([[["a"], ["b"], ["c"]]]), [[["a"], ["b"]]]);
  assert.deepEqual(normalizeBands("nope"), []);
  assert.deepEqual(normalizeBands([null, [[1, "x"]]]), [[["x"]]]);
});

test("bandsFromOrder reads the old order and right lists", () => {
  assert.deepEqual(bandsFromOrder(["b", "a", "c", "e", "d"], ["a", "e"]), [[["b"], ["a"]], [["c"], ["e"]], [["d"]]]);
  assert.deepEqual(bandsFromOrder(["a", "b"], []), alone("a", "b"));
  assert.deepEqual(bandsFromOrder(["a", "b", "c"], ["b", "c"]), [[["a"], ["b"]], [["c"]]]);
});

test("readLayout and writeLayout round trip, keep other actors, and read the old shape", () => {
  const layout = { bands: [[["b"], ["a", "c"]]], folded: ["c"] };
  const raw = writeLayout(writeLayout("", "other", { bands: alone("x"), folded: [] }), "me", layout);
  assert.deepEqual(readLayout(raw, "me"), layout);
  assert.deepEqual(readLayout(raw, "other"), { bands: alone("x"), folded: [] });
  assert.deepEqual(readLayout(JSON.stringify({ me: { order: ["b", "a"], right: ["a"], folded: ["b"] } }), "me"), { bands: [[["b"], ["a"]]], folded: ["b"] });
  assert.deepEqual(readLayout("{broken", "me"), { bands: [], folded: [] });
  assert.deepEqual(readLayout(undefined, "me"), { bands: [], folded: [] });
});

test("arrangeBands puts new sections after the one before them, and the empty new ones last", () => {
  assert.deepEqual(arrangeBands([], ["a", "b", "c"]), alone("a", "b", "c"));
  assert.deepEqual(arrangeBands([[["b"], ["a"]]], ["a", "b", "c"]), [[["b"], ["a"]], [["c"]]]);
  assert.deepEqual(arrangeBands(alone("c", "a"), ["a", "b", "c"], ["b"]), alone("c", "a", "b"));
  assert.deepEqual(arrangeBands([[["b"], ["a", "gone"]]], ["a", "b"]), [[["b"], ["a"]]]);
  assert.deepEqual(arrangeBands([[["b"], ["gone"]]], ["a", "b"]), alone("a", "b"));
});

test("toggleFolded adds and takes out", () => {
  assert.deepEqual(toggleFolded([], "a"), ["a"]);
  assert.deepEqual(toggleFolded(["a", "b"], "a"), ["b"]);
});

test("dropKind: alone, stack or none", () => {
  const layout = { bands: [[["b"], ["a"]], [["c"]], [["d"]]] };
  assert.equal(dropKind(layout, "c", "d"), "alone");
  assert.equal(dropKind(layout, "d", "a"), "stack");
  assert.equal(dropKind(layout, "a", "b"), "alone", "once a has left, b stands alone");
  assert.equal(dropKind(layout, "a", "a"), null);
  assert.equal(dropKind(layout, "a", "zzz"), null);
});

test("the example: B | A, then C | E, D alone", () => {
  let layout = { bands: alone("b", "a", "c", "d", "e"), folded: [] };
  layout = dropOnSection(layout, "a", "b", "right");
  layout = dropOnSection(layout, "e", "c", "right");
  assert.deepEqual(layout.bands, [[["b"], ["a"]], [["c"], ["e"]], [["d"]]]);
});

test("B | A / B | C: a category dropped on A, in a pair, stacks under it", () => {
  let layout = { bands: [[["b"], ["a"]], [["c"]], [["d"]]], folded: [] };
  layout = dropOnSection(layout, "c", "a", "after");
  assert.deepEqual(layout.bands, [[["b"], ["a", "c"]], [["d"]]]);
  layout = dropOnSection(layout, "d", "a", "before");
  assert.deepEqual(layout.bands, [[["b"], ["d", "a", "c"]]]);
  layout = dropOnSection(layout, "d", "b", "left");
  assert.deepEqual(layout.bands, [[["d", "b"], ["a", "c"]]]);
});

test("in a pair left and right count as before and after", () => {
  const layout = { bands: [[["b"], ["a", "c"]]], folded: ["x"] };
  assert.deepEqual(dropOnSection(layout, "c", "a", "left").bands, [[["b"], ["c", "a"]]]);
  assert.deepEqual(dropOnSection(layout, "b", "a", "right").bands, [[["a"], ["b"]], [["c"]]]);
  assert.deepEqual(dropOnSection(layout, "b", "a", "right").folded, ["x"]);
});

test("taking the last category out of a stack turns the band into categories alone", () => {
  const layout = { bands: [[["b"], ["a"]], [["c"]]], folded: [] };
  assert.deepEqual(dropOnSection(layout, "a", "c", "after").bands, alone("b", "c", "a"));
  assert.deepEqual(dropOnSection(layout, "a", "c", "before").bands, alone("b", "a", "c"));
});

test("dropOnSection ignores a drop on itself or an unknown target", () => {
  const layout = { bands: alone("a", "b"), folded: [] };
  assert.deepEqual(dropOnSection(layout, "a", "a", "left").bands, alone("a", "b"));
  assert.deepEqual(dropOnSection(layout, "a", "zzz", "left").bands, alone("a", "b"));
});

test("dropOnBand puts a category above or below a whole band", () => {
  const layout = { bands: [[["b"], ["a", "c"]], [["d"]]], folded: [] };
  assert.deepEqual(dropOnBand(layout, "d", "a", "before").bands, [[["d"]], [["b"], ["a", "c"]]]);
  assert.deepEqual(dropOnBand(layout, "d", "c", "after").bands, [[["b"], ["a", "c"]], [["d"]]]);
  assert.deepEqual(dropOnBand(layout, "c", "d", "before").bands, [[["b"], ["a"]], [["c"]], [["d"]]]);
  assert.deepEqual(dropOnBand(layout, "a", "a", "before").bands, layout.bands);
});
