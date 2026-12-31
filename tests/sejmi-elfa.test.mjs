import { test } from "node:test";
import assert from "node:assert/strict";
import { successRadius, shotRing, focus, landingPoint, partHit, shotPoints } from "../scripts/games/sejmi-elfa/rules.mjs";
import { SKILL_BY_KEY } from "../module/config/skills.mjs";
import { PARTS, MISS, SCATTER, IMAGE, SKILLS, FUMBLE_TEXTS } from "../scripts/games/sejmi-elfa/config.mjs";

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
const size = { width: IMAGE.width, height: IMAGE.height };

test("the circle of a success shrinks with the skill but is never nothing", () => {
  near(successRadius(0), SCATTER.success);
  near(successRadius(60), SCATTER.success * 0.7);
  assert.equal(successRadius(95) > 0, true);
});

test("the ring of each outcome", () => {
  const s = successRadius(60);
  assert.deepEqual(shotRing("cs", 60), { inner: 0, outer: 0 });
  assert.deepEqual(shotRing("ms", 60), { inner: 0, outer: s });
  assert.deepEqual(shotRing("mf", 60), { inner: s, outer: s * SCATTER.failure });
  assert.deepEqual(shotRing("cf", 60), { inner: SCATTER.fumble.min, outer: SCATTER.fumble.max });
});

test("a failure never lands inside the circle of a success", () => {
  for (const target of [10, 50, 90, 95]) assert.equal(shotRing("mf", target).inner, shotRing("ms", target).outer);
});

test("a master that aims at the middle of the eye cannot leave the face (the nearest hair is 35 px away)", () => {
  for (const target of [90, 95]) for (const level of ["ms", "mf"]) assert.equal(shotRing(level, target).outer < 35, true, `${level} ${target}`);
  assert.equal(shotRing("cf", 95).inner > 35, true);   // a fumble flies off, it scores nothing
});

test("the better the skill, the more the shots crowd round the aim", () => {
  near(focus(0), SCATTER.focus.base);
  assert.equal(focus(30) < focus(50) && focus(50) < focus(70) && focus(70) < focus(95), true);
  assert.equal(focus(95) > 3, true);
});

test("the landing place is in the ring, nearer the inner edge the higher the power, and inside the image", () => {
  const aim = { x: 400, y: 900 };
  assert.deepEqual(landingPoint(aim, { inner: 0, outer: 0 }, 1, 0.3, 0.9, size), aim);
  assert.deepEqual(landingPoint(aim, { inner: 60, outer: 100 }, 1, 0, 0, size), { x: 460, y: 900 });
  assert.deepEqual(landingPoint(aim, { inner: 60, outer: 100 }, 1, 0, 1, size), { x: 500, y: 900 });
  assert.deepEqual(landingPoint(aim, { inner: 60, outer: 100 }, 2, 0, 0.5, size), { x: 470, y: 900 });   // 60 + 40 x 0.25
  assert.deepEqual(landingPoint({ x: 5, y: 5 }, { inner: 0, outer: 100 }, 1, 0.5, 1, size), { x: 0, y: 5 });   // pushed to the left edge
  assert.equal(landingPoint({ x: 800, y: 1930 }, { inner: 0, outer: 100 }, 1, 0.25, 1, size).y, 1937);   // pushed to the bottom edge
});

test("a critical failure scores nothing, any other outcome the part's points", () => {
  const eye = PARTS.find(part => part.key === "eye");
  assert.equal(shotPoints("cf", eye), 0);
  for (const level of ["cs", "ms", "mf"]) assert.equal(shotPoints(level, eye), eye.points);
});

test("the first mask in the list that is opaque enough counts", () => {
  assert.equal(partHit({ eye: 255, face: 99, elf: 255 }).key, "eye");
  assert.equal(partHit({ face: 99, elf: 255 }).key, "face");
  assert.equal(partHit({ elf: 255, board: 0 }).key, "elf");
});

test("a mask barely there does not count, and no mask at all is a miss", () => {
  assert.equal(partHit({ eye: 3, board: 28 }).key, "board");
  assert.equal(partHit({}), MISS);
});

test("the configured parts are unique, the small ones go before the big ones, and the skills are real", () => {
  assert.equal(new Set(PARTS.map(part => part.key)).size, PARTS.length);
  assert.equal(new Set(PARTS.map(part => part.file)).size, PARTS.length);
  assert.equal(PARTS.findIndex(part => part.key === "eye") < PARTS.findIndex(part => part.key === "face"), true);
  assert.equal(PARTS.findIndex(part => part.key === "face") < PARTS.findIndex(part => part.key === "elf"), true);
  assert.equal(SKILLS.every(key => SKILL_BY_KEY.has(key)), true);
  assert.equal(SKILLS.every(key => FUMBLE_TEXTS[key]?.length > 0), true);
});
