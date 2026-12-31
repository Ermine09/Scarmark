/**
 * The list of the guards (sheets/patrol-list.mjs): what its rows show and what a click on a row's icons does, with the window's own action handlers called as Foundry calls them (`handler.call(window, event, target)`).
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { ApplicationV2 } = globalThis.foundry.applications.api;
const savedRender = ApplicationV2.prototype.render;
const savedGlobals = {};
let shown;
let tokens;

/** A token document as the list reads it. */
function token(id, actorType = "npc") {
  const flags = {};
  const doc = {
    id, name: id, uuid: `Scene.s.Token.${id}`, x: 100, y: 100, width: 1, height: 1, texture: { src: "t.png" },
    actor: { type: actorType, img: "a.png", getFlag: (scope, key) => (key === "patrolEnabled" ? true : undefined), system: { patrol: undefined }, _source: { system: {} }, updates: [], update: async function (changes) { this.updates.push(changes); } },
    getFlag: (scope, key) => flags[key],
    setFlag: async (scope, key, value) => { flags[key] = { ...flags[key], ...value }; },
    update: async () => {}
  };
  return doc;
}

beforeEach(() => {
  for (const name of ["canvas", "CONST", "CONFIG"]) savedGlobals[name] = globalThis[name];
  tokens = [token("a"), token("b"), token("pc", "character")];
  globalThis.canvas = { scene: { tokens: Object.assign([...tokens], { get(id) { return this.find(t => t.id === id); } }) }, dimensions: { size: 100 }, animatePan: async () => {} };
  globalThis.game.user = { isGM: true };
  ApplicationV2.prototype.render = function () { shown = this; return Promise.resolve(this); };
  ApplicationV2.prototype.bringToFront = () => {};
  ApplicationV2.prototype._onClose = () => {};
  ApplicationV2.prototype.element = { addEventListener() {} };
  shown = null;
});

afterEach(() => {
  // The list is one window at a time: close the one a test opened (this also forgets it in the module).
  shown?._onClose({});
  delete ApplicationV2.prototype._onClose;
  ApplicationV2.prototype.render = savedRender;
  for (const [name, value] of Object.entries(savedGlobals)) globalThis[name] = value;
});

/** The target of a click on an icon of a row (what `event.target.closest("[data-action]")` gives Foundry). */
const clickTarget = id => ({ closest: selector => (selector === "[data-token-id]" ? { dataset: { tokenId: id } } : null) });

test("the list lists the tokens of the three actor types, not characters, and the toggle switches the token's patrol", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  openPatrolList();
  assert.ok(shown, "the window was rendered");
  const context = await shown._prepareContext();
  assert.deepEqual(context.rows.map(r => r.name), ["a", "b"]);
  assert.ok(context.rows.every(r => r.active === false));

  const { actions } = shown.constructor.DEFAULT_OPTIONS;
  await actions.togglePatrol.call(shown, {}, clickTarget(tokens[0].id));
  assert.equal(tokens[0].getFlag("scarmark", "patrol").active, true, "switched on");
  const after = await shown._prepareContext();
  assert.equal(after.rows.find(r => r.name === "a").active, true);
  await actions.togglePatrol.call(shown, {}, clickTarget(tokens[0].id));
  assert.equal(tokens[0].getFlag("scarmark", "patrol").active, false, "switched off again");
});

test("a failing click shows a notification and a console error instead of nothing", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  openPatrolList();
  const errors = [];
  const shownErrors = [];
  const consoleError = console.error;
  console.error = (...args) => errors.push(args);
  globalThis.ui = { notifications: { error: message => shownErrors.push(message) } };
  tokens[0].setFlag = async () => { throw new Error("boom"); };
  try {
    await shown.constructor.DEFAULT_OPTIONS.actions.togglePatrol.call(shown, {}, clickTarget(tokens[0].id));
  } finally {
    console.error = consoleError;
  }
  assert.equal(errors.length, 1);
  assert.deepEqual(shownErrors, ["SCARMARK.Patrol.listFailed"]);
});

test("a row shows the route mode, whether there is a path to switch to, the alert level and a random speed; the route icon switches between the path and wandering", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  tokens[0].setFlag("scarmark", "patrol", { path: { points: [{ x: 1, y: 1 }, { x: 5, y: 5 }] } });
  openPatrolList();
  const { actions } = shown.constructor.DEFAULT_OPTIONS;
  const rowOf = async name => (await shown._prepareContext()).rows.find(r => r.name === name);
  assert.deepEqual([(await rowOf("a")).mode, (await rowOf("a")).canRoute], ["path", true]);
  assert.deepEqual([(await rowOf("b")).mode, (await rowOf("b")).canRoute], ["random", false], "no locations: only wandering");
  await actions.toggleRoute.call(shown, {}, clickTarget("a"));
  assert.equal((await rowOf("a")).mode, "random");
  assert.equal(tokens[0].getFlag("scarmark", "patrol").path.points.length, 2, "the locations are kept");
  await actions.toggleRoute.call(shown, {}, clickTarget("a"));
  assert.equal((await rowOf("a")).mode, "path");
  assert.equal((await rowOf("a")).speedRandom, false);
});

test("the alert icon goes to the next level and round again, in the actor's style", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  openPatrolList();
  const { actions } = shown.constructor.DEFAULT_OPTIONS;
  assert.equal((await shown._prepareContext()).rows[0].alert.level, "diligent");
  await actions.cycleAlert.call(shown, {}, clickTarget("a"));
  const [{ "system.patrol": style }] = tokens[0].actor.updates;
  assert.equal(style.awareness, "zealous", "diligent goes to zealous");
  tokens[0].actor.system.patrol = style;
  tokens[0].actor._source.system.patrol = style;
  await actions.cycleAlert.call(shown, {}, clickTarget("a"));
  assert.deepEqual(tokens[0].actor.updates.at(-1), { "system.patrol.awareness": "lazy" }, "zealous goes round to lazy");
});

test("all stop stops every patrolling token, with no selection", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  openPatrolList();
  const { actions } = shown.constructor.DEFAULT_OPTIONS;
  await actions.togglePatrol.call(shown, {}, clickTarget("a"));
  await actions.togglePatrol.call(shown, {}, clickTarget("b"));
  assert.deepEqual(tokens.map(t => t.getFlag("scarmark", "patrol")?.active), [true, true, undefined]);
  await actions.stopAll.call(shown, {}, {});
  assert.deepEqual(tokens.map(t => t.getFlag("scarmark", "patrol")?.active), [false, false, undefined]);
});

test("the window asks Foundry to load the row shell partial, so a list opened before any sheet has its grid", async () => {
  const { openPatrolList } = await import("../module/sheets/patrol-list.mjs");
  openPatrolList();
  assert.ok(shown.constructor.PARTS.list.templates.includes("systems/scarmark/templates/actor/partials/list.hbs"));
});
