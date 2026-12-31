// Arrow keys in dialogs (helpers/dialog-keyboard.mjs): which control is nearest in a direction, and which end of which column the grid of the combat helper is entered at. Fake elements with a box only.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { nearest, enterGrid } from "../module/helpers/dialog-keyboard.mjs";

/** An element 10 wide and 10 high with its top left corner at (x, y). */
const box = (name, x, y) => ({ name, getBoundingClientRect: () => ({ left: x, top: y, width: 10, height: 10, right: x + 10, bottom: y + 10 }) });

test("nearest: the control in the direction of the key, the cross-axis distance counting triple; none behind or level", () => {
  const active = box("active", 100, 100);
  const right = box("right", 150, 100);
  const rightFar = box("rightFar", 150, 130);
  const left = box("left", 50, 100);
  const below = box("below", 100, 150);
  const list = [active, right, rightFar, left, below];
  assert.strictEqual(nearest(list, active, "ArrowRight"), right, "level beats the one 30 px off");
  assert.strictEqual(nearest(list, active, "ArrowLeft"), left);
  assert.strictEqual(nearest(list, active, "ArrowDown"), below);
  assert.strictEqual(nearest(list, active, "ArrowUp"), null, "nothing above");
  assert.strictEqual(nearest([active, box("same row", 102, 100)], active, "ArrowRight"), null, "a few pixels is not a direction");
});

test("enterGrid: from above the first button of the column nearest to the active control, from below its last", () => {
  const a1 = box("a1", 0, 200);
  const a2 = box("a2", 0, 220);
  const b1 = box("b1", 200, 200);
  const b2 = box("b2", 200, 220);
  const columns = [[a1, a2], [b1, b2]].map(buttons => ({ contains: element => buttons.includes(element) }));
  const grid = { querySelectorAll: () => columns };
  const items = [a1, a2, b1, b2];
  const near = box("active", 190, 0);
  assert.strictEqual(enterGrid(grid, items, near, "ArrowDown"), b1);
  assert.strictEqual(enterGrid(grid, items, near, "ArrowUp"), b2);
  assert.strictEqual(enterGrid(grid, items, box("far left", 0, 0), "ArrowDown"), a1);
  assert.strictEqual(enterGrid({ querySelectorAll: () => [] }, [], near, "ArrowDown"), null);
});
