import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAngle, angleDifference, pointInSector, tokenSamplePoints, testCones } from "../module/rules/patrol-geometry.mjs";

test("normalize angle: wraps to [0, 360)", () => {
  assert.equal(normalizeAngle(0), 0);
  assert.equal(normalizeAngle(90), 90);
  assert.equal(normalizeAngle(360), 0);
  assert.equal(normalizeAngle(450), 90);
  assert.equal(normalizeAngle(-90), 270);
  assert.equal(normalizeAngle(-360), 0);
  assert.equal(normalizeAngle(-450), 270);
});

test("angle difference: shortest signed difference", () => {
  assert.equal(angleDifference(0, 90), 90);
  assert.equal(angleDifference(90, 0), -90);
  assert.equal(angleDifference(0, 270), -90);
  assert.equal(angleDifference(270, 0), 90);
  assert.equal(angleDifference(350, 10), 20);
  assert.equal(angleDifference(10, 350), -20);
  assert.equal(Math.abs(angleDifference(0, 180)), 180);
  assert.equal(Math.abs(angleDifference(180, 0)), 180);
});

test("point in sector: inside the cone", () => {
  const center = { x: 0, y: 0 };
  assert.ok(pointInSector({ x: 10, y: 0 }, center, 0, 60, 15));
  assert.ok(pointInSector({ x: 10, y: 2 }, center, 0, 60, 15));
  assert.ok(!pointInSector({ x: 10, y: 10 }, center, 0, 60, 15));
  assert.ok(!pointInSector({ x: 20, y: 0 }, center, 0, 60, 15));
});

test("point in sector: 360 degree cone sees everything in range", () => {
  const center = { x: 0, y: 0 };
  assert.ok(pointInSector({ x: 10, y: 0 }, center, 0, 360, 15));
  assert.ok(pointInSector({ x: 0, y: 10 }, center, 0, 360, 15));
  assert.ok(pointInSector({ x: -10, y: 0 }, center, 0, 360, 15));
  assert.ok(pointInSector({ x: 0, y: -10 }, center, 0, 360, 15));
  assert.ok(!pointInSector({ x: 20, y: 0 }, center, 0, 360, 15));
});

test("point in sector: zero angle or range sees nothing", () => {
  const center = { x: 0, y: 0 };
  assert.ok(!pointInSector({ x: 10, y: 0 }, center, 0, 0, 15));
  assert.ok(!pointInSector({ x: 10, y: 0 }, center, 0, 60, 0));
});

test("token sample points: center and four corners", () => {
  const token = { x: 10, y: 20, width: 4, height: 6 };
  const points = tokenSamplePoints(token);
  assert.equal(points.length, 5);
  assert.deepEqual(points[0], { x: 12, y: 23 });
  assert.deepEqual(points[1], { x: 10, y: 20 });
  assert.deepEqual(points[2], { x: 14, y: 20 });
  assert.deepEqual(points[3], { x: 10, y: 26 });
  assert.deepEqual(points[4], { x: 14, y: 26 });
});

test("test cones: active before passive", () => {
  const guardCenter = { x: 0, y: 0 };
  const activeCone = { angle: 60, range: 10 };
  const passiveCone = { angle: 120, range: 20 };
  const pointsActive = [{ x: 8, y: 0 }, { x: 7, y: 1 }, { x: 7, y: -1 }, { x: 6, y: 2 }, { x: 6, y: -2 }];
  const pointsPassive = [{ x: 15, y: 8 }, { x: 14, y: 7 }, { x: 14, y: 9 }, { x: 13, y: 6 }, { x: 13, y: 10 }];
  const pointsNone = [{ x: -10, y: 0 }, { x: -9, y: 1 }, { x: -9, y: -1 }, { x: -8, y: 2 }, { x: -8, y: -2 }];
  assert.equal(testCones(pointsActive, guardCenter, 0, activeCone, passiveCone), "active");
  assert.equal(testCones(pointsPassive, guardCenter, 0, activeCone, passiveCone), "passive");
  assert.equal(testCones(pointsNone, guardCenter, 0, activeCone, passiveCone), null);
});

test("test cones: any point in active cone wins", () => {
  const guardCenter = { x: 0, y: 0 };
  const activeCone = { angle: 60, range: 10 };
  const passiveCone = { angle: 120, range: 20 };
  const mixedPoints = [{ x: -10, y: 0 }, { x: 8, y: 0 }, { x: 15, y: 8 }, { x: 20, y: 20 }, { x: -20, y: -20 }];
  assert.equal(testCones(mixedPoints, guardCenter, 0, activeCone, passiveCone), "active");
});
