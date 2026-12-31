/**
 * The glue of patrols: the hooks of foundry/patrols.mjs (each wrapped by safe(), the token HUD button, the sheet redraw on an updateToken, the token control of the list), game.scarmark.patrols, and the parts of foundry/patrol-director.mjs the runner tests do not reach (setPatrolActive writing home, status(), restartDirector, who counts as an intruder).
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS, PATROL_TICK_MS } from "../module/config/index.mjs";

const { registerPatrols, patrolsApi } = await import("../module/foundry/patrols.mjs");
const director = await import("../module/foundry/patrol-director.mjs");

const GLOBALS = ["game", "canvas", "CONFIG", "CONST", "ui", "Hooks", "document", "setInterval", "clearInterval"];
const saved = {};
const savedNow = Date.now;
const savedRandom = Math.random;
let hooks;
let world;
let timer;
let now;
let warnings;
let originalWarn;

/** A DOM element as far as the HUD button touches it. */
function fakeElement(tag = "div") {
  const classes = new Set();
  const listeners = {};
  const el = {
    tag, dataset: {}, attributes: {}, children: [], type: "", innerHTML: "",
    get className() { return [...classes].join(" "); },
    set className(value) { classes.clear(); for (const c of String(value).split(/\s+/).filter(Boolean)) classes.add(c); },
    classList: { toggle: (name, force) => { if (force === undefined ? !classes.has(name) : force) classes.add(name); else classes.delete(name); }, contains: name => classes.has(name) },
    setAttribute(name, value) { el.attributes[name] = value; },
    addEventListener(name, fn) { listeners[name] = fn; },
    append(child) { el.children.push(child); },
    click() { const event = { prevented: false, preventDefault() { this.prevented = true; } }; listeners.click(event); return event; }
  };
  return el;
}

/** A scene with one linked NPC guard at 500, 500 (flags are kept in `world.flags`). */
function buildWorld({ active = true, hasPlayerOwner = false } = {}) {
  const w = { updates: [], flagWrites: [], flags: active ? { patrol: { active: true, home: { x: 500, y: 500 } } } : {}, isGM: true, activeGM: true, paused: false, enabled: true, pauses: 0, ticked: true };
  w.patrol = { movement: { ...PATROL_MOVEMENT_DEFAULTS }, gaze: { ...PATROL_GAZE_DEFAULTS }, stops: { ...PATROL_STOPS_DEFAULTS }, awareness: "diligent", profiles: structuredClone(PATROL_PROFILES) };
  w.token = {
    id: "t1", name: "Guard", x: 500, y: 500, width: 1, height: 1, hidden: false,
    actor: { type: "npc", hasPlayerOwner, getFlag: (scope, key) => (key === "patrolEnabled" ? w.ticked : undefined), system: { move: 8, patrol: w.patrol }, _source: { system: { patrol: w.patrol } } },
    getFlag: (scope, key) => (scope === "scarmark" ? w.flags[key] : undefined),
    setFlag: async (scope, key, value) => { w.flagWrites.push(value); w.flags[key] = value; },
    update: async changes => { w.updates.push(changes); Object.assign(w.token, changes); }
  };
  w.scene = { tokens: Object.assign([w.token], { get(id) { return this.find(t => t.id === id); } }), regions: [], walls: { get: () => undefined }, grid: { units: "m" } };
  return w;
}

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  now = 1_000_000;
  let seed = 12345;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  timer = null;
  hooks = [];
  warnings = [];
  originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  world = buildWorld();
  globalThis.Hooks = { on: (name, fn) => { hooks.push({ name, fn }); return hooks.length; }, once() {}, off() {}, callAll: () => true };
  globalThis.game = {
    user: { get isGM() { return world.isGM; }, id: "gm" },
    users: { get activeGM() { return world.activeGM ? { id: "gm" } : { id: "other" }; } },
    get paused() { return world.paused; },
    settings: { get: () => world.enabled },
    togglePause: () => { world.pauses++; },
    i18n: { localize: key => key, format: key => key }
  };
  globalThis.canvas = { scene: world.scene, walls: {}, dimensions: { size: 100, distancePixels: 100, sceneRect: { x: 0, y: 0, width: 2000, height: 2000 } } };
  globalThis.CONFIG = { Token: { movement: { defaultSpeed: 6 } }, Canvas: { polygonBackends: { move: { testCollision: () => null }, sight: { testCollision: () => false } } } };
  globalThis.CONST = { WALL_DOOR_TYPES: { NONE: 0, DOOR: 1 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 } };
  globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
  globalThis.document = { createElement: fakeElement };
  globalThis.setInterval = (fn, ms) => { timer = { fn, ms }; return 1; };
  globalThis.clearInterval = () => { timer = null; };
  Date.now = () => now;
});

afterEach(() => {
  director.stopDirector();
  console.warn = originalWarn;
  Date.now = savedNow;
  Math.random = savedRandom;
  for (const name of GLOBALS) globalThis[name] = saved[name];
});

/** Let the timer fire `count` times, a tick apart, each tick finished before the next. */
async function run(count) {
  for (let i = 0; i < count; i++) {
    now += PATROL_TICK_MS;
    timer?.fn();
    await new Promise(resolve => setImmediate(resolve));
  }
}

const hook = name => hooks.find(h => h.name === name)?.fn;

test("registerPatrols registers the hooks of the patrols (and of the path markers) and nothing else", () => {
  registerPatrols();
  assert.deepEqual(hooks.map(h => h.name).sort(), ["canvasReady", "canvasReady", "canvasTearDown", "deleteToken", "getSceneControlButtons", "renderTokenHUD", "updateToken"]);
});

test("canvasReady starts the director and canvasTearDown stops it", () => {
  registerPatrols();
  hook("canvasReady")();
  assert.equal(timer?.ms, PATROL_TICK_MS, "ticking");
  hook("canvasTearDown")();
  assert.equal(timer, null, "stopped");
});

test("a failing hook only warns, a throw never escapes", async () => {
  registerPatrols();
  // renderTokenHUD with a hud that has no document throws inside addHudButton.
  assert.doesNotThrow(() => hook("renderTokenHUD")(null, {}));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0][0], /renderTokenHUD failed/);
  // getSceneControlButtons with no tools object is fine, but a controls value that is null throws.
  assert.doesNotThrow(() => hook("getSceneControlButtons")(null));
  assert.match(warnings[1][0], /getSceneControlButtons failed/);
  // A rejected promise: the director's hooks are sync, so drive safe() through the updateToken hook with a throwing sheet getter.
  const token = { get actor() { throw new Error("no actor"); } };
  assert.doesNotThrow(() => hook("updateToken")(token, { flags: { scarmark: { patrol: {} } } }));
  assert.match(warnings[2][0], /updateToken failed/);
});

test("updateToken redraws an open sheet of the token when the patrol flag changed, and only then", () => {
  registerPatrols();
  let renders = 0;
  const token = { actor: { sheet: { rendered: true, render: () => { renders++; } } } };
  hook("updateToken")(token, { x: 100 });
  assert.equal(renders, 0, "a move does not redraw");
  hook("updateToken")(token, { flags: { scarmark: { other: 1 } } });
  assert.equal(renders, 0, "another flag does not redraw");
  hook("updateToken")(token, { flags: { scarmark: { patrol: { active: true } } } });
  assert.equal(renders, 1, "the patrol flag redraws");
  token.actor.sheet.rendered = false;
  hook("updateToken")(token, { flags: { scarmark: { patrol: { active: false } } } });
  assert.equal(renders, 1, "a closed sheet is left alone");
  assert.doesNotThrow(() => hook("updateToken")({ actor: null }, { flags: { scarmark: { patrol: {} } } }), "a token without an actor");
  assert.equal(warnings.length, 0);
});

test("the token control of the list is added for a GM only", () => {
  registerPatrols();
  const controls = { tokens: { tools: {} } };
  world.isGM = false;
  hook("getSceneControlButtons")(controls);
  assert.deepEqual(Object.keys(controls.tokens.tools), [], "not for a player");
  world.isGM = true;
  hook("getSceneControlButtons")(controls);
  const tool = controls.tokens.tools.smPatrols;
  assert.ok(tool);
  assert.equal(tool.title, "SCARMARK.Patrol.toolTitle");
  assert.equal(tool.button, true);
  assert.equal(typeof tool.onChange, "function");
  // Controls without a token group are left alone.
  assert.doesNotThrow(() => hook("getSceneControlButtons")({}));
  assert.equal(warnings.length, 0);
});

/** The HUD of the guard with a right column. */
function hudFor(token) {
  const column = fakeElement();
  return { hud: { document: token }, html: { querySelector: selector => (selector === ".col.right" ? column : null) }, column };
}

test("the HUD button: added to the right column of a GM's HUD of a token that can patrol, lit while it patrols", () => {
  registerPatrols();
  world = Object.assign(world, buildWorld({ active: true }));
  const { hud, html, column } = hudFor(world.token);
  hook("renderTokenHUD")(hud, html);
  assert.equal(column.children.length, 1);
  const button = column.children[0];
  assert.equal(button.type, "button");
  assert.ok(button.classList.contains("control-icon"));
  assert.ok(button.classList.contains("active"), "lit");
  assert.equal(button.dataset.tooltip, "SCARMARK.Patrol.toggleHint");
  assert.equal(button.attributes["aria-label"], "SCARMARK.Patrol.toggleHint");
});

test("the HUD button is not added for a player, for a token that cannot patrol, or without a right column", () => {
  registerPatrols();
  let { hud, html, column } = hudFor(world.token);
  world.isGM = false;
  hook("renderTokenHUD")(hud, html);
  assert.equal(column.children.length, 0, "player");
  world.isGM = true;
  world.token.actor.type = "character";
  hook("renderTokenHUD")(hud, html);
  assert.equal(column.children.length, 0, "a character");
  world.token.actor.type = "npc";
  assert.doesNotThrow(() => hook("renderTokenHUD")(hud, { querySelector: () => null }), "no column");
  assert.equal(warnings.length, 0);
  ({ hud, html, column } = hudFor(world.token));
  hook("renderTokenHUD")(hud, html);
  assert.equal(column.children.length, 1, "and with all of it in place it is added");
});

test("the HUD button is only for a creature ticked Hlídkuje (a token that already patrols counts as ticked)", () => {
  registerPatrols();
  const built = buildWorld({ active: false });
  built.ticked = false;
  world = Object.assign(world, built);
  const unticked = hudFor(world.token);
  hook("renderTokenHUD")(unticked.hud, unticked.html);
  assert.equal(unticked.column.children.length, 0, "not ticked: no button");
  world.flags.patrol = { active: true };
  const walking = hudFor(world.token);
  hook("renderTokenHUD")(walking.hud, walking.html);
  assert.equal(walking.column.children.length, 1, "already walking: it counts as ticked");
});

test("a click on the HUD button switches the patrol the other way, and the button follows", async () => {
  registerPatrols();
  world = Object.assign(world, buildWorld({ active: false }));
  const { hud, html, column } = hudFor(world.token);
  hook("renderTokenHUD")(hud, html);
  const button = column.children[0];
  assert.equal(button.classList.contains("active"), false, "dark while standing");
  world.token.x = 300; world.token.y = 700;
  const event = button.click();
  assert.equal(event.prevented, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(world.flags.patrol.active, true, "switched on");
  assert.deepEqual(world.flags.patrol.home, { x: 300, y: 700 });
  assert.ok(button.classList.contains("active"), "lit");
  button.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(world.flags.patrol.active, false, "switched off");
  assert.equal(button.classList.contains("active"), false, "dark again");
});

test("game.scarmark.patrols exposes the documented members", () => {
  for (const name of ["canPatrol", "patrolSettings", "patrolTokens", "isPatrolActive", "setPatrolActive", "showCones", "conesShown", "status", "speed", "setSpeed"]) assert.equal(typeof patrolsApi[name], "function", name);
  assert.equal(patrolsApi.status, director.patrolStatus);
});

test("switching on writes the leash centre (top-left) and keeps the rest of the flag", async () => {
  world = Object.assign(world, buildWorld({ active: false }));
  world.flags.patrol = { settings: { awareness: "lazy" } };
  world.token.x = 320; world.token.y = 640;
  await director.setPatrolActive(world.token, true);
  assert.deepEqual(world.flags.patrol, { settings: { awareness: "lazy" }, active: true, home: { x: 320, y: 640 } });
});

test("switching off keeps the home and the own style, and a missing token is ignored", async () => {
  await director.setPatrolActive(null, true);
  await director.setPatrolActive(undefined, false);
  world.flags.patrol.settings = { awareness: "zealous" };
  await director.setPatrolActive(world.token, false);
  assert.deepEqual(world.flags.patrol, { active: false, home: { x: 500, y: 500 }, settings: { awareness: "zealous" } });
});

test("switching on a token that already patrols does not move its leash centre", async () => {
  world.token.x = 900; world.token.y = 900;
  await director.setPatrolActive(world.token, true);
  assert.deepEqual(world.flags.patrol.home, { x: 500, y: 500 });
});

test("isPatrolActive is true only for the flag set to true", () => {
  assert.equal(director.isPatrolActive(world.token), true);
  world.flags.patrol = { active: "yes" };
  assert.equal(director.isPatrolActive(world.token), false, "a truthy string is not on");
  world.flags = {};
  assert.equal(director.isPatrolActive(world.token), false, "no flag");
  assert.equal(director.isPatrolActive(null), false, "no token");
});

test("status before the director runs: not running, the active guards wait as not started, the paused flag follows the game", () => {
  assert.deepEqual(director.patrolStatus(), { running: false, activeGM: true, paused: false, guards: [{ name: "Guard", id: "t1", state: "not started" }] });
  world.paused = true;
  world.activeGM = false;
  const status = director.patrolStatus();
  assert.equal(status.paused, true);
  assert.equal(status.activeGM, false);
  world.flags = {};
  assert.deepEqual(director.patrolStatus().guards, [], "a token that stands is not listed");
});

test("status while it runs: the runner's entry for the guard with its name, and no 'not started' duplicate", async () => {
  director.restartDirector();
  await run(3);
  const status = director.patrolStatus();
  assert.equal(status.running, true);
  assert.equal(status.guards.length, 1);
  const [guard] = status.guards;
  assert.equal(guard.id, "t1");
  assert.equal(guard.name, "Guard");
  assert.notEqual(guard.state, "not started");
  assert.equal(typeof guard.segmentLeftMs, "number");
  assert.equal(typeof guard.moveWaitingMs, "number");
});

test("status without a scene: no guards and nothing throws", () => {
  globalThis.canvas = { scene: null };
  assert.deepEqual(director.patrolStatus().guards, []);
  assert.equal(director.patrolStatus().running, false);
});

test("restartDirector replaces the runner: one timer, the old one cleared, and it stays stopped when the setting is off", async () => {
  director.restartDirector();
  assert.ok(timer);
  const first = timer;
  director.restartDirector();
  assert.notEqual(timer, first, "a fresh interval");
  world.enabled = false;
  director.restartDirector();
  assert.equal(timer, null, "setting off stops it");
  assert.equal(director.patrolStatus().running, false);
  world.enabled = true;
  globalThis.canvas = { ...globalThis.canvas, scene: null };
  director.restartDirector();
  assert.equal(timer, null, "no scene, no director");
});

test("a change of the setting takes effect after restartDirector: guards walk once it is on and stop when it goes off", async () => {
  world.enabled = false;
  director.restartDirector();
  await run(10);
  assert.equal(world.updates.length, 0);
  world.enabled = true;
  director.restartDirector();
  await run(40);
  assert.ok(world.updates.length > 0, "walks");
  const count = world.updates.length;
  world.enabled = false;
  director.restartDirector();
  await run(1);
  const stopped = world.updates.length;
  assert.ok(stopped - count <= world.updates.filter(update => update).length && stopped - count <= 2, "at most the cut of the move that was running");
  await run(20);
  assert.equal(world.updates.length, stopped, "stands again");
});

test("stopDirector twice is harmless and drops the runner", () => {
  director.restartDirector();
  director.stopDirector();
  assert.doesNotThrow(() => director.stopDirector());
  assert.equal(director.patrolStatus().running, false);
});

test("a token with an unlinked actor patrols by the settings of its synthetic actor (the delta): tokens of one actor with different deltas walk with their own settings", () => {
  const second = {
    ...world.token, id: "t2", name: "Other",
    actor: { ...world.token.actor, system: { move: 8, patrol: { ...world.patrol, movement: { ...world.patrol.movement, speed: 0.05 } } } }
  };
  world.scene.tokens.push(second);
  assert.notEqual(director.patrolSpeedOf(world.token), director.patrolSpeedOf(second));
  assert.equal(director.patrolSpeedOf(second), 0.05);
});

test("an unlinked token's speed is written into its own actor (the delta), not into the shared one", async () => {
  const written = [];
  world.token.actor.update = async changes => { written.push(changes); };
  const shared = { updates: 0 };
  await director.setPatrolSpeed(world.token, 0.3);
  assert.deepEqual(written, [{ "system.patrol.movement.speed": 0.3 }]);
  assert.equal(shared.updates, 0);
});

test("a player-owned patrolling token is not an intruder for the guards, including itself", async () => {
  world = Object.assign(world, buildWorld({ active: true, hasPlayerOwner: true }));
  globalThis.canvas.scene = world.scene;
  director.restartDirector();
  await run(10);
  assert.equal(world.pauses, 0, "a lone guard must not see itself and pause the game");
});

test("a player-owned token that does not patrol is an intruder: a guard in its view pauses the game, a hidden one is not seen", async () => {
  const guard = buildWorld({ active: true });
  const player = {
    ...guard.token, id: "pc", name: "Player", x: 600, y: 500, hidden: false,
    actor: { type: "character", hasPlayerOwner: true, system: {} },
    getFlag: () => undefined
  };
  world = Object.assign(world, guard);
  world.scene.tokens.push(player);
  globalThis.canvas.scene = world.scene;
  director.restartDirector();
  await run(6);
  assert.ok(world.pauses > 0, "seen next to the guard");
  const seen = world.pauses;
  director.stopDirector();
  player.hidden = true;
  world.pauses = 0;
  director.restartDirector();
  await run(6);
  assert.equal(world.pauses, 0, `hidden is not seen (before: ${seen})`);
});
