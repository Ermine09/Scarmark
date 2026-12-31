// The mannequin of the Armor tab and of the armor sheet: its hit map, its artwork, the slots of the figure and picking coverage on it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { mannequinMap } from "../module/view/mannequin.mjs";
import { FIGURE_SLOTS, slotOf, slotLocation, coverageFigure } from "../module/view/armor-view.mjs";
import { toggleCoverage } from "../module/rules/locations.mjs";
import { MANNEQUIN_SLOTS, MANNEQUIN_SIZE } from "../module/config/index.mjs";

/** RGBA pixels of a width x height picture, opaque (alpha) where the predicate holds. */
const picture = (width, height, inside, alpha = 255) => {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (inside(x, y)) pixels[(y * width + x) * 4 + 3] = alpha;
  return pixels;
};

test("mannequinMap: each pixel goes to the first part that has it; a box and a middle per part; an empty part is null", () => {
  const pictures = [picture(4, 3, (x) => x <= 1), picture(4, 3, (x) => x >= 1), picture(4, 3, () => false)];
  const { map, parts } = mannequinMap(3, (i) => pictures[i], 4, 3, 24);
  assert.deepStrictEqual(Array.from(map), [1, 1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 2], "the overlapping column goes to the earlier part");
  assert.deepStrictEqual(parts[0], { x: 0, y: 0, w: 2, h: 3, cx: 0.5, cy: 1 });
  assert.deepStrictEqual(parts[1], { x: 1, y: 0, w: 3, h: 3, cx: 2.5, cy: 1 }, "the box holds the whole picture, the middle only the pixels the part got");
  assert.strictEqual(parts[2], null);
});

test("mannequinMap: a faint edge is drawn (in the box) but is not part of the hit map", () => {
  const { map, parts } = mannequinMap(1, () => picture(3, 1, (x) => x === 2, 10), 3, 1, 24);
  assert.deepStrictEqual(Array.from(map), [0, 0, 0]);
  assert.deepStrictEqual(parts[0], { x: 2, y: 0, w: 1, h: 1, cx: 2, cy: 0 });
});

test("the mannequin has a part for every slot of the figure, and a picture of the right size for each", () => {
  assert.deepStrictEqual([...MANNEQUIN_SLOTS].sort(), [...FIGURE_SLOTS.left, ...FIGURE_SLOTS.right].sort());
  for (const file of ["mannequin", ...MANNEQUIN_SLOTS]) {
    const path = new URL(`../artwork/mannequin/${file}.png`, import.meta.url);
    assert.ok(existsSync(path), `artwork/mannequin/${file}.png`);
    const png = readFileSync(path);
    assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [MANNEQUIN_SIZE.width, MANNEQUIN_SIZE.height], `${file}.png is as large as the figure`);
  }
});

test("slotOf and slotLocation turn a location into its figure slot and back", () => {
  assert.strictEqual(slotOf({ type: "arm", side: "left" }), "arm-left");
  assert.strictEqual(slotOf({ type: "skull", side: "" }), "head", "an old key is its current type");
  assert.deepStrictEqual(slotLocation("arm-left"), { type: "arm", side: "left" });
  assert.deepStrictEqual(slotLocation("head"), { type: "head", side: "" });
  for (const slot of MANNEQUIN_SLOTS) assert.strictEqual(slotOf(slotLocation(slot)), slot);
});

test("toggleCoverage: adds a location with no wear, takes a covered one off and keeps the wear of the rest", () => {
  const coverage = [{ type: "head", side: "", wear: 2 }, { type: "arm", side: "left", wear: 1 }];
  assert.deepStrictEqual(toggleCoverage(coverage, "arm", "right"), [...coverage, { type: "arm", side: "right", wear: 0 }]);
  assert.deepStrictEqual(toggleCoverage(coverage, "head", ""), [{ type: "arm", side: "left", wear: 1 }]);
  assert.deepStrictEqual(toggleCoverage([], "neck"), [{ type: "neck", side: "", wear: 0 }]);
  assert.deepStrictEqual(toggleCoverage(undefined, "neck"), [{ type: "neck", side: "", wear: 0 }]);
  assert.deepStrictEqual(coverage, [{ type: "head", side: "", wear: 2 }, { type: "arm", side: "left", wear: 1 }], "the coverage given is not changed");
});

test("toggleCoverage: taking one side off a both-sides entry leaves the other side with its wear", () => {
  assert.deepStrictEqual(toggleCoverage([{ type: "arm", side: "", wear: 3 }], "arm", "left"), [{ type: "arm", side: "right", wear: 3 }]);
  assert.deepStrictEqual(toggleCoverage([{ type: "upperArm", side: "left", wear: 0 }], "arm", "left"), [], "an old key counts as its current type");
});

test("coverageFigure: the covered and the offered slots on the figure; none when nothing is on it", () => {
  const offered = [{ type: "head", side: "" }, { type: "arm", side: "left" }, { type: "tail", side: "" }];
  assert.deepStrictEqual(coverageFigure([{ type: "chest", side: "" }, { type: "tail", side: "" }], offered), { covered: ["chest"], present: ["head", "arm-left", "chest"] }, "a covered part the wearer lacks stays, so it can be taken off");
  assert.deepStrictEqual(coverageFigure([{ type: "hand", side: "" }], []).covered, ["hand-left", "hand-right"], "a both-sides entry covers both parts");
  assert.strictEqual(coverageFigure([{ type: "tail", side: "" }], [{ type: "tail", side: "" }, { type: "creatureHead", side: "" }]), null, "a piece for an animal shows no figure");
});
