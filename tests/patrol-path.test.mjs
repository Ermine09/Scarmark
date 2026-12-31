/**
 * Patrol paths: the pure rules (rules/patrol-path.mjs), the view model of the tab, and the runner walking one location, two, and three or more (back and forth, circle).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePath, pathKind, nextWaypoint, nearestWaypoint, waypointLabel, routeColor, pickRouteColor } from "../module/rules/patrol-path.mjs";
import { patrolPathContext } from "../module/view/patrol-path-view.mjs";
import { copyPath, addPathPoint, pathOf } from "../module/helpers/patrol-path.mjs";
import { createPatrolRunner } from "../module/helpers/patrol-runner.mjs";
import { PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS, PATROL_PATH_DEFAULTS } from "../module/config/patrols.mjs";

test("normalizePath: defaults for a missing path, bad points dropped", () => {
  assert.deepEqual(normalizePath(null), { points: [], loop: PATROL_PATH_DEFAULTS.loop, diameter: PATROL_PATH_DEFAULTS.diameter, random: false, color: null });
  const path = normalizePath({ points: [{ x: 1, y: 2 }, { x: "a", y: 3 }, null], loop: "zigzag", diameter: -4 });
  assert.deepEqual(path.points, [{ x: 1, y: 2 }]);
  assert.equal(path.loop, PATROL_PATH_DEFAULTS.loop);
  assert.equal(path.diameter, PATROL_PATH_DEFAULTS.diameter);
});

test("pathKind: none, area (one location), route (two or more)", () => {
  assert.equal(pathKind(null), "none");
  assert.equal(pathKind({ points: [] }), "none");
  assert.equal(pathKind({ points: [{ x: 0, y: 0 }] }), "area");
  assert.equal(pathKind({ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), "route");
});

/** The indices a route visits in order, starting at 0. */
function visit(count, loop, steps) {
  const order = [0];
  let at = { index: 0, step: 1 };
  for (let i = 0; i < steps; i++) {
    at = nextWaypoint(at, count, loop);
    order.push(at.index);
  }
  return order;
}

test("nextWaypoint: back and forth is a-b-c-b-a-b-c, a circle is a-b-c-a-b-c, two locations alternate", () => {
  assert.deepEqual(visit(3, "backForth", 6), [0, 1, 2, 1, 0, 1, 2]);
  assert.deepEqual(visit(3, "circle", 6), [0, 1, 2, 0, 1, 2, 0]);
  assert.deepEqual(visit(2, "backForth", 4), [0, 1, 0, 1, 0]);
  assert.deepEqual(visit(2, "circle", 4), [0, 1, 0, 1, 0]);
  assert.deepEqual(visit(4, "backForth", 7), [0, 1, 2, 3, 2, 1, 0, 1]);
});

test("nearestWaypoint and waypointLabel", () => {
  assert.equal(nearestWaypoint([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 500, y: 0 }], { x: 120, y: 10 }), 1);
  assert.deepEqual([0, 1, 25, 26, 27].map(waypointLabel), ["A", "B", "Z", "A2", "B2"]);
});

test("patrolPathContext: the controls that fit the number of locations", () => {
  const point = { x: 5, y: 6 };
  const ctx = n => patrolPathContext({ name: "Guard" }, normalizePath({ points: Array(n).fill(point) }), "m");
  assert.equal(ctx(0).hint.endsWith("none"), true);
  assert.deepEqual([ctx(1).showDiameter, ctx(1).showLoop], [true, false]);
  assert.deepEqual([ctx(2).showDiameter, ctx(2).showLoop], [false, false]);
  assert.deepEqual([ctx(3).showDiameter, ctx(3).showLoop], [false, true]);
  assert.equal(ctx(3).points[2].label, "C");
  assert.equal(patrolPathContext(null, normalizePath(null), "m").hasToken, false);
});

const SIZE = 100;

/** Where segment a1-a2 crosses segment b1-b2 (t along the first), or null. */
function crossing(a1, a2, b1, b2) {
  const det = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (Math.abs(det) < 1e-10) return null;
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / det;
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y), t } : null;
}

/** A wall across the scene at x = 1050 with a gap between y = 1300 and y = 1700. */
const WALL_WITH_GAP = [{ a: { x: 1050, y: 0 }, b: { x: 1050, y: 1300 } }, { a: { x: 1050, y: 1700 }, b: { x: 1050, y: 3000 } }];

/** A minimal env: an open 3000 x 3000 scene (with `walls`, if given). */
function openEnv(walls = []) {
  let time = 0;
  const env = {
    guardList: [],
    moves: [],
    now: () => time,
    advance: ms => { time += ms; },
    random: () => 0.5,
    pixelsPerUnit: SIZE,
    gridSize: SIZE,
    tokenSpeed: SIZE * 6,
    sceneRect: { x: 0, y: 0, width: 3000, height: 3000 },
    guards: () => env.guardList,
    intruders: () => [],
    moveHit: (from, to) => {
      let best = null;
      for (const wall of walls) {
        const hit = crossing(from, to, wall.a, wall.b);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, door: null };
      }
      return best;
    },
    sightBlocked: () => false,
    trapHit: () => null,
    moveToken: async (id, to) => {
      env.moves.push({ id, ...to });
      Object.assign(env.guardList.find(g => g.id === id), { x: to.x, y: to.y });
    },
    openDoor: async () => {},
    pause: async () => {},
    halt: async () => {}
  };
  return env;
}

function guardOn(path, at) {
  const profiles = structuredClone(PATROL_PROFILES);
  profiles.diligent.stopChance = 0;
  return {
    id: "g", x: at.x - SIZE / 2, y: at.y - SIZE / 2, width: SIZE, height: SIZE, move: 6, active: true, home: { x: 0, y: 0 },
    patrol: { awareness: "diligent", profiles, movement: { ...structuredClone(PATROL_MOVEMENT_DEFAULTS), speedBasis: "foundry", speed: 0.4 }, gaze: { ...PATROL_GAZE_DEFAULTS }, stops: { ...PATROL_STOPS_DEFAULTS } },
    path: { ...normalizePath(path), diameter: (path.diameter ?? PATROL_PATH_DEFAULTS.diameter) * SIZE }
  };
}

const centre = g => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 });

/** Run the guard (the fake env moves a token to a segment end at once) and return the locations it came to, in order (the one it starts on is not counted). */
async function walkRoute(guard, ticks, walls = []) {
  const env = openEnv(walls);
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  const reached = [];
  const points = guard.path.points;
  for (let i = 0; i < ticks; i++) {
    await runner.tick();
    env.advance(250);
    const c = centre(guard);
    const hit = points.findIndex(p => Math.hypot(p.x - c.x, p.y - c.y) <= SIZE / 2);
    if (hit >= 0 && reached.at(-1) !== hit) reached.push(hit);
  }
  return reached;
}

test("runner: two locations - the guard walks a-b-a-b", async () => {
  const guard = guardOn({ points: [{ x: 500, y: 500 }, { x: 1500, y: 500 }] }, { x: 500, y: 500 });
  const reached = await walkRoute(guard, 400);
  assert.deepEqual([0, ...reached].slice(0, 5), [0, 1, 0, 1, 0]);
});

test("runner: three locations back and forth, then in a circle", async () => {
  const points = [{ x: 500, y: 500 }, { x: 1300, y: 500 }, { x: 1300, y: 1300 }];
  const back = await walkRoute(guardOn({ points, loop: "backForth" }, points[0]), 700);
  assert.deepEqual([0, ...back].slice(0, 6), [0, 1, 2, 1, 0, 1]);
  const round = await walkRoute(guardOn({ points, loop: "circle" }, points[0]), 700);
  assert.deepEqual([0, ...round].slice(0, 6), [0, 1, 2, 0, 1, 2]);
});

test("runner: a guard far from its route heads for the nearest location first", async () => {
  const points = [{ x: 500, y: 500 }, { x: 2500, y: 2500 }];
  const reached = await walkRoute(guardOn({ points }, { x: 2300, y: 2300 }), 300);
  assert.equal(reached[0], 1);
});

test("runner: one location - the guard stays inside the circle (it first walks into it)", async () => {
  const point = { x: 1500, y: 1500 };
  const guard = guardOn({ points: [point], diameter: 6 }, { x: 800, y: 1500 });
  const env = openEnv();
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  let inside = 0;
  for (let i = 0; i < 600; i++) {
    await runner.tick();
    env.advance(250);
    if (i < 100) continue;
    const c = centre(guard);
    assert.ok(Math.hypot(c.x - point.x, c.y - point.y) <= 3 * SIZE + SIZE, `left the circle at tick ${i}`);
    inside++;
  }
  assert.ok(inside > 0 && env.moves.length > 20, "it keeps moving");
});

test("runner: a guard without locations wanders as before", async () => {
  const guard = guardOn({ points: [] }, { x: 1500, y: 1500 });
  const env = openEnv();
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  for (let i = 0; i < 40; i++) { await runner.tick(); env.advance(250); }
  assert.ok(env.moves.length > 0);
});

/** A token with a flag store, as far as the path helpers use one. */
function fakeToken() {
  const flags = {};
  return {
    getFlag: (scope, key) => flags[`${scope}.${key}`],
    setFlag: async (scope, key, value) => { flags[`${scope}.${key}`] = structuredClone(value); }
  };
}

test("copyPath gives a token a full copy of the path and replaces its own, keeping the rest of its flag", async () => {
  const a = fakeToken();
  const b = fakeToken();
  await addPathPoint(a, { x: 10.4, y: 20 });
  await addPathPoint(a, { x: 30, y: 40 });
  await addPathPoint(b, { x: 999, y: 999 });
  await b.setFlag("scarmark", "patrol", { ...b.getFlag("scarmark", "patrol"), active: true });
  await copyPath(a, b);
  assert.deepEqual(pathOf(b), pathOf(a));
  assert.deepEqual(pathOf(b).points, [{ x: 10, y: 20 }, { x: 30, y: 40 }]);
  assert.equal(b.getFlag("scarmark", "patrol").active, true);
  b.getFlag("scarmark", "patrol").path.points.push({ x: 1, y: 1 });
  assert.equal(pathOf(a).points.length, 2, "a copy, not the same list");
});

test("runner: a wall with a gap between two locations - the guard finds the gap and keeps crossing", async () => {
  const points = [{ x: 500, y: 500 }, { x: 1500, y: 500 }];
  const reached = await walkRoute(guardOn({ points }, points[0]), 1500, WALL_WITH_GAP);
  assert.ok(reached.length >= 20, `crossed ${reached.length} times`);
  assert.deepEqual(reached.slice(0, 4), [1, 0, 1, 0]);
});

test("runner: one location on the other side of a wall - the guard goes round and wanders in the circle", async () => {
  const point = { x: 1700, y: 500 };
  const guard = guardOn({ points: [point], diameter: 6 }, { x: 300, y: 300 });
  const env = openEnv(WALL_WITH_GAP);
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  for (let i = 0; i < 1500; i++) {
    await runner.tick();
    env.advance(250);
  }
  const c = centre(guard);
  assert.ok(Math.hypot(c.x - point.x, c.y - point.y) <= 3 * SIZE + SIZE, `ended at ${Math.round(c.x)}, ${Math.round(c.y)}`);
  assert.ok(env.moves.length > 40, "it keeps moving");
});

test("nextWaypoint: random loop picks any other location, never the same one", () => {
  for (let i = 0; i < 4; i++) {
    const draws = [0, 0.34, 0.67, 0.999];
    const next = nextWaypoint({ index: 2, step: 1 }, 4, "random", () => draws[i]);
    assert.notEqual(next.index, 2);
    assert.ok(next.index >= 0 && next.index < 4);
  }
  assert.deepEqual([0, 0.5, 0.999].map(r => nextWaypoint({ index: 0, step: 1 }, 3, "random", () => r).index), [1, 2, 2]);
  assert.equal(normalizePath({ points: [], loop: "random" }).loop, "random");
});

test("a token has one route colour, always the same, from the palette, as a hex number and a css colour", () => {
  assert.deepEqual(routeColor("abc"), routeColor("abc"));
  const { hex, css } = routeColor("abc");
  assert.equal(css, `#${hex.toString(16).padStart(6, "0")}`);
  const colours = new Set(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"].map(id => routeColor(id).hex));
  assert.ok(colours.size >= 4, "different tokens get different colours");
  assert.equal(routeColor(undefined).css, routeColor("").css, "a missing id does not throw");
});

test("routeColor: every token that has a route gets a colour of its own, however many there are, and never red; the same ids give the same colours in any order", () => {
  const ids = Array.from({ length: 40 }, (_, index) => `tok${index}`);
  const colours = ids.map(id => routeColor(id, ids).hex);
  assert.equal(new Set(colours).size, ids.length, "forty routes, forty colours");
  assert.deepEqual([...ids].reverse().map(id => routeColor(id, [...ids].reverse()).hex).reverse(), colours, "the order of the list does not matter");
  for (const hex of colours) {
    const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
    assert.ok(!(r > 200 && g < 90 && b < 90), `#${hex.toString(16)} is not the red of the alert`);
  }
  assert.deepEqual(routeColor("tok3", ids), routeColor("tok3", ["tok3", "tok3", ...ids]), "a repeated id counts once");
  assert.deepEqual(routeColor("lone"), routeColor("lone", ["other"]), "a token with no route of its own keeps the colour of its id");
});

test("a route keeps the colour it was given: normalizePath keeps a valid one, and routeColor shows it whatever the other routes are", () => {
  assert.equal(normalizePath({ points: [], color: 0xffb000 }).color, 0xffb000);
  for (const bad of [-1, 0x1000000, 1.5, "red", NaN, undefined]) assert.equal(normalizePath({ color: bad }).color, null, String(bad));
  const ids = ["a", "b", "c"];
  const kept = routeColor("b", ids, 0x123456);
  assert.equal(kept.hex, 0x123456);
  assert.equal(kept.css, "#123456");
  assert.deepEqual(routeColor("b", [...ids, "z", "aa"], 0x123456), kept, "routes coming and going do not change it");
});

test("pickRouteColor: the first colour of the palette nobody uses, never one in use, however many routes there are", () => {
  const first = pickRouteColor([]);
  assert.notEqual(pickRouteColor([first]), first);
  const used = [];
  for (let i = 0; i < 40; i++) used.push(pickRouteColor(used));
  assert.equal(new Set(used).size, 40, "40 routes, 40 colours");
  assert.equal(pickRouteColor(used.slice(0, 3)), used[3], "the next one in the order of the palette");
});
