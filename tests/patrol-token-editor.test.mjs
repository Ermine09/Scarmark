/**
 * The patrol style window of one token (sheets/patrol-token-editor.mjs): one window per token, the first change copying a complete style into the token, the serial write queue, reaction parameters, reset, following changes made elsewhere, and hook cleanup on close.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { ApplicationV2 } = globalThis.foundry.applications.api;
const { openPatrolTokenEditor } = await import("../module/sheets/patrol-token-editor.mjs");

const GLOBALS = ["game", "canvas", "Hooks"];
const PROTO = ["render", "bringToFront", "_onFirstRender", "_onRender", "_onClose", "rendered", "element"];
const UTILS = ["deepClone", "expandObject"];
const saved = {};
const savedProto = {};
const savedUtils = {};
let renders;
let fronts;
let hooks;
let writes;
let originalWarn;
let warnings;

/** A token whose flag `patrol` is kept; token.update understands the two paths the editor writes. */
function token(id, { actorPatrol, own } = {}) {
  const flags = own ? { patrol: { active: true, settings: own } } : { patrol: { active: true } };
  const t = {
    id, name: `Name ${id}`, uuid: `Scene.s.Token.${id}`, flags,
    actor: { id: `actor-${id}`, system: { patrol: actorPatrol }, sheet: null },
    getFlag: (scope, key) => flags[key],
    update: async (changes, options) => {
      writes.push({ changes, options });
      for (const [path, value] of Object.entries(changes)) {
        if (path.endsWith(".settings")) flags.patrol = { ...flags.patrol, settings: value };
        else if (path.endsWith(".-=settings")) delete flags.patrol.settings;
      }
    }
  };
  return t;
}

/** Fake form input of a reaction parameter. */
function paramInput(dataset, value) {
  let handler;
  return { dataset, value: String(value), addEventListener: (name, fn) => { if (name === "change") handler = fn; }, change: () => handler() };
}

/** Render the window with the given inputs found in its element. */
function renderWith(win, inputs = []) {
  win.element = { querySelectorAll: selector => (selector === "[data-patrol-param]" ? inputs : []) };
  win.rendered = true;
  win._onRender({}, {});
}

const open = t => { openPatrolTokenEditor(t); return renders.at(-1); };
const settle = () => new Promise(resolve => setImmediate(resolve));

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  for (const name of PROTO) savedProto[name] = Object.getOwnPropertyDescriptor(ApplicationV2.prototype, name);
  for (const name of UTILS) savedUtils[name] = globalThis.foundry.utils[name];
  renders = []; fronts = 0; hooks = []; writes = []; warnings = [];
  originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  globalThis.foundry.utils.deepClone = value => structuredClone(value);
  globalThis.foundry.utils.expandObject = object => {
    const out = {};
    for (const [path, value] of Object.entries(object)) globalThis.foundry.utils.setProperty(out, path, value);
    return out;
  };
  globalThis.canvas = { scene: { grid: { units: "m" } } };
  globalThis.game = { i18n: { localize: key => key, format: (key, data) => `${key}:${data.name}` } };
  globalThis.Hooks = { on: (name, fn) => { hooks.push({ name, fn, off: false }); return hooks.length; }, off: (name, id) => { hooks[id - 1].off = true; }, once() {}, callAll: () => true };
  Object.assign(ApplicationV2.prototype, {
    rendered: false,
    render: function () { renders.push(this); return Promise.resolve(this); },
    bringToFront: () => { fronts++; },
    _onFirstRender() {},
    _onRender() {},
    _onClose() {}
  });
});

afterEach(() => {
  console.warn = originalWarn;
  for (const name of GLOBALS) globalThis[name] = saved[name];
  for (const name of PROTO) {
    if (savedProto[name]) Object.defineProperty(ApplicationV2.prototype, name, savedProto[name]);
    else delete ApplicationV2.prototype[name];
  }
  for (const name of UTILS) {
    if (savedUtils[name]) globalThis.foundry.utils[name] = savedUtils[name];
    else delete globalThis.foundry.utils[name];
  }
});

const form = win => win.constructor.DEFAULT_OPTIONS.form.handler;
const actions = win => win.constructor.DEFAULT_OPTIONS.actions;
const submit = (win, object) => form(win).call(win, {}, {}, { object });

test("no token opens nothing; an open window of the token is brought to the front, another token gets its own window", () => {
  openPatrolTokenEditor(null);
  assert.equal(renders.length, 0);
  const first = open(token("t1"));
  first.rendered = true;
  openPatrolTokenEditor(first.token);
  assert.equal(renders.length, 1, "reused");
  assert.equal(fronts, 1);
  const second = open(token("t2"));
  assert.notEqual(second, first);
  first._onClose({}); second._onClose({});
});

test("a fast double call before the first render finished opens only one window of a token", () => {
  const t = token("t1");
  const first = open(t);
  openPatrolTokenEditor(t);
  assert.equal(renders.length, 1);
  first._onClose({});
});

test("the title names the token and the context shows whether the token has its own style", async () => {
  const plain = open(token("t1"));
  assert.equal(plain.title, "SCARMARK.Patrol.tokenTitle:Name t1");
  let context = await plain._prepareContext();
  assert.equal(context.own, false);
  assert.equal(context.tab.active, true);
  assert.ok(context.patrolTab);
  plain._onClose({});
  const styled = open(token("t2", { own: { awareness: "lazy" } }));
  context = await styled._prepareContext();
  assert.equal(context.own, true);
  styled._onClose({});
});

test("the first change gives the token a complete copy of its style (actor style under the change), written without a diff", async () => {
  const t = token("t1", { actorPatrol: { awareness: "lazy" } });
  const win = open(t);
  await submit(win, { "system.patrol.movement.speed": 0.3 });
  assert.equal(writes.length, 1);
  const { changes, options } = writes[0];
  assert.deepEqual(Object.keys(changes), ["flags.scarmark.patrol.settings"]);
  assert.deepEqual(options, { diff: false });
  const settings = changes["flags.scarmark.patrol.settings"];
  assert.equal(settings.movement.speed, 0.3);
  assert.equal(settings.awareness, "lazy", "the actor's style is the base");
  for (const key of ["movement", "gaze", "stops", "awareness", "profiles"]) assert.ok(key in settings, `${key} is in the copy`);
  assert.deepEqual(Object.keys(settings.profiles).sort(), ["diligent", "lazy", "zealous"]);
  assert.equal(t.actor.system.patrol.awareness, "lazy", "the actor is untouched");
  assert.equal(win.rendered, false);
  assert.equal(renders.length, 1, "not rendered again while it is not shown");
  win._onClose({});
});

test("the second change builds on the first one (the window is drawn again by the update hook, not by the write)", async () => {
  const t = token("t1");
  const win = open(t);
  win.rendered = true;
  await submit(win, { "system.patrol.movement.speed": 0.3 });
  await submit(win, { "system.patrol.gaze": { rotates: false } });
  const last = writes.at(-1).changes["flags.scarmark.patrol.settings"];
  assert.equal(last.movement.speed, 0.3, "the first change survived");
  assert.equal(last.gaze.rotates, false);
  assert.equal(renders.length, 1, "opened; a write does not draw it, the update it makes does");
  win._onClose({});
});

test("an empty or foreign form writes nothing of its own: no system.patrol means an empty change, still a complete copy", async () => {
  const t = token("t1");
  const win = open(t);
  await submit(win, { "other.field": 1 });
  assert.equal(writes.length, 1);
  assert.ok(writes[0].changes["flags.scarmark.patrol.settings"].movement, "complete");
  win._onClose({});
});

test("writes go one after the other: two changes at once both land and neither overwrites the other", async () => {
  const t = token("t1");
  const win = open(t);
  await Promise.all([submit(win, { "system.patrol.movement.speed": 0.3 }), submit(win, { "system.patrol.gaze": { rotates: false } })]);
  const last = writes.at(-1).changes["flags.scarmark.patrol.settings"];
  assert.equal(writes.length, 2);
  assert.equal(last.movement.speed, 0.3);
  assert.equal(last.gaze.rotates, false);
  win._onClose({});
});

test("a failed write is only warned about and the next one still goes through", async () => {
  const t = token("t1");
  const win = open(t);
  const realUpdate = t.update;
  t.update = async () => { throw new Error("denied"); };
  await submit(win, { "system.patrol.movement.speed": 0.3 });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0][0], /saving the style of a token failed/);
  t.update = realUpdate;
  await submit(win, { "system.patrol.movement.speed": 0.1 });
  assert.equal(writes.at(-1).changes["flags.scarmark.patrol.settings"].movement.speed, 0.1);
  win._onClose({});
});

test("a reaction parameter writes the whole list of its cone in the selected awareness level and keeps the rest", async () => {
  const t = token("t1", { actorPatrol: { awareness: "zealous" } });
  const win = open(t);
  const input = paramInput({ patrolLevel: "zealous", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, 6);
  renderWith(win, [input]);
  input.change();
  await settle(); await settle();
  assert.equal(writes.length, 1);
  const settings = writes[0].changes["flags.scarmark.patrol.settings"];
  assert.equal(settings.awareness, "zealous");
  const list = settings.profiles.zealous.reactions.passive;
  assert.equal(list[0].params.delaySec, 6);
  assert.ok(settings.profiles.diligent.reactions.passive.length >= 1, "the other levels are in the copy");
  assert.deepEqual(settings.profiles.zealous.reactions.active, JSON.parse(JSON.stringify(settings.profiles.zealous.reactions.active)));
  win._onClose({});
});

test("a reaction parameter of a reaction that is not there writes nothing, a negative value counts as 0", async () => {
  const win = open(token("t1"));
  const missing = paramInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "9", patrolParam: "delaySec" }, 4);
  const negative = paramInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, -3);
  renderWith(win, [missing, negative]);
  missing.change();
  await settle(); await settle();
  assert.equal(writes.length, 0);
  negative.change();
  await settle(); await settle();
  assert.equal(writes[0].changes["flags.scarmark.patrol.settings"].profiles.diligent.reactions.passive[0].params.delaySec, 0);
  win._onClose({});
});

test("a form change and a reaction parameter at once do not overwrite each other", async () => {
  const win = open(token("t1"));
  const input = paramInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, 8);
  renderWith(win, [input]);
  input.change();
  await submit(win, { "system.patrol.movement.speed": 0.25 });
  await settle(); await settle();
  const last = writes.at(-1).changes["flags.scarmark.patrol.settings"];
  assert.equal(last.movement.speed, 0.25);
  assert.equal(last.profiles.diligent.reactions.passive[0].params.delaySec, 8);
  win._onClose({});
});

test("reset takes the token's own style away so it follows its actor again, and draws the window", async () => {
  const t = token("t1", { own: { awareness: "lazy" } });
  const win = open(t);
  await actions(win).resetStyle.call(win);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].changes, { "flags.scarmark.patrol.-=settings": null });
  assert.equal(t.getFlag("scarmark", "patrol").settings, undefined);
  assert.equal(renders.length, 2, "drawn again");
  win._onClose({});
});

test("reset of a token that follows its actor writes nothing but still draws", async () => {
  const win = open(token("t1"));
  await actions(win).resetStyle.call(win);
  assert.equal(writes.length, 0);
  assert.equal(renders.length, 2);
  win._onClose({});
});

test("reset waits for the change still being written, so the reset is the last word", async () => {
  const t = token("t1");
  const win = open(t);
  const pending = submit(win, { "system.patrol.movement.speed": 0.3 });
  await actions(win).resetStyle.call(win);
  await pending;
  assert.equal(writes.length, 2);
  assert.ok("flags.scarmark.patrol.settings" in writes[0].changes);
  assert.ok("flags.scarmark.patrol.-=settings" in writes[1].changes);
  assert.equal(t.getFlag("scarmark", "patrol").settings, undefined);
  win._onClose({});
});

test("the window follows a change of its token or of its actor, and not of another one", () => {
  const t = token("t1");
  const win = open(t);
  win._onFirstRender({}, {});
  assert.deepEqual(hooks.map(h => h.name).sort(), ["updateActor", "updateToken"]);
  const before = renders.length;
  const fireWith = (name, doc, changes) => { for (const h of hooks.filter(x => x.name === name && !x.off)) h.fn(doc, changes); };
  fireWith("updateToken", { id: "t1" }, { flags: { scarmark: { patrol: { settings: {} } } } });
  assert.equal(renders.length, before, "not rendered yet");
  win.rendered = true;
  fireWith("updateToken", { id: "t1" }, { flags: { scarmark: { patrol: { settings: {} } } } });
  fireWith("updateActor", { id: "actor-t1" }, { system: { patrol: {} } });
  assert.equal(renders.length, before + 2);
  fireWith("updateToken", { id: "other" }, { flags: { scarmark: { patrol: {} } } });
  fireWith("updateActor", { id: "actor-other" }, { system: { patrol: {} } });
  assert.equal(renders.length, before + 2, "another token or actor is not followed");
  fireWith("updateToken", { id: "t1" }, { x: 500, y: 300 });
  assert.equal(renders.length, before + 2, "a token that only moves does not redraw the window");
  win._onClose({});
});

test("closing removes its hooks and lets the token open a new window", () => {
  const t = token("t1");
  const win = open(t);
  win._onFirstRender({}, {});
  win.rendered = true;
  win._onClose({});
  assert.ok(hooks.length === 2 && hooks.every(h => h.off));
  openPatrolTokenEditor(t);
  assert.equal(renders.length, 2, "a new window");
  assert.notEqual(renders[1], win);
  renders[1]._onClose({});
});

test("the actor button opens the actor's sheet on the patrol tab", async () => {
  const t = token("t1");
  const calls = [];
  t.actor.sheet = { tabGroups: {}, rendered: false, render: async options => { calls.push(options); } };
  const win = open(t);
  actions(win).openActor.call(win);
  await settle();
  assert.equal(t.actor.sheet.tabGroups.primary, "patrol");
  assert.deepEqual(calls, [{ force: true }]);
  win._onClose({});
});
