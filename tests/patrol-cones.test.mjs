/**
 * The GM-only cone drawing of the patrols (helpers/patrol-cones.mjs) against a fake PIXI.Graphics: when it draws and when not, the sector and full-circle geometry, the colours, clearing on hide, and cleanup.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { showCones, conesShown, drawCones, cleanupCones } = await import("../module/helpers/patrol-cones.mjs");

const GLOBALS = ["game", "canvas", "PIXI"];
const saved = {};
let graphics;
let children;

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  graphics = [];
  children = [];
  globalThis.PIXI = {
    Graphics: class {
      constructor() { this.calls = []; this.destroyed = false; graphics.push(this); }
      clear() { this.calls.push(["clear"]); }
      beginFill(...a) { this.calls.push(["beginFill", ...a]); }
      moveTo(...a) { this.calls.push(["moveTo", ...a]); }
      arc(...a) { this.calls.push(["arc", ...a]); }
      lineTo(...a) { this.calls.push(["lineTo", ...a]); }
      endFill() { this.calls.push(["endFill"]); }
      destroy() { this.destroyed = true; }
    }
  };
  globalThis.game = { user: { isGM: true } };
  globalThis.canvas = { scene: {}, interface: { addChild: child => children.push(child) } };
});

afterEach(() => {
  cleanupCones();
  for (const name of GLOBALS) globalThis[name] = saved[name];
});

const cone = (overrides = {}) => ({ origin: { x: 100, y: 200 }, gazeAngle: 90, activeCone: { angle: 60, range: 300 }, passiveCone: { angle: 180, range: 600 }, ...overrides });
const names = g => g.calls.map(c => c[0]);

test("cones start hidden, and showCones switches the state", () => {
  assert.equal(conesShown(), false);
  showCones(true);
  assert.equal(conesShown(), true);
  showCones(false);
  assert.equal(conesShown(), false);
});

test("nothing is drawn while the cones are hidden", () => {
  drawCones([cone()]);
  assert.equal(graphics.length, 0, "not even a layer is made");
});

test("nothing is drawn for a player or without a scene", () => {
  showCones(true);
  globalThis.game.user.isGM = false;
  drawCones([cone()]);
  globalThis.game.user.isGM = true;
  globalThis.canvas = { scene: null, interface: { addChild: () => {} } };
  drawCones([cone()]);
  globalThis.canvas = undefined;
  assert.doesNotThrow(() => drawCones([cone()]));
  assert.equal(graphics.length, 0);
});

test("a guard's cones go on one layer that is added to the interface once: the passive one first in green, the active one in red", () => {
  showCones(true);
  drawCones([cone()]);
  assert.equal(graphics.length, 1);
  assert.deepEqual(children, [graphics[0]]);
  assert.equal(graphics[0].eventMode, "none", "never takes the clicks");
  const fills = graphics[0].calls.filter(c => c[0] === "beginFill");
  assert.deepEqual(fills, [["beginFill", 0x00ff00, 0.15], ["beginFill", 0xff0000, 0.25]]);
  drawCones([cone()]);
  assert.equal(graphics.length, 1, "the layer is reused");
  assert.equal(children.length, 1);
  assert.equal(names(graphics[0]).filter(n => n === "clear").length, 2, "cleared before each draw");
});

test("a sector is centred on the gaze: from gaze - angle/2 to gaze + angle/2, in radians, from the origin", () => {
  showCones(true);
  drawCones([cone({ passiveCone: { angle: 0, range: 0 } })]);
  const arc = graphics[0].calls.find(c => c[0] === "arc");
  assert.equal(arc[1], 100);
  assert.equal(arc[2], 200);
  assert.equal(arc[3], 300);
  assert.ok(Math.abs(arc[4] - 60 * Math.PI / 180) < 1e-9);
  assert.ok(Math.abs(arc[5] - 120 * Math.PI / 180) < 1e-9);
  assert.deepEqual(graphics[0].calls.find(c => c[0] === "moveTo"), ["moveTo", 100, 200]);
  assert.deepEqual(names(graphics[0]), ["clear", "beginFill", "moveTo", "arc", "lineTo", "endFill"]);
});

test("a cone of 360 degrees or more is a full circle", () => {
  showCones(true);
  drawCones([cone({ activeCone: { angle: 0, range: 0 }, passiveCone: { angle: 360, range: 500 } })]);
  const arc = graphics[0].calls.find(c => c[0] === "arc");
  assert.deepEqual(arc, ["arc", 100, 200, 500, 0, Math.PI * 2]);
});

test("a cone with no angle or no range is skipped, and an empty list leaves a cleared layer", () => {
  showCones(true);
  drawCones([cone({ activeCone: { angle: 0, range: 300 }, passiveCone: { angle: 90, range: 0 } })]);
  assert.equal(graphics[0].calls.filter(c => c[0] === "beginFill").length, 0);
  drawCones([]);
  assert.equal(names(graphics[0]).at(-1), "clear");
  drawCones([cone(), cone({ origin: { x: 5, y: 6 } })]);
  assert.equal(graphics[0].calls.filter(c => c[0] === "beginFill").length, 4, "two guards, two cones each");
});

test("hiding the cones clears the layer; hiding before any drawing is harmless", () => {
  assert.doesNotThrow(() => showCones(false));
  showCones(true);
  drawCones([cone()]);
  showCones(false);
  assert.equal(names(graphics[0]).at(-1), "clear");
});

test("cleanup destroys the layer and hides the cones, and the next drawing makes a new layer", () => {
  showCones(true);
  drawCones([cone()]);
  cleanupCones();
  assert.equal(graphics[0].destroyed, true);
  assert.equal(conesShown(), false);
  assert.doesNotThrow(() => cleanupCones(), "twice is harmless");
  showCones(true);
  drawCones([cone()]);
  assert.equal(graphics.length, 2);
  assert.equal(children.length, 2);
});

test("a canvas without an interface layer still draws without failing", () => {
  globalThis.canvas = { scene: {} };
  showCones(true);
  assert.doesNotThrow(() => drawCones([cone()]));
  assert.equal(graphics.length, 1);
});
