/**
 * The window of the list of guards (sheets/patrol-list.mjs) beyond its rows: reuse of an open window, the hooks it registers and removes on close, which changes redraw it, the right click that opens a token's style, the speed sliders, panning, the sheet tab and the cones switch.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { ApplicationV2 } = globalThis.foundry.applications.api;
const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
const { conesShown, showCones } = await import("../module/foundry/patrol-director.mjs");

const GLOBALS = ["game", "canvas", "Hooks", "ui"];
const PROTO = ["render", "bringToFront", "_onFirstRender", "_onRender", "_onClose", "rendered", "element"];
const saved = {};
const savedProto = {};
let renders;
let fronts;
let hooks;
let listeners;
let tokens;
let errors;
let originalConsoleError;
let opened;

/** A token the list reads; its actor records what is written into it. */
function token(id, { x = 100, y = 100, flags = {} } = {}) {
  const t = {
    id, name: id, uuid: `Scene.s.Token.${id}`, x, y, width: 2, height: 1, texture: { src: "t.png" }, flags,
    actor: { type: "npc", img: "a.png", getFlag: (scope, key) => (key === "patrolEnabled" ? true : undefined), system: {}, _source: { system: {} }, written: [], update: async function (changes) { this.written.push(changes); } },
    getFlag: (scope, key) => flags[key],
    setFlag: async (scope, key, value) => { flags[key] = value; },
    update: async () => {}
  };
  return t;
}

/** A window opened through the export; the render call hands back the instance. */
function openWindow() {
  openPatrolList();
  return renders.at(-1);
}

/** Close the open window the way Foundry does (so the module forgets it). */
function close(win) {
  if (win) win._onClose({});
}

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  for (const name of PROTO) savedProto[name] = Object.getOwnPropertyDescriptor(ApplicationV2.prototype, name);
  renders = [];
  fronts = 0;
  hooks = [];
  listeners = {};
  errors = [];
  opened = [];
  originalConsoleError = console.error;
  console.error = () => {};
  tokens = [token("a"), token("b")];
  globalThis.canvas = { scene: { tokens: Object.assign([...tokens], { get(id) { return this.find(t => t.id === id); } }) }, dimensions: { size: 100 }, animatePan: async options => { opened.push(options); } };
  globalThis.game = { user: { isGM: true }, i18n: { localize: key => key, format: key => key } };
  globalThis.ui = { notifications: { error: message => errors.push(message), info() {}, warn() {} } };
  globalThis.Hooks = {
    on: (name, fn) => { hooks.push({ name, fn, off: false }); return hooks.length; },
    off: (name, id) => { hooks[id - 1].off = true; },
    once() {}, callAll: () => true
  };
  Object.assign(ApplicationV2.prototype, {
    rendered: false,
    render: function () { renders.push(this); return Promise.resolve(this); },
    bringToFront: () => { fronts++; },
    _onFirstRender() {},
    _onRender() {},
    _onClose() {}
  });
  ApplicationV2.prototype.element = { addEventListener: (name, fn) => { listeners[name] = fn; }, querySelectorAll: () => [] };
});

afterEach(() => {
  console.error = originalConsoleError;
  for (const name of GLOBALS) globalThis[name] = saved[name];
  for (const name of PROTO) {
    if (savedProto[name]) Object.defineProperty(ApplicationV2.prototype, name, savedProto[name]);
    else delete ApplicationV2.prototype[name];
  }
  showCones(false);
});

const hooksOf = name => hooks.filter(h => h.name === name);
const fire = (name, ...args) => { for (const h of hooksOf(name)) if (!h.off) h.fn(...args); };

test("a second call while the window is open brings it to the front instead of opening another", () => {
  const first = openWindow();
  first.rendered = true;
  openPatrolList();
  assert.equal(renders.length, 1, "no second window");
  assert.equal(fronts, 1);
  close(first);
});

test("a fast double call, before the first render finished, opens only one window", () => {
  const first = openWindow();
  openPatrolList();
  assert.equal(renders.length, 1, "one window");
  close(first);
});

test("after the window is closed a new call opens a fresh one", () => {
  const first = openWindow();
  first.rendered = true;
  close(first);
  openPatrolList();
  assert.equal(renders.length, 2);
  assert.notEqual(renders[1], first);
  close(renders[1]);
});

test("the window renders with force, and registers its hooks on the first render", () => {
  const win = openWindow();
  assert.equal(win.constructor.name, "PatrolListWindow");
  win._onFirstRender({}, {});
  assert.deepEqual(hooks.map(h => h.name).sort(), ["canvasReady", "createToken", "deleteToken", "updateActor", "updateToken"]);
  close(win);
});

test("closing removes every hook it registered and forgets the window", () => {
  const win = openWindow();
  win._onFirstRender({}, {});
  win.rendered = true;
  close(win);
  assert.ok(hooks.length === 5 && hooks.every(h => h.off), "all five hooks off");
  const before = renders.length;
  openPatrolList();
  assert.equal(renders.length, before + 1, "a new window, not a reuse of the closed one");
  close(renders.at(-1));
});

test("tokens created, deleted or a new scene redraw the open window; nothing redraws it before it is rendered", () => {
  const win = openWindow();
  win._onFirstRender({}, {});
  const before = renders.length;
  fire("createToken", {});
  assert.equal(renders.length, before, "not rendered yet");
  win.rendered = true;
  for (const name of ["createToken", "deleteToken", "canvasReady"]) fire(name, {});
  assert.equal(renders.length, before + 3);
  close(win);
});

test("a token update redraws only for a change the list shows", () => {
  const win = openWindow();
  win._onFirstRender({}, {});
  win.rendered = true;
  const before = renders.length;
  fire("updateToken", {}, { x: 300, y: 300 });
  assert.equal(renders.length, before, "a move of a patrolling token");
  fire("updateToken", {}, { flags: { scarmark: { other: 1 } } });
  assert.equal(renders.length, before, "another flag");
  for (const changes of [{ name: "N" }, { texture: { src: "x.png" } }, { flags: { scarmark: { patrol: { active: true } } } }, { delta: { system: { patrol: { movement: { speed: 0.1 } } } } }]) fire("updateToken", {}, changes);
  assert.equal(renders.length, before + 4, "name, picture, the patrol flag and the delta of an unlinked actor");
  close(win);
});

test("an actor update redraws only when its patrol style changed (the speed slider shows it)", () => {
  const win = openWindow();
  win._onFirstRender({}, {});
  win.rendered = true;
  const before = renders.length;
  fire("updateActor", {}, { name: "x" });
  fire("updateActor", {}, { system: { hp: 1 } });
  assert.equal(renders.length, before);
  fire("updateActor", {}, { system: { patrol: { movement: { speed: 0.2 } } } });
  assert.equal(renders.length, before + 1);
  close(win);
});

test("a right click on a row opens the style of that token, a right click elsewhere does nothing", () => {
  const win = openWindow();
  win._onFirstRender({}, {});
  const before = renders.length;
  let prevented = false;
  const onRow = { closest: () => ({ dataset: { tokenId: "b" } }) };
  listeners.contextmenu({ target: onRow, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(renders.length, before + 1, "the editor window was rendered");
  assert.equal(renders.at(-1).constructor.name, "PatrolTokenEditor");
  assert.equal(renders.at(-1).token.id, "b");
  prevented = false;
  listeners.contextmenu({ target: { closest: () => null }, preventDefault: () => { prevented = true; } });
  listeners.contextmenu({ target: { closest: () => ({ dataset: { tokenId: "gone" } }) }, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false, "no row or a token that is not on the scene");
  assert.equal(renders.length, before + 1);
  close(renders.at(-1));
  close(win);
});

/** A speed slider of a row. */
function slider(tokenId, value) {
  const handlers = {};
  return { title: "Speed: 0.2", value: String(value), closest: () => ({ dataset: { tokenId } }), addEventListener: (name, fn) => { handlers[name] = fn; }, fire: name => handlers[name]?.() };
}

test("a speed slider shows its value while dragged and writes it when let go (into the actor's style of a token with none of its own)", async () => {
  const win = openWindow();
  const input = slider("a", 0.3);
  win.element = { addEventListener() {}, querySelectorAll: selector => (selector === "[data-patrol-speed]" ? [input] : []) };
  win._onRender({}, {});
  input.fire("input");
  assert.ok(input.title.startsWith("Speed: "), "the hint stays, the value follows");
  assert.notEqual(input.title, "Speed: 0.2");
  assert.equal(tokens[0].actor.written.length, 0, "dragging writes nothing");
  input.fire("change");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tokens[0].actor.written.length, 1);
  assert.equal(tokens[0].actor.written[0]["system.patrol"].movement.speed, 0.3);
  close(win);
});

test("a speed slider of a token that is not on the scene writes nothing, and a failed write is shown and logged", async () => {
  const win = openWindow();
  const ghost = slider("gone", 0.3);
  const failing = slider("b", 0.3);
  tokens[1].actor.update = async () => { throw new Error("boom"); };
  win.element = { addEventListener() {}, querySelectorAll: selector => (selector === "[data-patrol-speed]" ? [ghost, failing] : []) };
  win._onRender({}, {});
  ghost.fire("change");
  failing.fire("change");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ["SCARMARK.Patrol.listFailed"]);
  close(win);
});

test("a click on a name pans to the middle of the token, and a token that is gone is ignored", async () => {
  const win = openWindow();
  const { panTo } = win.constructor.DEFAULT_OPTIONS.actions;
  await panTo.call(win, {}, { closest: () => ({ dataset: { tokenId: "a" } }) });
  assert.deepEqual(opened, [{ x: 100 + 2 * 100 / 2, y: 100 + 1 * 100 / 2, duration: 250 }]);
  await panTo.call(win, {}, { closest: () => ({ dataset: { tokenId: "gone" } }) });
  assert.equal(opened.length, 1);
  close(win);
});

test("the card opens the actor's sheet on its patrol tab, a token that is gone does nothing", async () => {
  const win = openWindow();
  const sheetCalls = [];
  tokens[0].actor.sheet = { tabGroups: {}, rendered: false, render: async options => { sheetCalls.push(options); } };
  const { openTab } = win.constructor.DEFAULT_OPTIONS.actions;
  await openTab.call(win, {}, { closest: () => ({ dataset: { tokenId: "a" } }) });
  assert.equal(tokens[0].actor.sheet.tabGroups.primary, "patrol");
  assert.deepEqual(sheetCalls, [{ force: true }]);
  await openTab.call(win, {}, { closest: () => ({ dataset: { tokenId: "gone" } }) });
  assert.equal(sheetCalls.length, 1);
  close(win);
});

test("the eye in the header shows and hides the cones and redraws the window", () => {
  const win = openWindow();
  const { toggleCones } = win.constructor.DEFAULT_OPTIONS.actions;
  const before = renders.length;
  assert.equal(conesShown(), false);
  toggleCones.call(win, {}, {});
  assert.equal(conesShown(), true);
  toggleCones.call(win, {}, {});
  assert.equal(conesShown(), false);
  assert.equal(renders.length, before + 2);
  close(win);
});

test("the context of the window reads the cones state and has no rows without a scene", async () => {
  const win = openWindow();
  showCones(true);
  assert.equal((await win._prepareContext()).conesShown, true);
  globalThis.canvas.scene = null;
  assert.deepEqual((await win._prepareContext()).rows, []);
  close(win);
});

test("the roster ticks are bound on every render, not only the first", () => {
  const win = openWindow();
  const bound = [];
  const input = () => ({ checked: true, closest: () => ({ dataset: { tokenId: "a" } }), addEventListener: (name, fn) => bound.push([name, fn]) });
  ApplicationV2.prototype.element = { addEventListener() {}, querySelectorAll: selector => (selector === "[data-patrol-enable]" ? [input()] : []) };
  win._onRender({}, {});
  win._onRender({}, {});
  assert.equal(bound.filter(([name]) => name === "change").length, 2, "each render binds the fresh checkboxes");
  close(win);
});
