import test from "node:test";
import assert from "node:assert/strict";
import { tipPosition } from "../module/helpers/tooltip-position.mjs";

const screen = { width: 1000, height: 800 };
const box = { width: 200, height: 100 };

test("tipPosition: next to the pointer when there is room", () => {
  assert.deepEqual(tipPosition({ x: 100, y: 100 }, box, null, screen), { left: 115, top: 115 });
});

test("tipPosition: kept inside the screen at the right and bottom edge, never closer than 8 pixels to the left or top", () => {
  assert.deepEqual(tipPosition({ x: 990, y: 790 }, box, null, screen), { left: 792, top: 692 });
  assert.deepEqual(tipPosition({ x: -50, y: -50 }, box, null, screen), { left: 8, top: 8 });
});

test("tipPosition: inside the window of the hovered element on each axis where the box fits in it", () => {
  const frame = { left: 300, right: 600, top: 100, bottom: 150, width: 300, height: 50 };
  const placed = tipPosition({ x: 590, y: 120 }, box, frame, screen);
  assert.equal(placed.left, 392, "the box fits the window across: it is kept inside it");
  assert.equal(placed.top, 135, "the window is too low for the box: the screen limits it");
});
