/**
 * Route finding (rules/patrol-route.mjs): around a wall through a gap, no way through a full wall, a straight line when it is free, and a straightened result.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { findRoute } from "../module/rules/patrol-route.mjs";

const bounds = { minX: 0, minY: 0, maxX: 3000, maxY: 3000 };

/** A vertical wall at x = 1050 with a gap between y = gapFrom and gapTo (none: a full wall). */
const wallPassable = gap => (a, b) => {
  if ((a.x - 1050) * (b.x - 1050) >= 0) return true;
  const y = a.y + (b.y - a.y) * (1050 - a.x) / (b.x - a.x);
  return gap !== null && y >= gap[0] && y <= gap[1];
};

test("findRoute: a free line is one step", () => {
  const route = findRoute({ from: { x: 100, y: 100 }, to: { x: 700, y: 500 }, cell: 100, bounds, passable: () => true });
  assert.deepEqual(route, [{ x: 700, y: 500 }]);
});

test("findRoute: round a wall through its gap, straightened to a few corners", () => {
  const route = findRoute({ from: { x: 500, y: 500 }, to: { x: 1500, y: 500 }, cell: 100, bounds, passable: wallPassable([1300, 1700]) });
  assert.ok(route, "a way is found");
  assert.deepEqual(route.at(-1), { x: 1500, y: 500 });
  assert.ok(route.length <= 4, `straightened (${route.length} points)`);
  // Every step of the result is a passable line.
  const passable = wallPassable([1300, 1700]);
  let at = { x: 500, y: 500 };
  for (const p of route) {
    assert.ok(passable(at, p));
    at = p;
  }
});

test("findRoute: no way through a full wall", () => {
  assert.equal(findRoute({ from: { x: 500, y: 500 }, to: { x: 1500, y: 500 }, cell: 100, bounds, passable: wallPassable(null) }), null);
});

test("findRoute: gives up when the way is longer than the node limit", () => {
  assert.equal(findRoute({ from: { x: 500, y: 500 }, to: { x: 1500, y: 500 }, cell: 100, bounds, passable: wallPassable([2900, 3000]), maxNodes: 20 }), null);
});
