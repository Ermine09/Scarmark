/**
 * The wiring of the Hlídkování tab and of the copy flow on the map (sheets/patrol-tab.mjs, helpers/patrol-path-markers.mjs), with a fake DOM and a fake canvas: the - and + buttons, the copy buttons, the path controls, a click on a token on the map, Escape.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { wireSteppers, wireCopyButtons, wirePathControls } = await import("../module/sheets/patrol-tab.mjs");
const { beginCopying, beginPlacingPoint, cleanupPathMarkers, setListOpener, setPathMarkersShown } = await import("../module/helpers/patrol-path-markers.mjs");
const { patrolSettingsOf } = await import("../module/rules/patrol-settings.mjs");
const { pathOf } = await import("../module/helpers/patrol-path.mjs");

/** An element: its dataset, its listeners, a value; `fire` calls a listener. */
function el({ dataset = {}, value = "", min = "", name = "" } = {}) {
  const listeners = {};
  let current = String(value);
  // Like a DOM field, `value` is always a string.
  return { dataset, get value() { return current; }, set value(v) { current = String(v); }, min, name, events: [], listeners, addEventListener: (type, fn) => { listeners[type] = fn; }, dispatchEvent(event) { this.events.push(event.type); return true; }, fire(type) { return listeners[type]?.({}); } };
}

/** A root that finds elements by selector. */
const root = (map) => ({ querySelectorAll: selector => map[selector] ?? [], querySelector: selector => (map[selector] ?? [])[0] ?? null });

test("the - and + buttons change the number by their step, never below its minimum, and announce the change", () => {
  const field = el({ value: 3, min: "0", name: "system.patrol.x" });
  const minus = el({ dataset: { stepFor: "system.patrol.x", step: "-2" } });
  const plus = el({ dataset: { stepFor: "system.patrol.x", step: "5" } });
  wireSteppers(root({ "[data-step-for]": [minus, plus], '[name="system.patrol.x"]': [field] }));
  plus.fire("click");
  assert.equal(field.value, "8");
  minus.fire("click");
  minus.fire("click");
  minus.fire("click");
  minus.fire("click");
  assert.equal(field.value, "0", "not below the minimum");
  assert.equal(field.events.length, 5, "every click is announced as a change, so the form saves it");
  field.value = "";
  plus.fire("click");
  assert.equal(field.value, "5", "an empty field counts as 0");
});

test("a stepper whose field is gone does nothing", () => {
  const button = el({ dataset: { stepFor: "gone", step: "1" } });
  wireSteppers(root({ "[data-step-for]": [button] }));
  assert.doesNotThrow(() => button.fire("click"));
});

/** The globals the map flow touches. */
const saved = {};
let view;
let win;
let tokens;
let notes;

beforeEach(() => {
  for (const name of ["canvas", "window", "ui", "game"]) saved[name] = globalThis[name];
  notes = [];
  const handlers = {};
  view = { style: { cursor: "" }, handlers, addEventListener: (type, fn) => { handlers[type] = fn; }, removeEventListener: type => { delete handlers[type]; } };
  win = { handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; }, removeEventListener(type) { delete this.handlers[type]; } };
  tokens = [
    { id: "src", visible: true, bounds: { contains: x => x < 100 }, document: { id: "src", name: "Source", actor: { type: "npc" } } },
    { id: "dst", visible: true, bounds: { contains: x => x >= 100 && x < 200 }, document: { id: "dst", name: "Target", actor: { type: "npc" } } },
    { id: "pc", visible: true, bounds: { contains: x => x >= 200 }, document: { id: "pc", name: "Hero", actor: { type: "character" } } }
  ];
  globalThis.canvas = { app: { canvas: view }, canvasCoordinatesFromClient: ({ x, y }) => ({ x, y }), tokens: { placeables: tokens }, scene: { tokens: [] } };
  globalThis.window = win;
  globalThis.ui = { notifications: { info: m => notes.push(["info", m]), warn: m => notes.push(["warn", m]), error() {} } };
  globalThis.game = { ...globalThis.game, i18n: { localize: k => k, format: (k, d) => `${k}:${JSON.stringify(d)}` } };
});

afterEach(() => {
  cleanupPathMarkers();
  for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
});

const click = (x, button = 0) => view.handlers.pointerdown({ button, clientX: x, clientY: 0, preventDefault() {}, stopImmediatePropagation() {} });

test("copying on the map: a click on a token that can patrol gives it the copy, a click on the source, a character or empty ground says no, Escape ends", async () => {
  const given = [];
  beginCopying({ id: "src", name: "Source" }, "SCARMARK.Patrol.Copy.what.movement", async target => { given.push(target.id); });
  assert.equal(view.style.cursor, "copy");
  assert.equal(notes[0][0], "info", "told what to do");
  click(150);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(given, ["dst"]);
  assert.match(notes.at(-1)[1], /Copy\.done/, "told it was done");
  click(150);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(given, ["dst", "dst"], "it goes on until Escape");
  const before = notes.length;
  click(50);
  click(250);
  click(900);
  assert.equal(given.length, 2, "not the source, not a character, not empty ground");
  assert.equal(notes.length, before + 3);
  assert.ok(notes.slice(before).every(n => n[0] === "warn"));
  click(150, 2);
  assert.equal(given.length, 2, "only the left button");
  win.handlers.keydown({ key: "Enter", stopPropagation() {} });
  assert.ok(view.handlers.pointerdown, "another key does not end it");
  win.handlers.keydown({ key: "Escape", stopPropagation() {} });
  assert.equal(view.handlers.pointerdown, undefined, "Escape ends it");
  assert.equal(view.style.cursor, "", "the cursor is back");
});

test("starting another copy or placing ends the one that is going on", () => {
  beginCopying({ id: "src", name: "S" }, "SCARMARK.Patrol.Copy.what.alert", async () => {});
  const first = view.handlers.pointerdown;
  beginPlacingPoint({ id: "src", name: "S" });
  assert.notEqual(view.handlers.pointerdown, first, "the first listener was taken off, a new one put on");
  assert.equal(view.style.cursor, "crosshair");
});

test("placing a location: one click adds it to the token's path and ends the placing", async () => {
  const flags = { patrol: {} };
  const token = { id: "src", name: "S", getFlag: (s, k) => flags[k], setFlag: async (s, k, v) => { flags[k] = v; } };
  beginPlacingPoint(token);
  click(42.4);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(pathOf(token).points, [{ x: 42, y: 0 }]);
  assert.equal(view.handlers.pointerdown, undefined, "ended by the click");
});

test("the copy buttons give the section of the settings shown to the token that is clicked", async () => {
  const button = el({ dataset: { copySection: "movement" } });
  const settings = patrolSettingsOf({ movement: { speed: 0.33 } }, null);
  wireCopyButtons(root({ "[data-copy-section]": [button] }), { id: "src", name: "Source" }, () => settings);
  button.fire("click");
  assert.equal(view.style.cursor, "copy");
  assert.match(notes[0][1], /Copy\.hint/);
  assert.match(notes[0][1], /Copy\.what\.movement/);
});

test("the path controls write the token's flag: the mode, the loop and the diameter; a sheet without a token writes nothing", async () => {
  const flags = { patrol: { path: { points: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }] } } };
  const token = { id: "src", name: "S", getFlag: (s, k) => flags[k], setFlag: async (s, k, v) => { flags[k] = v; } };
  const mode = el({ value: "random" });
  const loop = el({ value: "random" });
  const diameter = el({ value: "9" });
  const remove = el({ dataset: { pathRemove: "0" } });
  const map = { "[data-path-mode]": [mode], "[data-path-loop]": [loop], "[data-path-diameter]": [diameter], "[data-path-remove]": [remove], "[data-path-add]": [], "[data-path-copy]": [] };
  wirePathControls(root(map), token);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  mode.fire("click"); await settle();
  loop.fire("click"); await settle();
  diameter.fire("change"); await settle();
  assert.deepEqual([pathOf(token).random, pathOf(token).loop, pathOf(token).diameter], [true, "random", 9]);
  remove.fire("click"); await settle();
  assert.equal(pathOf(token).points.length, 2);
  const before = JSON.stringify(flags);
  wirePathControls(root(map), null);
  mode.fire("click"); loop.fire("click"); diameter.fire("change"); remove.fire("click"); await settle();
  assert.equal(JSON.stringify(flags), before, "no token: nothing written");
});

test("placing a location or copying a path opens the list of patrols first, so the routes are in view; closing the list ends the placing", () => {
  let opened = 0;
  setListOpener(() => { opened++; });
  beginPlacingPoint({ id: "src", name: "S" });
  assert.equal(opened, 1);
  assert.ok(view.handlers.pointerdown, "placing");
  setPathMarkersShown(true);
  setPathMarkersShown(false);
  assert.equal(view.handlers.pointerdown, undefined, "the list closed: the placing ended");
  setListOpener(null);
});
