/**
 * The patrol runner (helpers/patrol-runner.mjs) with a fake env and a fake clock: movement, walls, doors, traps, scene edge, leash, other guards, vision, latches, the investigation path and errors.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPatrolRunner, createPatrolClock } from "../module/helpers/patrol-runner.mjs";
import { PATROL_MOVE_GRACE_MS, PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS } from "../module/config/patrols.mjs";

const SIZE = 100;

/** Where segment a1-a2 crosses segment b1-b2, or null. */
function crossing(a1, a2, b1, b2) {
  const det = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (Math.abs(det) < 1e-10) return null;
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / det;
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y), t } : null;
}

/** A fake env: a 2000 x 2000 scene at (0, 0) with 100 px squares; `random` repeats `randoms` (default 0.5). */
function fakeEnv({ pixelsPerUnit = SIZE, randoms = [0.5], sceneRect = { x: 0, y: 0, width: 2000, height: 2000 } } = {}) {
  let time = 0;
  let r = 0;
  const env = {
    walls: [],
    traps: [],
    guardList: [],
    intruderList: [],
    moves: [],
    opened: [],
    pauses: 0,
    halted: [],
    now: () => time,
    advance: ms => { time += ms; },
    random: () => randoms[r++ % randoms.length],
    pixelsPerUnit,
    gridSize: SIZE,
    tokenSpeed: SIZE * 6,
    sceneRect,
    guards: () => env.guardList,
    intruders: () => env.intruderList,
    moveHit: (from, to) => {
      let best = null;
      for (const wall of env.walls) {
        if (wall.door?.state === "open") continue;
        const hit = crossing(from, to, wall.a, wall.b);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, door: wall.door ? { ...wall.door } : null };
      }
      return best;
    },
    sightBlocked: (from, to) => env.walls.some(wall => wall.door?.state !== "open" && crossing(from, to, wall.a, wall.b)),
    trapHit: (from, to) => {
      for (const trap of env.traps) {
        for (let i = 1; i <= 50; i++) {
          const p = { x: from.x + (to.x - from.x) * i / 50, y: from.y + (to.y - from.y) * i / 50 };
          if (Math.hypot(p.x - trap.x, p.y - trap.y) <= trap.radius) return p;
        }
      }
      return null;
    },
    moveToken: async (id, to, durationMs) => {
      env.moves.push({ id, ...to, durationMs, time });
      const guard = env.guardList.find(g => g.id === id);
      Object.assign(guard, { x: to.x, y: to.y });
    },
    openDoor: async id => {
      env.opened.push(id);
      env.walls.find(w => w.door?.id === id).door.state = "open";
    },
    pause: async () => { env.pauses++; },
    halt: async id => {
      env.halted.push(id);
      env.guardList.find(g => g.id === id).active = false;
    }
  };
  return env;
}

/** A guard (fresh copies of the defaults) whose centre is at (cx, cy). */
function guardAt(cx, cy, { id = "g1", move = 6, movement = {}, gaze = {}, stops = {}, profile = {} } = {}) {
  const profiles = structuredClone(PATROL_PROFILES);
  Object.assign(profiles.diligent, profile);
  return {
    id, x: cx - SIZE / 2, y: cy - SIZE / 2, width: SIZE, height: SIZE, move, active: true, home: { x: cx - SIZE / 2, y: cy - SIZE / 2 },
    patrol: { awareness: "diligent", profiles, movement: { ...structuredClone(PATROL_MOVEMENT_DEFAULTS), speedBasis: "move", ...movement }, gaze: { ...PATROL_GAZE_DEFAULTS, ...gaze }, stops: { ...PATROL_STOPS_DEFAULTS, ...stops } }
  };
}

const intruderAt = (cx, cy, id = "pc") => ({ id, x: cx - SIZE / 2, y: cy - SIZE / 2, width: SIZE, height: SIZE });
const centre = g => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 });

/** Run ticks of 250 ms. */
async function run(env, runner, ticks) {
  for (let i = 0; i < ticks; i++) {
    await runner.tick();
    env.advance(250);
  }
}

/** A guard that sees nothing (no intruders) and never stops. */
const walker = (cx, cy, opts = {}) => guardAt(cx, cy, { ...opts, profile: { stopChance: 0, ...(opts.profile ?? {}) } });

test("patrol runner: a guard with Move 0 stays still", async () => {
  const env = fakeEnv();
  env.guardList.push(walker(1000, 1000, { move: 0 }));
  await run(env, createPatrolRunner(env), 10);
  assert.equal(env.moves.length, 0);
});

test("patrol runner: no Move means no walking on the default basis too, and a multiplier of 0 is standing still", async () => {
  for (const movement of [{ speedBasis: "foundry" }, { speedBasis: "foundry", speed: 0 }]) {
    const env = fakeEnv();
    env.guardList.push(walker(1000, 1000, { move: movement.speed === 0 ? 6 : 0, movement }));
    await run(env, createPatrolRunner(env), 10);
    assert.equal(env.moves.length, 0, JSON.stringify(movement));
  }
});

test("patrol runner: a guard that loses its Move while it walks is cut where it stands and stays", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000, { move: 6, movement: { speedBasis: "foundry" } });
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await run(env, runner, 4);
  assert.ok(env.moves.length > 0, "it walked");
  g.move = 0;
  await run(env, runner, 2);
  const after = env.moves.length;
  const spot = centre(g);
  await run(env, runner, 20);
  assert.equal(env.moves.length, after, "no new walk");
  assert.deepEqual(centre(g), spot);
});

test("patrol runner: freeze stops a walking guard where it is, and it walks on from there, not from the old segment end", async () => {
  const env = fakeEnv();
  const guard = walker(1000, 1000, { move: 6 });
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  await run(env, runner, 1);
  const first = env.moves[0];
  assert.ok(first && first.durationMs > 0, "a segment started");
  env.advance(first.durationMs / 2 - 250);
  await runner.freeze();
  const cut = env.moves[1];
  assert.equal(cut.durationMs, 0, "a move of no length");
  const half = { x: 1000 - SIZE / 2 + (first.x - (1000 - SIZE / 2)) / 2, y: 1000 - SIZE / 2 + (first.y - (1000 - SIZE / 2)) / 2 };
  assert.ok(Math.hypot(cut.x - half.x, cut.y - half.y) < 2, "half way along the segment");
  const count = env.moves.length;
  await runner.freeze();
  assert.equal(env.moves.length, count, "nothing more to stop");
  await run(env, runner, 8);
  const next = env.moves.find((m, i) => i > 1 && m.durationMs > 0);
  assert.ok(next, "it walks on");
  assert.ok(Math.hypot(next.x - cut.x, next.y - cut.y) <= 2.5 * SIZE, "from where it was stopped, not from the old segment end");
});

test("patrol runner: stop cuts the running move at once and forgets the guard; stopAll does it for every guard", async () => {
  const env = fakeEnv();
  env.guardList.push(walker(1000, 1000, { move: 6 }), { ...walker(500, 500, { move: 6 }), id: "g2" });
  const runner = createPatrolRunner(env);
  await run(env, runner, 1);
  const walking = env.moves.filter(m => m.durationMs > 0);
  assert.ok(walking.length >= 2, "both guards started a segment");
  env.advance(500);
  runner.stop(walking[0].id);
  await Promise.resolve();
  await Promise.resolve();
  const cut = env.moves.at(-1);
  assert.deepEqual([cut.id, cut.durationMs], [walking[0].id, 0], "a move of no length, sent at once");
  runner.stop(walking[0].id);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(env.moves.at(-1), cut, "a guard that is forgotten has nothing more to stop");
  runner.stopAll();
  await Promise.resolve();
  await Promise.resolve();
  const stopped = env.moves.slice(-1)[0];
  assert.deepEqual([stopped.id, stopped.durationMs], [walking[1].id, 0], "the other guard stands too");
  assert.equal(runner.status().length, 0, "no guard is left");
});

test("patrol runner: a guard switched off elsewhere (its flag cleared) is stopped by the next tick, not left to finish its segment", async () => {
  const env = fakeEnv();
  const guard = walker(1000, 1000, { move: 6 });
  env.guardList.push(guard);
  const runner = createPatrolRunner(env);
  await run(env, runner, 1);
  const before = env.moves.length;
  env.advance(500);
  env.guardList.length = 0;
  await runner.tick();
  assert.equal(env.moves.length, before + 1, "one move more: the cut");
  assert.equal(env.moves.at(-1).durationMs, 0);
});

test("patrol runner: no walk starts while the game is paused", async () => {
  const env = fakeEnv();
  env.paused = () => true;
  env.guardList.push(walker(1000, 1000, { move: 6 }));
  await run(env, createPatrolRunner(env), 10);
  assert.equal(env.moves.length, 0);
});

test("patrol runner: one move per segment, to its end, lasting the whole segment at Move x multiplier x time scale", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000, { movement: { speed: 0.4 } });
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await runner.tick();
  assert.equal(env.moves.length, 1);
  const move = env.moves[0];
  const length = Math.hypot(move.x - 950, move.y - 950);
  // Move 6 units per round, x0.4 x30 rounds per 60 s = 1.2 units/s = 120 px/s.
  assert.ok(Math.abs(move.durationMs - length / 120 * 1000) < 1e-6);
  await runner.tick();
  assert.equal(env.moves.length, 1, "no second update while the segment runs");
});

test("patrol runner: cone range is in scene units at any pixels per unit", async () => {
  for (const ppu of [20, 100]) {
    for (const [range, seen] of [[6, true], [4, false]]) {
      const env = fakeEnv({ pixelsPerUnit: ppu });
      const g = guardAt(1000, 1000, { move: 0, profile: { active: { angle: 360, range }, passive: { angle: 0, range: 0 } } });
      env.guardList.push(g);
      // The nearest sample point (a corner) of the intruder is 5 units away.
      env.intruderList.push({ id: "pc", x: 1000 + 5 * ppu, y: 1000, width: 2, height: 2 });
      await createPatrolRunner(env).tick();
      assert.equal(env.pauses, seen ? 1 : 0, `ppu ${ppu}, range ${range}`);
    }
  }
});

test("patrol runner: an active spot pauses once and halts the guard; switched on again it reacts again", async () => {
  const env = fakeEnv();
  const g = guardAt(1000, 1000, { profile: { active: { angle: 360, range: 5 } } });
  env.guardList.push(g);
  env.intruderList.push(intruderAt(1200, 1000));
  const runner = createPatrolRunner(env);
  await run(env, runner, 4);
  assert.equal(env.pauses, 1);
  assert.deepEqual(env.halted, ["g1"]);
  assert.equal(runner.cones("g1"), null, "a halted guard is forgotten");
  g.active = true;
  await run(env, runner, 1);
  assert.equal(env.pauses, 2);
});

test("patrol runner: a guard that cannot walk turns its gaze to what it saw, then looks around", async () => {
  const env = fakeEnv();
  const g = guardAt(1000, 1000, { move: 0, gaze: { turnSpeed: 360 }, stops: { lookAround: false }, profile: { active: { angle: 0, range: 0 }, passive: { angle: 360, range: 5 }, reactions: { active: [], passive: [{ id: "investigate", params: { delaySec: 1 } }] } } });
  env.guardList.push(g);
  env.intruderList.push(intruderAt(1000, 1300));
  const runner = createPatrolRunner(env);
  await run(env, runner, 1);
  env.intruderList.length = 0;
  await run(env, runner, 8);
  assert.ok(Math.abs(runner.cones("g1").gazeAngle - 90) < 1e-6, "looks at the point (90 degrees = down)");
  assert.equal(env.moves.length, 0);
});

test("patrol runner: passive spot -> suspicious (stands) -> looking (turns) -> investigating (walks there) -> looks around -> walking", async () => {
  const env = fakeEnv();
  const g = guardAt(1000, 1000, { movement: { speed: 0.4 }, gaze: { turnSpeed: 90 }, stops: { minSec: 1, maxSec: 1 }, profile: { stopChance: 0, active: { angle: 0, range: 0 }, passive: { angle: 360, range: 6 } } });
  env.guardList.push(g);
  env.intruderList.push(intruderAt(1000, 1500));
  const runner = createPatrolRunner(env);
  await run(env, runner, 1);
  const movesAtSpot = env.moves.length;
  env.intruderList.length = 0;
  // 3 s of suspicion: the guard stands.
  await run(env, runner, 11);
  assert.equal(env.moves.length, movesAtSpot, "stands while suspicious");
  // Looking: turns at 90 degrees per second to the point (up to 180 degrees), then walks to it.
  let arrivedAt = -1;
  for (let i = 0; i < 40 && arrivedAt < 0; i++) {
    await run(env, runner, 1);
    const last = env.moves.at(-1);
    if (last && Math.hypot(last.x + SIZE / 2 - 1000, last.y + SIZE / 2 - 1500) <= SIZE / 2 + 1e-6) arrivedAt = env.moves.length;
  }
  assert.ok(arrivedAt > movesAtSpot, "walked to where it saw the intruder");
  const path = env.moves.slice(movesAtSpot, arrivedAt);
  assert.ok(path.every(m => Math.abs(m.x + SIZE / 2 - 1000) < 1e-6), "straight there");
  // Then it looks around for 1 s and walks on.
  await run(env, runner, 12);
  assert.ok(env.moves.length > arrivedAt, "walks on after looking around");
});

test("patrol runner: an active spot while investigating still pauses", async () => {
  const env = fakeEnv();
  const g = guardAt(1000, 1000, { profile: { stopChance: 0, active: { angle: 360, range: 2 }, passive: { angle: 360, range: 6 } } });
  env.guardList.push(g);
  const pc = intruderAt(1000, 1500);
  env.intruderList.push(pc);
  const runner = createPatrolRunner(env);
  await run(env, runner, 14);
  assert.equal(env.pauses, 0);
  pc.y = 1050 - SIZE / 2;
  await run(env, runner, 1);
  assert.equal(env.pauses, 1);
});

test("patrol runner: a reaction that does not fit its cone (stop the game listed for the passive cone) does nothing", async () => {
  const env = fakeEnv();
  env.guardList.push(guardAt(1000, 1000, { move: 0, profile: { active: { angle: 0, range: 0 }, passive: { angle: 360, range: 5 }, reactions: { active: [], passive: [{ id: "pauseGame", params: {} }] } } }));
  env.intruderList.push(intruderAt(1200, 1000));
  await createPatrolRunner(env).tick();
  assert.equal(env.pauses, 0);
  assert.deepEqual(env.halted, []);
});

test("patrol runner: an intruder behind a wall is unseen, unless the guard is intangible", async () => {
  for (const intangible of [false, true]) {
    const env = fakeEnv();
    env.walls.push({ a: { x: 1100, y: 0 }, b: { x: 1100, y: 2000 } });
    env.guardList.push(guardAt(1000, 1000, { move: 0, movement: { intangible }, profile: { active: { angle: 360, range: 5 } } }));
    env.intruderList.push(intruderAt(1250, 1000));
    await createPatrolRunner(env).tick();
    assert.equal(env.pauses, intangible ? 1 : 0);
  }
});

/** A guard in a corridor from x 0 to 2000 between y 900 and 1100 heading east (randoms 0 picks the heading-most direction). */
function corridor(opts = {}) {
  const env = fakeEnv({ randoms: [0] });
  env.walls.push({ a: { x: 0, y: 900 }, b: { x: 2000, y: 900 } }, { a: { x: 0, y: 1100 }, b: { x: 2000, y: 1100 } });
  const g = walker(1000, 1000, opts);
  env.guardList.push(g);
  return { env, g };
}

test("patrol runner: a locked door is a wall", async () => {
  const { env, g } = corridor();
  env.walls.push({ a: { x: 1200, y: 900 }, b: { x: 1200, y: 1100 }, door: { id: "d", state: "locked" } });
  await run(env, createPatrolRunner(env), 200);
  assert.ok(centre(g).x < 1200, "never past the locked door");
  assert.equal(env.opened.length, 0);
});

test("patrol runner: a closed door is opened when the guard opens doors, else it is a wall", async () => {
  for (const opensDoors of [true, false]) {
    const { env, g } = corridor({ movement: { opensDoors } });
    env.walls.push({ a: { x: 1300, y: 900 }, b: { x: 1300, y: 1100 }, door: { id: "d", state: "closed" } });
    let maxX = 0;
    const runner = createPatrolRunner(env);
    for (let i = 0; i < 300; i++) {
      await run(env, runner, 1);
      maxX = Math.max(maxX, centre(g).x);
    }
    assert.deepEqual(env.opened, opensDoors ? ["d"] : []);
    assert.equal(maxX > 1300, opensDoors, opensDoors ? "went through the opened door" : "stopped at the closed door");
  }
});

test("patrol runner: a guard switched off while its door is being opened does not walk on afterwards", async () => {
  const { env, g } = corridor({ movement: { opensDoors: true } });
  env.walls.push({ a: { x: 1300, y: 900 }, b: { x: 1300, y: 1100 }, door: { id: "d", state: "closed" } });
  let finishDoor = null;
  const opening = new Promise(resolve => { finishDoor = resolve; });
  const realOpen = env.openDoor;
  env.openDoor = async id => { await opening; await realOpen(id); };
  const runner = createPatrolRunner(env);
  let ticking = null;
  for (let i = 0; i < 300 && !ticking; i++) {
    env.advance(100);
    const tick = runner.tick();
    // A tick that is stuck in the door is the one in flight.
    const done = await Promise.race([tick.then(() => true), new Promise(resolve => setImmediate(() => resolve(false)))]);
    if (!done) ticking = tick;
  }
  assert.ok(ticking, "the guard reached the door and waits for it");
  runner.stop(g.id);
  const moves = env.moves.length;
  finishDoor();
  await ticking;
  assert.equal(env.moves.length, moves, "no move after the guard was stopped");
  assert.equal(runner.status().length, 0, "and it is not remembered again");
});

test("patrol runner: a trap is avoided, an intangible guard walks through it", async () => {
  for (const intangible of [false, true]) {
    const env = fakeEnv({ randoms: [0] });
    env.walls.push({ a: { x: 0, y: 900 }, b: { x: 2000, y: 900 } }, { a: { x: 0, y: 1100 }, b: { x: 2000, y: 1100 } });
    env.traps.push({ x: 1400, y: 1000, radius: 50 });
    const g = walker(1000, 1000, { movement: { intangible } });
    env.guardList.push(g);
    const runner = createPatrolRunner(env);
    let maxX = 0;
    for (let i = 0; i < 300; i++) {
      await run(env, runner, 1);
      maxX = Math.max(maxX, centre(g).x);
    }
    assert.equal(maxX > 1400, intangible);
  }
});

test("patrol runner: never leaves the scene rectangle (padding excluded), intangible or not", async () => {
  for (const intangible of [false, true]) {
    const env = fakeEnv({ randoms: [0.1, 0.9, 0.3, 0.7, 0.5], sceneRect: { x: 500, y: 500, width: 1000, height: 1000 } });
    const g = walker(1000, 1000, { movement: { intangible } });
    env.guardList.push(g);
    const runner = createPatrolRunner(env);
    for (let i = 0; i < 400; i++) {
      await run(env, runner, 1);
      assert.ok(g.x >= 500 - 1e-6 && g.y >= 500 - 1e-6 && g.x + g.width <= 1500 + 1e-6 && g.y + g.height <= 1500 + 1e-6, `inside at ${g.x},${g.y}`);
    }
  }
});

test("patrol runner: a leash stored by an older version no longer holds the guard (a path of one location is the circle now)", async () => {
  const env = fakeEnv({ randoms: [0.1, 0.9, 0.3, 0.7, 0.5] });
  const g = walker(1000, 1000, { movement: { leash: { enabled: true, radius: 3 } } });
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  let farthest = 0;
  for (let i = 0; i < 400; i++) {
    await run(env, runner, 1);
    farthest = Math.max(farthest, Math.hypot(centre(g).x - 1000, centre(g).y - 1000));
  }
  assert.ok(farthest > 300, `walked ${farthest} px from home`);
});

test("patrol runner: in a dead end the guard turns back", async () => {
  const { env, g } = corridor();
  env.random = (seq => { let i = 0; return () => seq[i++ % seq.length]; })([0.3, 0.7, 0.5, 0.1, 0.9]);
  env.walls.push({ a: { x: 1300, y: 900 }, b: { x: 1300, y: 1100 } });
  const runner = createPatrolRunner(env);
  let minX = Infinity;
  for (let i = 0; i < 300; i++) {
    await run(env, runner, 1);
    minX = Math.min(minX, centre(g).x);
  }
  assert.ok(minX < 900, "walked back out of the dead end");
});

test("patrol runner: two guards in a corridor never overlap", async () => {
  const env = fakeEnv({ randoms: [0.2, 0.8, 0.5] });
  env.walls.push({ a: { x: 0, y: 900 }, b: { x: 2000, y: 900 } }, { a: { x: 0, y: 1100 }, b: { x: 2000, y: 1100 } });
  const a = walker(700, 1000, { id: "a" });
  const b = walker(1300, 1000, { id: "b" });
  env.guardList.push(a, b);
  const runner = createPatrolRunner(env);
  for (let i = 0; i < 400; i++) {
    await run(env, runner, 1);
    const ca = runner.cones("a")?.origin ?? centre(a);
    const cb = runner.cones("b")?.origin ?? centre(b);
    assert.ok(Math.hypot(ca.x - cb.x, ca.y - cb.y) >= SIZE - 1e-6, `overlap at tick ${i}`);
  }
});

test("patrol runner: one guard throwing halts only it", async () => {
  const env = fakeEnv();
  const bad = walker(500, 500, { id: "bad" });
  bad.patrol.gaze = null;
  const good = walker(1500, 1500, { id: "good" });
  env.guardList.push(bad, good);
  const warn = console.warn;
  console.warn = () => {};
  try {
    await run(env, createPatrolRunner(env), 4);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(env.halted, ["bad"]);
  assert.ok(env.moves.some(m => m.id === "good"));
});

test("patrol runner: a tick while one runs returns at once", async () => {
  const env = fakeEnv();
  env.guardList.push(walker(1000, 1000));
  let release;
  env.moveToken = () => new Promise(resolve => { release = resolve; });
  let calls = 0;
  const intruders = env.intruders;
  env.intruders = () => { calls++; return intruders(); };
  const runner = createPatrolRunner(env);
  const first = runner.tick();
  await runner.tick();
  assert.equal(calls, 1);
  release();
  await first;
});

test("patrol runner: a move Foundry never finishes holds the guard only until its segment ends plus the grace, then it walks on from where its token stands and the console is told once", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000);
  env.guardList.push(g);
  env.moveToken = (id, to, durationMs) => { env.moves.push({ id, ...to, durationMs }); return new Promise(() => {}); };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    const runner = createPatrolRunner(env);
    await run(env, runner, 1);
    assert.equal(env.moves.length, 1);
    const holdTicks = Math.floor((env.moves[0].durationMs + PATROL_MOVE_GRACE_MS) / 250) - 1;
    await run(env, runner, holdTicks);
    assert.equal(env.moves.length, 1, "waits while the move may still be running");
    assert.ok(runner.status()[0].moveWaitingMs > 0, "status shows the waiting move");
    await run(env, runner, 4);
    assert.equal(env.moves.length, 2, "walks on after the grace");
    assert.equal(warnings.filter(w => w.includes("has not finished the move")).length, 1, "told once");
    assert.ok(env.halted.length === 0, "not switched off");
  } finally {
    console.warn = warn;
  }
});

test("patrol runner: a move that fails later still stops that guard and tells the GM", async () => {
  const env = fakeEnv();
  env.guardList.push(walker(1000, 1000));
  env.moveToken = () => Promise.reject(new Error("refused"));
  const reported = [];
  env.reportError = id => reported.push(id);
  const warn = console.warn;
  console.warn = () => {};
  try {
    await run(env, createPatrolRunner(env), 3);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(env.halted, ["g1"]);
  assert.deepEqual(reported, ["g1"]);
});

test("patrol runner: a guard that fails again after being switched off and on is told again", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000);
  env.guardList.push(g);
  env.moveToken = () => Promise.reject(new Error("refused"));
  const reported = [];
  env.reportError = id => reported.push(id);
  const runner = createPatrolRunner(env);
  const warn = console.warn;
  console.warn = () => {};
  try {
    await run(env, runner, 3);
    g.active = false;
    await runner.tick();
    g.active = true;
    await run(env, runner, 3);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(reported, ["g1", "g1"]);
});

test("patrol runner: a guard switched off is forgotten and its reservation freed", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000);
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await runner.tick();
  assert.ok(runner.cones("g1"));
  g.active = false;
  await runner.tick();
  assert.equal(runner.cones("g1"), null);
  runner.reset();
  assert.equal(runner.cones("g1"), null);
});

test("patrol runner: missing data does nothing", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000);
  g.patrol.awareness = "unknown";
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await runner.tick();
  assert.equal(env.moves.length, 0);
  assert.equal(env.halted.length, 0);
  assert.equal(runner.cones("g1"), null);
});

test("patrol clock: runs with real time, stands still while paused and does not count the pause", () => {
  const clock = createPatrolClock();
  assert.equal(clock.advance(1000, false), 0, "the first tick starts it");
  assert.equal(clock.advance(1250, false), 250);
  assert.equal(clock.advance(5000, true), 250, "paused");
  assert.equal(clock.advance(9000, true), 250);
  assert.equal(clock.advance(9100, false), 250, "the first tick after the pause adds nothing");
  assert.equal(clock.advance(9350, false), 500);
  assert.equal(clock.now(), 500);
});

test("patrol runner: by default the speed is that of a token dragged across the map, whatever the Move (it has some); a Move basis follows the Move", async () => {
  const durations = {};
  for (const [name, movement, move] of [["foundry", { speedBasis: "foundry", speed: 0.4 }, 1], ["foundryFast", { speedBasis: "foundry", speed: 0.4 }, 30], ["move", { speedBasis: "move", speed: 0.4 }, 6]]) {
    const env = fakeEnv();
    env.guardList.push(walker(1000, 1000, { move, movement }));
    await createPatrolRunner(env).tick();
    assert.equal(env.moves.length, 1, name);
    const length = Math.hypot(env.moves[0].x - env.guardList[0].home.x, env.moves[0].y - env.guardList[0].home.y);
    durations[name] = { ms: env.moves[0].durationMs, length };
  }
  for (const key of ["foundry", "foundryFast"]) assert.ok(Math.abs(durations[key].length / durations[key].ms * 1000 - SIZE * 6 * 0.4) < 1, `${key}: ${SIZE * 6 * 0.4} px/s`);
  assert.notEqual(Math.round(durations.move.length / durations.move.ms * 1000), SIZE * 6 * 0.4, "the Move basis is another speed");
});

test("patrol runner: the multiplier scales the Foundry speed", async () => {
  const env = fakeEnv();
  env.guardList.push(walker(1000, 1000, { move: 6, movement: { speedBasis: "foundry", speed: 0.2 } }));
  await createPatrolRunner(env).tick();
  const [move] = env.moves;
  assert.ok(Math.abs(Math.hypot(move.x - env.guardList[0].home.x, move.y - env.guardList[0].home.y) / move.durationMs * 1000 - SIZE * 6 * 0.2) < 1);
});

test("patrol runner: the default settings walk at a fifth of the speed of a dragged token", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000, { move: 6 });
  g.patrol.movement = structuredClone(PATROL_MOVEMENT_DEFAULTS);
  env.guardList.push(g);
  await createPatrolRunner(env).tick();
  const [move] = env.moves;
  assert.ok(Math.abs(Math.hypot(move.x - g.home.x, move.y - g.home.y) / move.durationMs * 1000 - SIZE * 6 * 0.2) < 1);
});

test("patrol runner: the speed stays between the slowest and the fastest, whatever is stored", async () => {
  const speeds = {};
  for (const [name, speed] of [["fast", 5], ["slow", 0.001], ["junk", "x"], ["mid", 0.3]]) {
    const env = fakeEnv();
    env.guardList.push(walker(1000, 1000, { move: 6, movement: { speedBasis: "foundry", speed } }));
    await createPatrolRunner(env).tick();
    const [move] = env.moves;
    speeds[name] = Math.hypot(move.x - env.guardList[0].home.x, move.y - env.guardList[0].home.y) / move.durationMs * 1000 / (SIZE * 6);
  }
  assert.ok(Math.abs(speeds.fast - 0.4) < 0.001, "no faster than 0.4");
  assert.ok(Math.abs(speeds.slow - 0.01) < 0.001, "no slower than 0.01");
  assert.ok(Math.abs(speeds.junk - 0.2) < 0.001, "not a number: the default");
  assert.ok(Math.abs(speeds.mid - 0.3) < 0.001);
});

test("patrol runner: a random speed is drawn between the two ends for a leg", async () => {
  const speedOf = async random => {
    const env = fakeEnv({ randoms: [random] });
    const g = walker(1000, 1000, { move: 6, movement: { speedBasis: "foundry", speedRandom: true, speedMin: 0.1, speedMax: 0.3 } });
    env.guardList.push(g);
    await createPatrolRunner(env).tick();
    const [move] = env.moves;
    return Math.hypot(move.x - g.home.x, move.y - g.home.y) / move.durationMs * 1000 / (SIZE * 6);
  };
  assert.ok(Math.abs(await speedOf(0) - 0.1) < 0.005, "the slow end");
  assert.ok(Math.abs(await speedOf(0.999) - 0.3) < 0.005, "the fast end");
});

test("patrol runner: with stops switched off a guard never stops, whatever its stop chance", async () => {
  const walked = async enabled => {
    const env = fakeEnv();
    env.guardList.push(guardAt(1000, 1000, { move: 6, stops: { enabled, minSec: 30, maxSec: 30 }, profile: { stopChance: 100, active: { angle: 0, range: 0 }, passive: { angle: 0, range: 0 } } }));
    await run(env, createPatrolRunner(env), 80);
    return env.moves.length;
  };
  assert.ok(await walked(false) > 2 * await walked(true), "far more legs without the stops");
});

test("patrol runner: a change of the speed while the guard walks cuts the walk and the next leg has the new speed", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000, { move: 6, movement: { speedBasis: "foundry", speed: 0.1 } });
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await runner.tick();
  const slow = env.moves[0].durationMs;
  env.advance(250);
  await runner.tick();
  assert.equal(env.moves.length, 1, "nothing changed: the walk goes on");
  g.patrol.movement = { ...g.patrol.movement, speed: 0.4 };
  env.advance(250);
  await run(env, runner, 4);
  const cut = env.moves.findIndex(move => move.durationMs === 0);
  assert.ok(cut > 0, "the old walk is cut where the guard is");
  const fast = env.moves[cut + 1];
  assert.ok(fast && fast.durationMs < slow / 2, "the next leg is faster");
});

test("patrol runner: a change of the path while the guard walks drops the old goal", async () => {
  const env = fakeEnv();
  const g = walker(1000, 1000, { move: 6 });
  g.path = { points: [{ x: 1900, y: 1000 }, { x: 1900, y: 1100 }], loop: "backForth", diameter: 0 };
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await runner.tick();
  assert.ok(env.moves[0].x > 1000, "walks east to the first location");
  g.path = { points: [{ x: 100, y: 1000 }, { x: 100, y: 1100 }], loop: "backForth", diameter: 0 };
  env.advance(250);
  await runner.tick();
  env.advance(250);
  await runner.tick();
  const last = env.moves.at(-1);
  assert.ok(last.x < g.x || last.x < 1000, "the next leg heads for the new locations (west)");
});

test("patrol runner: a shorter stop time is drawn again for a stop in progress", async () => {
  const env = fakeEnv();
  const g = guardAt(1000, 1000, { move: 6, stops: { enabled: true, minSec: 600, maxSec: 600 }, profile: { stopChance: 100, active: { angle: 0, range: 0 }, passive: { angle: 0, range: 0 } } });
  env.guardList.push(g);
  const runner = createPatrolRunner(env);
  await run(env, runner, 40);
  const legs = env.moves.length;
  await run(env, runner, 40);
  assert.equal(env.moves.length, legs, "standing in a stop of ten minutes");
  g.patrol.stops = { ...g.patrol.stops, minSec: 1, maxSec: 1 };
  await run(env, runner, 40);
  assert.ok(env.moves.length > legs, "the stop ended by the new length");
});
