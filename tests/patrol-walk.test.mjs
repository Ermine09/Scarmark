import { test } from "node:test";
import assert from "node:assert/strict";
import { directionCandidates, directionWeight, chooseDirection, cellKey, computeSpeed, shouldStop, stopDuration, walkDistance, walksThroughTraps } from "../module/rules/patrol-walk.mjs";
import { PATROL_DIRECTIONS } from "../module/config/index.mjs";

test("direction candidates: evenly spaced angles", () => {
  const dirs = directionCandidates();
  assert.equal(dirs.length, PATROL_DIRECTIONS);
  assert.equal(dirs[0], 0);
  assert.equal(dirs[1], 360 / PATROL_DIRECTIONS);
  assert.equal(dirs[PATROL_DIRECTIONS - 1], 360 - 360 / PATROL_DIRECTIONS);
});

test("direction weight: blocked by zero distance or reservation", () => {
  assert.equal(directionWeight(0, 0, 0, 0, false), 0);
  assert.equal(directionWeight(0, 0, 10, 0, true), 0);
  assert.ok(directionWeight(0, 0, 10, 0, false) > 0);
});

test("direction weight: favors heading and free distance", () => {
  const heading = 90;
  const w0 = directionWeight(90, heading, 10, 0, false);
  const w45 = directionWeight(135, heading, 10, 0, false);
  const w180 = directionWeight(270, heading, 10, 0, false);
  assert.ok(w0 > w45);
  assert.ok(w45 > w180);
});

test("direction weight: penalizes visited cells", () => {
  const w0 = directionWeight(0, 0, 10, 0, false);
  const w5 = directionWeight(0, 0, 10, 5, false);
  assert.ok(w0 > w5);
});

test("choose direction: returns null when all blocked", () => {
  const dirs = [0, 90, 180, 270];
  const weights = [0, 0, 0, 0];
  assert.equal(chooseDirection(dirs, weights, 0.5), null);
});

test("choose direction: picks by weight", () => {
  const dirs = [0, 90];
  const weights = [1, 0];
  assert.equal(chooseDirection(dirs, weights, 0), 0);
  assert.equal(chooseDirection(dirs, weights, 0.5), 0);
  assert.equal(chooseDirection(dirs, weights, 0.99), 0);
});

test("cell key: same for positions in same cell", () => {
  assert.equal(cellKey({ x: 5, y: 5 }, 10), "0,0");
  assert.equal(cellKey({ x: 9, y: 9 }, 10), "0,0");
  assert.equal(cellKey({ x: 10, y: 10 }, 10), "1,1");
  assert.equal(cellKey({ x: 15, y: 5 }, 10), "1,0");
});

test("compute speed: scales with Move and multiplier", () => {
  assert.equal(computeSpeed(0, 1, 50, 60, 1), 0);
  assert.equal(computeSpeed(10, 1, 50, 60, 1), 10 * 50 / 60);
  assert.equal(computeSpeed(10, 2, 50, 60, 1), 10 * 2 * 50 / 60);
  assert.equal(computeSpeed(10, 1, 100, 60, 1), 10 * 100 / 60);
});

test("should stop: chance in percentage", () => {
  assert.ok(shouldStop(100, 0));
  assert.ok(shouldStop(100, 0.99));
  assert.ok(!shouldStop(0, 0));
  assert.ok(!shouldStop(0, 0.99));
  assert.ok(shouldStop(50, 0.49));
  assert.ok(!shouldStop(50, 0.51));
});

test("stop duration: between min and max", () => {
  assert.equal(stopDuration(2, 5, 0), 2);
  assert.equal(stopDuration(2, 5, 1), 5);
  assert.ok(stopDuration(2, 5, 0.5) >= 2);
  assert.ok(stopDuration(2, 5, 0.5) <= 5);
});

test("walk distance: at least one segment", () => {
  assert.equal(walkDistance(10, 1.5, 0), 1.5);
  assert.equal(walkDistance(10, 1.5, 1), 10);
  const dist = walkDistance(10, 1.5, 0.5);
  assert.ok(dist >= 1.5);
  assert.ok(dist <= 10);
});

test("walk distance: capped by free distance", () => {
  assert.equal(walkDistance(0.5, 1.5, 0), 0.5);
  assert.equal(walkDistance(0.5, 1.5, 1), 0.5);
});

test("directionWeight: wraps round 0/360 and never goes negative", () => {
  assert.ok(Math.abs(directionWeight(0, 270, 10, 0, false) - directionWeight(90, 0, 10, 0, false)) < 1e-9);
  assert.ok(directionWeight(180, 0, 10, 0, false) > 0);
});

test("dead end: only the way back is free, so it is chosen", () => {
  const dirs = directionCandidates();
  const weights = dirs.map(d => directionWeight(d, 0, d === 180 ? 10 : 0, 0, false));
  assert.equal(chooseDirection(dirs, weights, 0.5), 180);
});

test("walksThroughTraps: only an active patrol of an intangible actor; missing data never", () => {
  assert.equal(walksThroughTraps({ active: true }, { movement: { intangible: true } }), true);
  assert.equal(walksThroughTraps({ active: false }, { movement: { intangible: true } }), false);
  assert.equal(walksThroughTraps({ active: true }, { movement: { intangible: false } }), false);
  assert.equal(walksThroughTraps(undefined, { movement: { intangible: true } }), false);
  assert.equal(walksThroughTraps({ active: true }, undefined), false);
});

test("trapBlocksGuard: only a trap the guard knows that cannot be passed", async () => {
  const { trapBlocksGuard } = await import("../module/rules/patrol-walk.mjs");
  assert.equal(trapBlocksGuard({ passable: false }, true), true, "a pit with spikes it knows");
  assert.equal(trapBlocksGuard({ passable: true }, true), false);
  assert.equal(trapBlocksGuard({}, true), false, "old data without the field is passable");
  assert.equal(trapBlocksGuard({ passable: false }, false), false, "an unknown trap is walked into");
  assert.equal(trapBlocksGuard(undefined, true), false);
});
