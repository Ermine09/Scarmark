/**
 * The Foundry side of patrols (foundry/patrol-director.mjs) against a fake canvas, with the real runner and a fake clock and timer: that a switched-on guard really gets moved, and what stops it (pause, not the active GM, the setting off, a switched-off token). The calls into Foundry itself (testCollision, regions, doors) are checked by hand, docs/SMOKE_TEST.md "Patrols".
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS, PATROL_TICK_MS } from "../module/config/index.mjs";

const director = await import("../module/foundry/patrol-director.mjs");

const saved = {};
let hooks = {};
const GLOBALS = ["game", "canvas", "CONFIG", "CONST", "ui", "Hooks"];
let now;
let timer;
let world;

/** A scene with one guard (a linked NPC token at 500, 500 on a 2000 x 2000 scene of 100 px squares); `world` keeps what the tests change and read. */
function buildWorld({ move = 8, active = true, speedBasis = "move" } = {}) {
  const flags = active ? { patrol: { active: true, home: { x: 500, y: 500 } } } : {};
  const w = { updates: [], actorUpdates: [], warnings: [], isGM: true, activeGM: true, paused: false, enabled: true, flags };
  w.patrol = { movement: { ...PATROL_MOVEMENT_DEFAULTS, speedBasis, leash: { ...PATROL_MOVEMENT_DEFAULTS.leash } }, gaze: { ...PATROL_GAZE_DEFAULTS }, stops: { ...PATROL_STOPS_DEFAULTS }, awareness: "diligent", profiles: structuredClone(PATROL_PROFILES) };
  w.token = {
    id: "t1", x: 500, y: 500, width: 1, height: 1, hidden: false,
    actor: {
      type: "npc", hasPlayerOwner: false, system: { move, patrol: w.patrol }, _source: { system: { patrol: w.patrol } },
      // What the actor stores: a changed path lands in system (and in its source).
      update: async changes => {
        w.actorUpdates.push(changes);
        for (const [path, value] of Object.entries(changes)) {
          globalThis.foundry.utils.setProperty(w.token.actor, path, value);
          globalThis.foundry.utils.setProperty(w.token.actor._source, path, value);
        }
      }
    },
    getFlag: (scope, key) => (scope === "scarmark" ? flags[key] : undefined),
    setFlag: async (scope, key, value) => { flags[key] = value; },
    update: async (changes, options) => { w.updates.push({ changes, options }); Object.assign(w.token, changes); }
  };
  const tokens = Object.assign([w.token], { get(id) { return this.find(t => t.id === id); } });
  w.scene = { tokens, regions: [], walls: { get: () => undefined }, grid: { units: "m" } };
  return w;
}

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  saved.setInterval = globalThis.setInterval;
  saved.clearInterval = globalThis.clearInterval;
  saved.dateNow = Date.now;
  saved.random = Math.random;
  let seed = 12345;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  now = 1_000_000;
  timer = null;
  world = buildWorld();
  globalThis.game = {
    user: { get isGM() { return world.isGM; }, id: "gm" },
    users: { get activeGM() { return world.activeGM ? { id: "gm" } : { id: "other" }; } },
    get paused() { return world.paused; },
    settings: { get: () => world.enabled },
    i18n: { localize: key => key, format: key => key }
  };
  world.stopped = [];
  globalThis.canvas = { scene: world.scene, tokens: { get: id => ({ stopAnimation: options => world.stopped.push({ id, options }) }) }, walls: {}, dimensions: { size: 100, distancePixels: 100, sceneRect: { x: 0, y: 0, width: 2000, height: 2000 } } };
  globalThis.CONFIG = { Token: { movement: { defaultSpeed: 6 } }, Canvas: { polygonBackends: { move: { testCollision: () => null }, sight: { testCollision: () => false } } } };
  globalThis.CONST = { WALL_DOOR_TYPES: { NONE: 0, DOOR: 1 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 } };
  hooks = {};
  globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; return name; }, off: name => { delete hooks[name]; } };
  globalThis.ui = { notifications: { info() {}, warn: message => world.warnings.push(message), error() {} } };
  globalThis.setInterval = (fn, ms) => { timer = { fn, ms }; return 1; };
  globalThis.clearInterval = () => { timer = null; };
  Date.now = () => now;
});

afterEach(() => {
  director.stopDirector();
  for (const name of GLOBALS) globalThis[name] = saved[name];
  globalThis.setInterval = saved.setInterval;
  globalThis.clearInterval = saved.clearInterval;
  Date.now = saved.dateNow;
  Math.random = saved.random;
});

/** Let the timer fire `count` times, a tick apart, each tick finished before the next. */
async function run(count) {
  for (let i = 0; i < count; i++) {
    now += PATROL_TICK_MS;
    timer?.fn();
    await new Promise(resolve => setImmediate(resolve));
  }
}

test("a switched-on guard walks: its token is updated to a point of the scene, with an animation and the patrol's own option", async () => {
  director.restartDirector();
  assert.equal(timer?.ms, PATROL_TICK_MS, "the director ticks");
  await run(40);
  assert.ok(world.updates.length > 0, "the token was moved");
  for (const { changes, options } of world.updates) {
    assert.ok(Number.isInteger(changes.x) && Number.isInteger(changes.y), "whole pixels");
    assert.ok(changes.x >= 0 && changes.x <= 1900 && changes.y >= 0 && changes.y <= 1900, "inside the scene");
    assert.equal(options.scarmarkPatrol, true);
    assert.ok(options.animation.duration > 0);
  }
  assert.equal(world.flags.patrol.active, true, "still switched on");
});

test("it walks at the creature's Move: a bigger Move gets further in the same time", async () => {
  const distance = async move => {
    world = buildWorld({ move });
    globalThis.canvas.scene = world.scene;
    director.restartDirector();
    await run(8);
    director.stopDirector();
    return Math.hypot(world.token.x - 500, world.token.y - 500);
  };
  const slow = await distance(2);
  const fast = await distance(16);
  assert.ok(fast > slow, `${fast} > ${slow}`);
});

test("nothing walks: a token that is not switched on, a creature with Move 0 on the Move basis", async () => {
  for (const options of [{ active: false }, { move: 0 }]) {
    world = buildWorld(options);
    globalThis.canvas.scene = world.scene;
    director.restartDirector();
    await run(20);
    director.stopDirector();
    assert.equal(world.updates.length, 0, JSON.stringify(options));
  }
});

test("nothing walks while the game is paused, and after it goes on it does not run ahead", async () => {
  world.paused = true;
  director.restartDirector();
  await run(20);
  assert.equal(world.updates.length, 0, "paused");
  world.paused = false;
  await run(10);
  assert.ok(world.updates.length > 0, "unpaused");
});

test("a pause stops a walking token where it is (a move of no length) instead of letting it run on to the segment end", async () => {
  director.restartDirector();
  await run(4);
  const before = world.updates.length;
  assert.ok(before > 0, "the guard walks");
  assert.equal(typeof hooks.pauseGame, "function", "the director listens for the pause");
  now += 100;
  world.paused = true;
  hooks.pauseGame(true);
  await new Promise(resolve => setImmediate(resolve));
  const cut = world.updates.slice(before);
  assert.equal(cut.length, 1, "one move to where the token is");
  assert.equal(cut[0].options.animation.duration, 0, "at once, without an animation");
  assert.deepEqual(world.stopped, [{ id: "t1", options: { reset: false } }], "the running animation was stopped first, so the cut does not queue behind it");
  director.stopDirector();
  assert.equal(hooks.pauseGame, undefined, "the hook is removed with the director");
});

test("nothing walks on a client that is not the active GM, for a player, or with the setting off", async () => {
  world.activeGM = false;
  director.restartDirector();
  await run(20);
  assert.equal(world.updates.length, 0, "not the active GM");
  director.stopDirector();

  world.activeGM = true;
  world.isGM = false;
  director.restartDirector();
  assert.equal(timer, null, "a player's client does not even start");
  world.isGM = true;

  world.enabled = false;
  director.restartDirector();
  assert.equal(timer, null, "setting off");
  await run(5);
  assert.equal(world.updates.length, 0);
});

test("switching a token's patrol off stops it and forgets it; on again it walks from where it stands", async () => {
  director.restartDirector();
  await run(20);
  await director.setPatrolActive(world.token, false);
  assert.equal(director.isPatrolActive(world.token), false);
  const count = world.updates.length;
  await run(20);
  assert.equal(world.updates.length, count, "stands still");
  await director.setPatrolActive(world.token, true);
  assert.deepEqual(world.flags.patrol.home, { x: world.token.x, y: world.token.y }, "the leash centre is where it stands");
  await run(20);
  assert.ok(world.updates.length > count, "walks again");
});

test("a guard whose move fails is switched off and the GM is told, the error is not swallowed", async () => {
  world.token.update = async () => { throw new Error("refused"); };
  const warn = console.warn;
  console.warn = () => {};
  try {
    director.restartDirector();
    await run(5);
  } finally {
    console.warn = warn;
  }
  assert.equal(director.isPatrolActive(world.token), false);
  assert.equal(world.warnings.length, 1, "told once");
  assert.match(world.warnings[0], /SCARMARK\.Patrol\.haltedByError/);
});

/** A token like the world's guard, at the given place, sharing its actor settings. */
function addGuard(id, x, y) {
  const flags = { patrol: { active: true, home: { x, y } } };
  const token = {
    ...world.token, id, x, y, name: id, flags,
    getFlag: (scope, key) => (scope === "scarmark" ? flags[key] : undefined),
    setFlag: async (scope, key, value) => { flags[key] = value; },
    update: async changes => { world.updates.push({ id, changes }); Object.assign(token, changes); }
  };
  world.scene.tokens.push(token);
  return token;
}

test("several guards side by side all walk, not just the first", async () => {
  const guards = [world.token, addGuard("t2", 600, 500), addGuard("t3", 700, 500), addGuard("t4", 500, 600)];
  const start = guards.map(g => ({ x: g.x, y: g.y }));
  director.restartDirector();
  await run(60);
  guards.forEach((g, i) => assert.ok(g.x !== start[i].x || g.y !== start[i].y, `${g.id} moved`));
  assert.ok(guards.every(g => director.isPatrolActive(g)), "all still switched on");
});

test("a guard whose token update never answers does not hold the others back", async () => {
  world.token.update = () => new Promise(() => {});
  const other = addGuard("t2", 900, 900);
  const warn = console.warn;
  console.warn = () => {};
  try {
    director.restartDirector();
    await run(60);
  } finally {
    console.warn = warn;
  }
  assert.ok(other.x !== 900 || other.y !== 900, "the second guard walks although the first never gets an answer");
  assert.ok(world.updates.filter(u => !u.id).length === 0, "the stuck token's updates never got through");
  const status = director.patrolStatus();
  assert.equal(status.running, true);
  assert.deepEqual(status.guards.map(g => g.id).sort(), ["t1", "t2"]);
});

test("a guard whose token update never answers walks on after the grace instead of freezing", async () => {
  let sent = 0;
  world.token.update = () => { sent++; return new Promise(() => {}); };
  const warn = console.warn;
  console.warn = () => {};
  try {
    director.restartDirector();
    await run(60);
  } finally {
    console.warn = warn;
  }
  assert.ok(sent >= 2, `it keeps trying, sent ${sent}`);
  assert.equal(director.isPatrolActive(world.token), true, "still switched on");
});

test("a creature walks at 0.2 of the Foundry token speed (the default basis), whatever its Move, as long as it has some", async () => {
  world = buildWorld({ move: 3, speedBasis: "foundry" });
  globalThis.canvas.scene = world.scene;
  director.restartDirector();
  await run(20);
  assert.ok(world.updates.length > 0);
  const { changes, options } = world.updates[0];
  const length = Math.hypot(changes.x - 500, changes.y - 500);
  assert.ok(Math.abs(length / options.animation.duration * 1000 - 120) < 5, `0.2 of 6 squares of 100 px per second, got ${length} px in ${options.animation.duration} ms`);
});

test("an actor without any stored patrol data patrols with the defaults", async () => {
  delete world.token.actor.system.patrol;
  director.restartDirector();
  await run(20);
  assert.ok(world.updates.length > 0);
});

test("two tokens of one actor patrol by their own style once they have one, the others by the actor's", async () => {
  const other = addGuard("t2", 900, 900);
  // The second token has its own style: a path of one location with a circle of 1 square keeps it near.
  other.flags.patrol.settings = { movement: { speed: 0.3 } };
  other.flags.patrol.path = { points: [{ x: 950, y: 950 }], diameter: 1 };
  director.restartDirector();
  await run(120);
  assert.ok(Math.hypot(other.x - 900, other.y - 900) <= 140, "kept near its circle by its own path");
  assert.ok(Math.hypot(world.token.x - 500, world.token.y - 500) > 140, "the first one, with the actor's style, wandered further");
});

test("patrolEnabled: the actor is ticked, or its token already walks; a character never", async () => {
  const { patrolEnabled, patrolEnabledActor } = await import("../module/helpers/patrol-settings.mjs");
  const tick = value => ({ getFlag: (scope, key) => (key === "patrolEnabled" ? value : undefined) });
  const token = (actorTicked, active, type = "npc") => ({ actor: { type, ...tick(actorTicked) }, getFlag: (scope, key) => (key === "patrol" && active ? { active: true } : undefined) });
  assert.equal(patrolEnabled(token(true, false)), true, "ticked");
  assert.equal(patrolEnabled(token(undefined, false)), false, "never ticked");
  assert.equal(patrolEnabled(token(undefined, true)), true, "walking before the tick existed");
  assert.equal(patrolEnabled(token(true, false, "character")), false, "a character cannot patrol");
  assert.equal(patrolEnabled(null), false);
  assert.equal(patrolEnabledActor(tick(true)), true);
  assert.equal(patrolEnabledActor(null), false);
});

test("patrolEnabled: a walking token ticks its siblings of the same actor on the scene, not other actors", async () => {
  const { patrolEnabled } = await import("../module/helpers/patrol-settings.mjs");
  const actor = { type: "npc", getFlag: () => undefined };
  const make = (own, active) => ({ actor: own, getFlag: (scope, key) => (key === "patrol" && active ? { active: true } : undefined) });
  const walking = make(actor, true);
  const sibling = make(actor, false);
  const stranger = make({ type: "npc", getFlag: () => undefined }, false);
  const scene = { tokens: [walking, sibling, stranger] };
  for (const t of [walking, sibling, stranger]) t.parent = scene;
  assert.equal(patrolEnabled(sibling), true, "the sibling of a walking guard is a guard too");
  assert.equal(patrolEnabled(stranger), false, "another actor is not");
});

test("patrolTokens and canPatrol: the tokens of the three actor types", () => {
  assert.deepEqual(director.patrolTokens(world.scene).map(t => t.id), ["t1"]);
  assert.equal(director.canPatrol(null), false);
  world.token.actor.type = "character";
  assert.equal(director.canPatrol(world.token), false);
  assert.deepEqual(director.patrolTokens(null), []);
});

test("a creature with Move 0 never walks, on any basis (a trap holds it, or it has no legs)", async () => {
  for (const speedBasis of ["foundry", "move"]) {
    world = buildWorld({ move: 0, speedBasis });
    globalThis.canvas.scene = world.scene;
    director.restartDirector();
    await run(20);
    assert.equal(world.updates.length, 0, speedBasis);
  }
});

/** The speed (pixels per second) of the first step the guard of a world takes. */
async function firstStepSpeed(setup) {
  world = buildWorld({ move: 3, speedBasis: "foundry" });
  globalThis.canvas.scene = world.scene;
  setup(world);
  director.restartDirector();
  await run(20);
  const { changes, options } = world.updates[0];
  return Math.hypot(changes.x - 500, changes.y - 500) / options.animation.duration * 1000;
}

test("the speed is one slider: the style's multiplier of 600 px per second (0.2 by default), never above 0.4 or below 0.01", async () => {
  assert.ok(Math.abs(await firstStepSpeed(() => {}) - 120) < 3, "the default 0.2");
  assert.ok(Math.abs(await firstStepSpeed(w => { w.patrol.movement.speed = 0.4; }) - 240) < 3);
  assert.ok(Math.abs(await firstStepSpeed(w => { w.patrol.movement.speed = 3; }) - 240) < 3, "no faster than 0.4");
  assert.ok(Math.abs(await firstStepSpeed(w => { w.patrol.movement.speed = 0.001; }) - 6) < 0.5, "no slower than 0.01");
  world = buildWorld({ move: 3, speedBasis: "foundry" });
  world.patrol.movement.speed = 0;
  globalThis.canvas.scene = world.scene;
  director.restartDirector();
  await run(20);
  assert.equal(world.updates.length, 0, "a stored 0 is standing still, not the slowest walk");
});

test("the speed slider of the list and the one of the patrol tab are one value: it is written into the actor's style, and read from there", async () => {
  assert.equal(director.patrolSpeedOf(world.token), 0.2, "the default style");
  await director.setPatrolSpeed(world.token, 0.33);
  assert.deepEqual(world.actorUpdates, [{ "system.patrol.movement.speed": 0.33 }]);
  assert.equal(world.patrol.movement.speed, 0.33, "what the patrol tab shows");
  assert.equal(director.patrolSpeedOf(world.token), 0.33);
  await director.setPatrolSpeed(world.token, 9);
  assert.equal(director.patrolSpeedOf(world.token), 0.4, "clamped");
  world.patrol.movement.speed = 0.11;
  assert.equal(director.patrolSpeedOf(world.token), 0.11, "a change made in the tab shows in the list");
});

test("the speed slider of a token with a style of its own writes that style (the actor's is not touched); it reads it too", async () => {
  world.flags.patrol.settings = { movement: { speed: 0.3 } };
  world.token.update = async changes => { world.updates.push({ changes }); globalThis.foundry.utils.setProperty(world.flags, "patrol.settings.movement.speed", changes["flags.scarmark.patrol.settings.movement.speed"]); };
  assert.equal(director.patrolSpeedOf(world.token), 0.3);
  await director.setPatrolSpeed(world.token, 0.05);
  assert.deepEqual(world.updates.at(-1).changes, { "flags.scarmark.patrol.settings.movement.speed": 0.05 });
  assert.deepEqual(world.actorUpdates, []);
  assert.equal(director.patrolSpeedOf(world.token), 0.05);
});

test("the speed slider of an actor with no stored style stores the complete style with the speed", async () => {
  delete world.token.actor.system.patrol;
  delete world.token.actor._source.system.patrol;
  assert.equal(director.patrolSpeedOf(world.token), 0.2);
  await director.setPatrolSpeed(world.token, 0.1);
  const [{ "system.patrol": style }] = world.actorUpdates;
  assert.equal(style.movement.speed, 0.1);
  assert.equal(style.movement.speedBasis, "foundry", "the rest of the movement is the default");
  assert.ok(style.profiles && style.gaze && style.stops && style.awareness, "a complete style");
  assert.equal(director.patrolSpeedOf(world.token), 0.1);
});

test("a changed speed is used with the guard's next step", async () => {
  const steps = [];
  const update = world.token.update;
  world.token.update = (changes, options) => { steps.push({ from: { x: world.token.x, y: world.token.y }, changes, options }); return update(changes, options); };
  const speedOf = ({ from, changes, options }) => Math.hypot(changes.x - from.x, changes.y - from.y) / options.animation.duration * 1000;
  director.restartDirector();
  await run(6);
  // The Move basis here: Move 8 walks 400 px/s at a multiplier of 1.
  assert.ok(Math.abs(speedOf(steps[0]) - 400 * 0.2) < 3, "the default 0.2 first");
  await director.setPatrolSpeed(world.token, 0.4);
  const before = steps.length;
  await run(80);
  const later = steps.slice(before).find(step => step.options.animation.duration > 0);
  assert.ok(later, "it walks on");
  assert.ok(Math.abs(speedOf(later) - 400 * 0.4) < 3, `at the new speed, got ${speedOf(later)}`);
});

test("the guard walks with the stops of its alert level: switched off for the level, it never stops (the others do)", async () => {
  const legs = async setup => {
    world = buildWorld({ move: 3, speedBasis: "foundry" });
    globalThis.canvas.scene = world.scene;
    world.patrol.profiles.diligent.stopChance = 100;
    world.patrol.stops.minSec = 1000;
    world.patrol.stops.maxSec = 1000;
    setup(world);
    director.restartDirector();
    await run(200);
    return world.updates.length;
  };
  const stopping = await legs(() => {});
  const walking = await legs(w => { w.patrol.profiles.diligent.stops = { enabled: false }; });
  assert.ok(stopping <= 3, `it stops after a leg (${stopping} moves)`);
  assert.ok(walking > stopping + 5, `without the stops it keeps walking (${walking} moves)`);
});

test("a change made while the guard walks (the list's slider, the tab, the route icon, the alert icon) is in its behaviour at once", async () => {
  world = buildWorld({ speedBasis: "foundry" });
  world.stopped = [];
  globalThis.canvas.scene = world.scene;
  await director.setPatrolSpeed(world.token, 0.05);
  director.restartDirector();
  await run(3);
  const speeds = () => {
    let at = { x: 500, y: 500 };
    return world.updates.filter(u => u.options.animation.duration > 0).map(({ changes, options }) => {
      const speed = Math.hypot(changes.x - at.x, changes.y - at.y) / options.animation.duration * 1000;
      at = { x: changes.x, y: changes.y };
      return speed;
    });
  };
  const before = speeds();
  assert.ok(before.length > 0, "it walks");
  await director.setPatrolSpeed(world.token, 0.4);
  await run(12);
  const after = speeds();
  assert.ok(world.updates.some(u => u.options.animation.duration === 0), "the old walk was cut");
  assert.ok(after.at(-1) > before[0] * 4, `the new legs walk faster (${before[0]} -> ${after.at(-1)})`);
});

test("a trap region that covers the guard: only a known pit holds it still; one it does not know, or a passable one it knows, does not (the unknown one goes off by its own rules)", async () => {
  const savedFrom = globalThis.fromUuidSync;
  const walked = async system => {
    world = buildWorld();
    world.stopped = [];
    globalThis.canvas.scene = world.scene;
    world.token.actor.uuid = "Actor.guard";
    const trapActor = { system, getFlag: () => undefined };
    globalThis.fromUuidSync = () => ({ actor: trapActor });
    world.scene.regions = [{ getFlag: (scope, key) => (key === "trapToken" ? "Scene.s.Token.trap" : undefined), testPoint: () => true }];
    const users = { gm1: { id: "gm1", isGM: true } };
    globalThis.game.users.get = id => users[id];
    director.restartDirector();
    await run(12);
    director.stopDirector();
    return world.updates.length;
  };
  try {
    assert.equal(await walked({ passable: false, knownBy: ["Actor.guard"] }), 0, "a pit with spikes the guard knows: no way out of it");
    assert.equal(await walked({ passable: false, knownBy: ["User.gm1"] }), 0, "known because the GM is on the list");
    assert.ok(await walked({ passable: true, knownBy: ["Actor.guard"] }) > 0, "a known trap that can be passed: it walks");
    assert.ok(await walked({ passable: false, knownBy: [] }) > 0, "an unknown pit: it walks into it, the trap does the rest");
  } finally {
    globalThis.fromUuidSync = savedFrom;
  }
});

test("a prone guard stands where it is until it stands up, then patrols again", async () => {
  director.restartDirector();
  await run(4);
  assert.ok(world.updates.length > 0, "the guard walks");
  world.token.actor.statuses = new Set(["prone"]);
  await run(2);
  const lying = world.updates.length;
  await run(40);
  assert.equal(world.updates.length, lying, "no move while it is prone (the one cut where it stood came first)");
  assert.equal(world.flags.patrol.active, true, "its patrol stays switched on");
  world.token.actor.statuses = new Set();
  await run(20);
  assert.ok(world.updates.length > lying, "it walks again once it stands");
});

test("a guard that is asleep, unconscious or dead cannot patrol any more: its patrol is switched off and stays off", async () => {
  for (const status of ["sleeping", "unconscious", "dead"]) {
    world = buildWorld();
    globalThis.canvas.scene = world.scene;
    director.restartDirector();
    await run(4);
    world.token.actor.statuses = new Set([status]);
    await run(2);
    assert.equal(world.flags.patrol.active, false, `${status}: switched off`);
    const moves = world.updates.length;
    world.token.actor.statuses = new Set();
    await run(40);
    assert.equal(world.updates.length, moves, `${status}: it does not patrol again by itself`);
    director.stopDirector();
  }
});
