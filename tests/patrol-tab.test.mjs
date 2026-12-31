/**
 * The patrol tab mixin of the actor sheets (sheets/patrol-tab.mjs): which tokens Hlídkuje switches, the context for a GM and for a player, the write of a reaction parameter for the selected awareness level, the hidden tab, the slider outputs, and openPatrolSheet.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { PatrolTabMixin, PATROL_SHEET_TABS, wireSliderOutputs, openPatrolSheet } = await import("../module/sheets/patrol-tab.mjs");

const GLOBALS = ["game", "canvas"];
const saved = {};
let isGM;
let setCalls;
let flagCalls;

/** An element with listeners; `fire` runs them. */
function fakeInput(dataset = {}, extra = {}) {
  const listeners = {};
  return { dataset, value: "", checked: false, ...extra, addEventListener: (name, fn) => { listeners[name] = fn; }, fire: (name, event = {}) => listeners[name]?.(event), closest: () => null };
}

/** A root whose querySelectorAll answers per selector. */
const rootOf = bySelector => ({ querySelectorAll: selector => bySelector[selector] ?? [] });

/** A sheet class from the mixin over a minimal base. */
function makeSheet({ patrol, token, tokens = [], actorId = "a1", ticked = true } = {}) {
  class Base {
    static TABS = { primary: { initial: "skills" } };
    constructor() {
      this.document = { id: actorId, system: { patrol }, token: token ?? null, updates: [], update: async function (changes) { this.updates.push(changes); }, getFlag: (scope, key) => (key === "patrolEnabled" ? ticked || undefined : undefined), setFlag: async (scope, key, value) => { flagCalls.push(["set", key, value]); }, unsetFlag: async (scope, key) => { flagCalls.push(["unset", key]); } };
      this.token = null;
      this.tabGroups = {};
      this.element = rootOf({});
      this.baseTabs = {};
    }
    async _prepareContext() { return { base: true }; }
    _prepareTabs() { return this.baseTabs; }
    _configureRenderOptions() {}
    _onRender() {}
    async render() {}
  }
  globalThis.canvas = { scene: { grid: { units: "ft" }, tokens } };
  const Sheet = PatrolTabMixin(Base);
  return new Sheet();
}

/** A token document as the switch reads it. */
function tokenDoc(id, { linked = true, actorId = "a1", active = false } = {}) {
  const flags = active ? { patrol: { active: true } } : {};
  return { id, actorLink: linked, actorId, x: 10, y: 20, flags, getFlag: (s, k) => flags[k], setFlag: async (s, k, v) => { setCalls.push([id, v]); flags[k] = v; }, uuid: id };
}

const tokenList = list => Object.assign([...list], {});

beforeEach(() => {
  for (const name of GLOBALS) saved[name] = globalThis[name];
  isGM = true;
  setCalls = [];
  flagCalls = [];
  globalThis.game = { user: { get isGM() { return isGM; } }, i18n: { localize: key => key, format: key => key } };
});

afterEach(() => {
  for (const name of GLOBALS) globalThis[name] = saved[name];
});

test("the patrol tab is the last tab of the patrol sheets, after the play tabs", () => {
  assert.equal(PATROL_SHEET_TABS.at(-1), "patrol");
  assert.ok(PATROL_SHEET_TABS.includes("skills"));
});

test("patrolShown: a GM only, and only for an actor ticked Hlídkuje (a token that already walks counts as ticked)", () => {
  const sheet = makeSheet();
  assert.equal(sheet.patrolShown, true);
  isGM = false;
  assert.equal(sheet.patrolShown, false);
  isGM = true;
  assert.equal(makeSheet({ ticked: false }).patrolShown, false, "not ticked: no tab");
  const walking = tokenDoc("t1", { active: true });
  assert.equal(makeSheet({ ticked: false, tokens: tokenList([walking]) }).patrolShown, true, "one of its tokens walks");
});

test("the switch tokens: the sheet's own token when it has one (this.token or the document's), else the linked tokens of this actor on the scene", () => {
  const mine = tokenDoc("t1");
  const other = tokenDoc("t2", { actorId: "zzz" });
  const unlinked = tokenDoc("t3", { linked: false });
  const second = tokenDoc("t4");
  const sheet = makeSheet({ tokens: tokenList([mine, other, unlinked, second]) });
  globalThis.canvas.scene.tokens = Object.assign([mine, other, unlinked, second], {});
  assert.deepEqual(sheet.patrolSwitchTokens.map(t => t.id), ["t1", "t4"], "linked tokens of the actor only");
  sheet.document.token = other;
  assert.deepEqual(sheet.patrolSwitchTokens, [other], "the document's token wins");
  sheet.token = unlinked;
  assert.deepEqual(sheet.patrolSwitchTokens, [unlinked], "this.token wins over it");
});

test("no scene and no token: no switch tokens", () => {
  const sheet = makeSheet();
  globalThis.canvas = { scene: null };
  assert.deepEqual(sheet.patrolSwitchTokens, []);
  globalThis.canvas = undefined;
  assert.deepEqual(sheet.patrolSwitchTokens, []);
});

test("the GM's context: the checkbox, the switch state from the tokens, and the complete settings with the defaults under the stored style", async () => {
  const tokens = [tokenDoc("t1"), tokenDoc("t2", { active: true })];
  const sheet = makeSheet({ patrol: { awareness: "zealous" }, tokens });
  globalThis.canvas.scene.tokens = Object.assign([...tokens], {});
  const context = await sheet._prepareContext({});
  assert.equal(context.base, true, "the base context is kept");
  assert.equal(context.patrolCheckbox, true);
  assert.deepEqual(context.patrolSwitch, { on: true, hint: "SCARMARK.Patrol.switchHint" });
  assert.ok(context.patrolTab, "the tab context");
  assert.equal(JSON.stringify(context.patrolTab).includes("zealous"), true, "the stored awareness is shown");
});

test("a sheet not ticked Hlídkuje: the checkbox is there and off, and there is no tab context", async () => {
  const sheet = makeSheet({ tokens: [], ticked: false });
  const context = await sheet._prepareContext({});
  assert.equal(context.patrolCheckbox, true);
  assert.deepEqual(context.patrolSwitch, { on: false, hint: "SCARMARK.Patrol.switchHint" });
  assert.equal("patrolTab" in context, false);
});

test("an actor that never had a style shows the defaults, and a player gets neither the checkbox nor the tab context", async () => {
  const sheet = makeSheet({ patrol: undefined });
  const gm = await sheet._prepareContext({});
  assert.ok(gm.patrolTab, "defaults, not an empty tab");
  isGM = false;
  const player = await sheet._prepareContext({});
  assert.equal(player.patrolCheckbox, false);
  assert.equal("patrolTab" in player, false);
});

test("the units shown are the scene's, or the fallback without one", async () => {
  const sheet = makeSheet({ patrol: undefined });
  const withUnits = JSON.stringify((await sheet._prepareContext({})).patrolTab);
  globalThis.canvas.scene.grid.units = "";
  const fallback = JSON.stringify((await sheet._prepareContext({})).patrolTab);
  assert.ok(withUnits.includes("ft"));
  assert.ok(fallback.includes("SCARMARK.Patrol.unitsFallback"));
});

test("a reaction parameter writes the whole list of its cone for the selected awareness level", async () => {
  const sheet = makeSheet({ patrol: { awareness: "zealous" } });
  const input = fakeInput({ patrolLevel: "zealous", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, { value: "7" });
  sheet.element = rootOf({ "[data-patrol-param]": [input] });
  sheet._onRender({}, {});
  input.fire("change");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sheet.document.updates.length, 1);
  const [update] = sheet.document.updates;
  assert.deepEqual(Object.keys(update), ["system.patrol.profiles.zealous.reactions.passive"], "the zealous profile, not the diligent one");
  const list = update["system.patrol.profiles.zealous.reactions.passive"];
  assert.ok(Array.isArray(list) && list.length >= 1);
  assert.equal(list[0].params.delaySec, 7);
});

test("a reaction parameter: a negative or junk value counts as 0, and a missing reaction writes nothing", async () => {
  const sheet = makeSheet({ patrol: { awareness: "diligent" } });
  const negative = fakeInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, { value: "-5" });
  const junk = fakeInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "0", patrolParam: "delaySec" }, { value: "abc" });
  const missing = fakeInput({ patrolLevel: "diligent", patrolCone: "passive", patrolIndex: "9", patrolParam: "delaySec" }, { value: "3" });
  sheet.element = rootOf({ "[data-patrol-param]": [negative, junk, missing] });
  sheet._onRender({}, {});
  for (const input of [negative, junk, missing]) input.fire("change");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sheet.document.updates.length, 2, "nothing for the reaction that is not there");
  for (const update of sheet.document.updates) assert.equal(Object.values(update)[0][0].params.delaySec, 0);
});

test("a reaction parameter keeps the other reactions and parameters of the cone", async () => {
  const patrol = { awareness: "diligent", profiles: { diligent: { reactions: { active: [{ id: "pauseGame", params: {} }, { id: "investigate", params: { delaySec: 2, other: 4 } }] } } } };
  const sheet = makeSheet({ patrol });
  const input = fakeInput({ patrolLevel: "diligent", patrolCone: "active", patrolIndex: "1", patrolParam: "delaySec" }, { value: "9" });
  sheet.element = rootOf({ "[data-patrol-param]": [input] });
  sheet._onRender({}, {});
  input.fire("change");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sheet.document.updates[0]["system.patrol.profiles.diligent.reactions.active"], [{ id: "pauseGame", params: {} }, { id: "investigate", params: { delaySec: 9, other: 4 } }]);
});

test("Hlídkuje ticks and unticks the actor, and the change does not reach the form", async () => {
  const tokens = [tokenDoc("t1"), tokenDoc("t2")];
  const sheet = makeSheet({ tokens });
  globalThis.canvas.scene.tokens = Object.assign([...tokens], {});
  const box = fakeInput({}, { checked: true });
  sheet.element = rootOf({ "[data-patrol-switch]": [box] });
  sheet._onRender({}, {});
  let stopped = false;
  box.fire("change", { stopPropagation: () => { stopped = true; } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, true);
  assert.deepEqual(flagCalls, [["set", "patrolEnabled", true]]);
  assert.deepEqual(setCalls, [], "ticking walks nobody: the walking is switched in the list");
  box.checked = false;
  box.fire("change", { stopPropagation() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(flagCalls.slice(1), [["set", "patrolEnabled", false]], "off is stored as false, so every window that redraws on the flag sees the change");
});

test("the patrol tab is hidden from a player and falls back to the initial tab when it was the active one", () => {
  const sheet = makeSheet();
  sheet.baseTabs = { skills: { active: false }, patrol: { active: true } };
  assert.deepEqual(Object.keys(sheet._prepareTabs("primary")), ["skills", "patrol"], "the GM sees it");
  isGM = false;
  sheet.baseTabs = { skills: { active: false }, patrol: { active: true } };
  const tabs = sheet._prepareTabs("primary");
  assert.deepEqual(Object.keys(tabs), ["skills"]);
  assert.equal(sheet.tabGroups.primary, "skills", "back to the initial tab");
});

test("the patrol part is left out of the render options for a player, and kept for the GM", () => {
  const sheet = makeSheet();
  const options = { parts: ["header", "skills", "patrol"] };
  sheet._configureRenderOptions(options);
  assert.deepEqual(options.parts, ["header", "skills", "patrol"]);
  isGM = false;
  sheet._configureRenderOptions(options);
  assert.deepEqual(options.parts, ["header", "skills"]);
  assert.doesNotThrow(() => sheet._configureRenderOptions({}), "no parts given");
});

test("a slider shows its number and wedge from the start and follows the input", () => {
  const out = { textContent: "" };
  const wedge = { attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } };
  const label = { querySelector: selector => (selector === "output" ? out : selector === "[data-patrol-wedge]" ? wedge : null) };
  const input = fakeInput({ patrolSlider: "angle", wedgeFactor: "2" }, { value: "45" });
  input.closest = () => label;
  wireSliderOutputs(rootOf({ "[data-patrol-slider]": [input] }));
  assert.ok(out.textContent !== "", "the number is shown at once");
  const first = wedge.attrs.d;
  assert.ok(first, "the wedge is drawn at once");
  input.value = "90";
  input.fire("input");
  assert.notEqual(wedge.attrs.d, first, "the wedge follows");
  const before = out.textContent;
  input.value = "10";
  input.fire("input");
  assert.notEqual(out.textContent, before, "so does the number");
});

test("a slider without an output or a wedge does not fail", () => {
  const input = fakeInput({ patrolSlider: "angle" }, { value: "45" });
  input.closest = () => null;
  assert.doesNotThrow(() => wireSliderOutputs(rootOf({ "[data-patrol-slider]": [input] })));
  input.closest = () => ({ querySelector: () => null });
  assert.doesNotThrow(() => input.fire("input"));
});

test("openPatrolSheet opens the sheet on the patrol tab, and switches the tab when it was already open on another", async () => {
  const calls = [];
  const sheet = { tabGroups: {}, rendered: true, render: async options => { calls.push(["render", options, sheet.tabGroups.primary]); }, changeTab: (tab, group) => calls.push(["changeTab", tab, group]) };
  await openPatrolSheet({ sheet });
  assert.equal(sheet.tabGroups.primary, "patrol");
  assert.deepEqual(calls[0], ["render", { force: true }, "patrol"], "the tab is set before the render");
  assert.equal(calls.length, 1, "no extra tab change when it stays on patrol");
  sheet.render = async () => { sheet.tabGroups.primary = "skills"; };
  await openPatrolSheet({ sheet });
  assert.deepEqual(calls.at(-1), ["changeTab", "patrol", "primary"]);
});

test("openPatrolSheet without an actor or a sheet does nothing", async () => {
  await assert.doesNotReject(openPatrolSheet(null));
  await assert.doesNotReject(openPatrolSheet({ sheet: null }));
});

test("the tab edits one alert level without changing the one the guard is on; 'use this level' switches the guard", async () => {
  const sheet = makeSheet({ patrol: { awareness: "lazy", profiles: { zealous: { active: { angle: 111, range: 9 } } } } });
  let renders = 0;
  sheet.render = async () => { renders++; };
  const first = (await sheet._prepareContext({})).patrolTab;
  assert.deepEqual([first.awareness.selected, first.awareness.current, first.awareness.editingOther], ["lazy", "lazy", false]);
  const zealous = fakeInput({}, { value: "zealous" });
  const use = fakeInput({ patrolUseLevel: "zealous" });
  sheet.element = rootOf({ "[data-patrol-level]": [zealous], "[data-patrol-use-level]": [use] });
  sheet._onRender({}, {});
  zealous.fire("click");
  assert.equal(renders, 1, "the tab is drawn again");
  const second = (await sheet._prepareContext({})).patrolTab;
  assert.deepEqual([second.awareness.selected, second.awareness.current, second.awareness.editingOther], ["zealous", "lazy", true]);
  assert.equal(second.profile.active.angle, 111, "the cones of the level being edited");
  assert.deepEqual(sheet.document.updates, [], "looking at a level writes nothing");
  use.fire("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sheet.document.updates, [{ "system.patrol": sheet.document.updates[0]["system.patrol"] }], "an actor with no stored style gets the complete style");
  assert.equal(sheet.document.updates[0]["system.patrol"].awareness, "zealous");
});
