/**
 * A guard closes behind itself the doors it opened (helpers/patrol-runner.mjs closeDoorsBehind).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPatrolRunner } from "../module/helpers/patrol-runner.mjs";
import { PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS } from "../module/config/patrols.mjs";

const SIZE = 100;
const DOOR = { x: 1050, y: 500 };

/** Where segment a1-a2 crosses segment b1-b2 (t along the first), or null. */
function crossing(a1, a2, b1, b2) {
  const det = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (Math.abs(det) < 1e-10) return null;
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / det;
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y), t } : null;
}

/** A wall across the scene at x = 1050 whose middle (y 450 to 550) is a door in the given state; a guard walks between two locations either side of it. */
function setup({ doorState = "closed", intruders = [] } = {}) {
  let time = 0;
  const walls = [
    { a: { x: 1050, y: 0 }, b: { x: 1050, y: 450 } },
    { a: { x: 1050, y: 450 }, b: { x: 1050, y: 550 }, door: { id: "d", state: doorState } },
    { a: { x: 1050, y: 550 }, b: { x: 1050, y: 3000 } }
  ];
  const profiles = structuredClone(PATROL_PROFILES);
  profiles.diligent.stopChance = 0;
  const points = [{ x: 500, y: 500 }, { x: 1600, y: 500 }];
  const guard = {
    id: "g", x: 450, y: 450, width: SIZE, height: SIZE, move: 6, active: true, home: { x: 0, y: 0 },
    patrol: { awareness: "diligent", profiles, movement: { ...structuredClone(PATROL_MOVEMENT_DEFAULTS), speedBasis: "foundry", speed: 0.4, opensDoors: true }, gaze: { ...PATROL_GAZE_DEFAULTS }, stops: { ...PATROL_STOPS_DEFAULTS } },
    path: { points, loop: "backForth", diameter: 600 }
  };
  const log = [];
  const env = {
    log,
    now: () => time,
    advance: ms => { time += ms; },
    random: () => 0.5,
    pixelsPerUnit: SIZE,
    gridSize: SIZE,
    tokenSpeed: SIZE * 6,
    sceneRect: { x: 0, y: 0, width: 3000, height: 3000 },
    guards: () => [guard],
    intruders: () => intruders,
    moveHit: (from, to) => {
      let best = null;
      for (const wall of walls) {
        if (wall.door?.state === "open") continue;
        const hit = crossing(from, to, wall.a, wall.b);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, door: wall.door ? { ...wall.door } : null };
      }
      return best;
    },
    sightBlocked: () => false,
    trapHit: () => null,
    moveToken: async (id, to) => { Object.assign(guard, { x: to.x, y: to.y }); },
    openDoor: async id => { walls[1].door.state = "open"; log.push({ what: "open", id, guard: { x: guard.x + 50, y: guard.y + 50 } }); },
    closeDoor: async id => { walls[1].door.state = "closed"; log.push({ what: "close", id, guard: { x: guard.x + 50, y: guard.y + 50 } }); },
    pause: async () => {},
    halt: async () => {}
  };
  return { env, guard, walls };
}

async function run(env, ticks) {
  const runner = createPatrolRunner(env);
  for (let i = 0; i < ticks; i++) {
    await runner.tick();
    env.advance(250);
  }
}

test("a guard opens a closed door, walks through and closes it behind itself, each time", async () => {
  const { env } = setup();
  await run(env, 600);
  const opens = env.log.filter(e => e.what === "open");
  const closes = env.log.filter(e => e.what === "close");
  assert.ok(opens.length >= 2, `opened ${opens.length} times`);
  assert.ok(closes.length >= opens.length - 1, `closed ${closes.length} of ${opens.length}`);
  for (const close of closes) assert.ok(Math.hypot(close.guard.x - DOOR.x, close.guard.y - DOOR.y) > 1.5 * SIZE, "closed only once it was more than 1.5 squares away");
});

test("a door that was open to begin with is never closed", async () => {
  const { env } = setup({ doorState: "open" });
  await run(env, 300);
  assert.equal(env.log.length, 0);
});

test("a player's token in the doorway keeps the door open", async () => {
  const { env } = setup({ intruders: [{ id: "pc", x: DOOR.x - 50, y: DOOR.y - 50, width: SIZE, height: SIZE }] });
  // The guard does not see the token (else it would react to it); the token only stands in the doorway.
  env.sightBlocked = () => true;
  await run(env, 300);
  assert.ok(env.log.some(e => e.what === "open"));
  assert.equal(env.log.filter(e => e.what === "close").length, 0);
});

test("without closeDoor in the env the doors just stay open (no error)", async () => {
  const { env } = setup();
  delete env.closeDoor;
  await run(env, 300);
  assert.ok(env.log.some(e => e.what === "open"));
});
