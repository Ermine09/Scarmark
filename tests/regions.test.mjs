// Saved regions: the pure rules (the configuration kept, a region centered on a point), placing one on a scene (the GM's side), the regions that go with their owner, the "place a saved region" action, and the buttons on the dialog of a region.
import { resetStubState, stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_DEFAULTS, ACTION_KIND_ADD_REGION } from "../module/config/index.mjs";
import { shapeBounds, regionCenter, regionConfigOf, regionDataAt, regionSystemOf, regionConfigFromSystem, isAddRegionAction, isFinishedAction } from "../module/rules/index.mjs";
import { placeRegion, deleteRegionsOf, regionConfigOfEntry } from "../module/helpers/regions.mjs";
import { addRegionAction } from "../module/helpers/actions/regions.mjs";
import { newRun } from "../module/helpers/actions/shared.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";
import { addSaveButton, addSaveControl } from "../module/foundry/region-config-hooks.mjs";
import { onTokenCreated, onTokenDeleted } from "../module/foundry/drop-hooks.mjs";
import { refuseRegionOnActor } from "../module/foundry/item-hooks.mjs";
import { shapeText, buildRegionSheet } from "../module/view/region-sheet-view.mjs";
import { editRegionEntry } from "../module/helpers/regions.mjs";
import { saveRegionToCompendium } from "../module/helpers/save-to-compendium.mjs";

// ---- the rules
const rect = (x, y, width, height, extra = {}) => ({ type: "rectangle", x, y, width, height, hole: false, ...extra });

test("shapeBounds: the box around each kind of shape; a shape with no place has none", () => {
  assert.deepStrictEqual(shapeBounds(rect(10, 20, 30, 40)), { x: 10, y: 20, width: 30, height: 40 });
  assert.deepStrictEqual(shapeBounds({ type: "circle", x: 100, y: 100, radius: 50 }), { x: 50, y: 50, width: 100, height: 100 });
  assert.deepStrictEqual(shapeBounds({ type: "ellipse", x: 100, y: 100, radiusX: 40, radiusY: 20 }), { x: 60, y: 80, width: 80, height: 40 });
  assert.deepStrictEqual(shapeBounds({ type: "polygon", points: [0, 0, 100, 0, 50, 80] }), { x: 0, y: 0, width: 100, height: 80 });
  assert.strictEqual(shapeBounds({ type: "polygon", points: [] }), null);
  assert.strictEqual(shapeBounds({ type: "mystery" }), null);
  assert.deepStrictEqual(shapeBounds({ type: "mystery", x: 5, y: 6 }), { x: 5, y: 6, width: 0, height: 0 });
});

test("regionCenter: the middle of the box around the shapes, holes left out", () => {
  assert.deepStrictEqual(regionCenter([rect(0, 0, 200, 100)]), { x: 100, y: 50 });
  assert.deepStrictEqual(regionCenter([rect(0, 0, 100, 100), rect(200, 0, 100, 100)]), { x: 150, y: 50 }, "two shapes: the box around both");
  assert.deepStrictEqual(regionCenter([rect(0, 0, 100, 100), rect(500, 500, 10, 10, { hole: true })]), { x: 50, y: 50 }, "a hole does not count");
  assert.deepStrictEqual(regionCenter([rect(0, 0, 10, 10, { hole: true })]), { x: 5, y: 5 }, "all holes: they count");
  assert.strictEqual(regionCenter([]), null);
});

test("regionConfigOf: what is kept of a region - no ids, no scene, behaviors with their settings", () => {
  const data = { _id: "r1", name: "Glade", color: "#ff0000", visibility: 2, elevation: { bottom: null, top: null }, shapes: [{ type: "circle", x: 1, y: 2, radius: 3 }], behaviors: [{ _id: "b1", type: "scarmark.crossed", name: "Alarm", disabled: false, system: { actions: [] }, ownership: { default: 3 } }], ownership: {}, flags: { x: 1 } };
  assert.deepStrictEqual(regionConfigOf(data), { name: "Glade", color: "#ff0000", visibility: 2, elevation: { bottom: null, top: null }, shapes: [{ type: "circle", hole: false, x: 1, y: 2, radius: 3 }], behaviors: [{ type: "scarmark.crossed", name: "Alarm", disabled: false, system: { actions: [] } }] });
});

test("regionDataAt: every shape moves together so that the middle of the region is the point, and the saved configuration is not changed", () => {
  const config = regionConfigOf({ name: "Glade", shapes: [rect(0, 0, 200, 100), { type: "circle", x: 300, y: 50, radius: 50 }, { type: "polygon", points: [0, 200, 100, 200, 50, 300] }], behaviors: [] });
  const before = structuredClone(config);
  const data = regionDataAt(config, { x: 1000, y: 1000 }, null);
  assert.deepStrictEqual(regionCenter(data.shapes), { x: 1000, y: 1000 });
  assert.deepStrictEqual(data.shapes.map(shape => shape.type), ["rectangle", "circle", "polygon"]);
  assert.deepStrictEqual(data.shapes[2].points, [825, 1050, 925, 1050, 875, 1150], "the polygon moved by the same amount as the rest: the box 0-350 by 0-300 has its middle at 175, 150");
  assert.deepStrictEqual([data.shapes[0].x, data.shapes[0].y, data.shapes[1].x, data.shapes[1].y], [825, 850, 1125, 900]);
  assert.deepStrictEqual(config, before, "the saved configuration is a copy, never changed");
  assert.strictEqual(regionDataAt(config, { x: 0, y: 0 }, "lv1").levels[0], "lv1");
  assert.strictEqual("levels" in regionDataAt(config, { x: 0, y: 0 }), false);
});

test("the place-a-region action is its own kind: it names its saved region in regionEntry and is unfinished until one is chosen", () => {
  assert.strictEqual(isAddRegionAction({ kind: ACTION_KIND_ADD_REGION }), true);
  assert.strictEqual(isAddRegionAction({ kind: "message" }), false);
  assert.strictEqual(isFinishedAction({ ...ACTION_DEFAULTS, kind: ACTION_KIND_ADD_REGION }), false);
  assert.strictEqual(isFinishedAction({ ...ACTION_DEFAULTS, kind: ACTION_KIND_ADD_REGION, regionEntry: "Compendium.world.regions.Item.e1" }), true);
});

// ---- the GM's side
const warnings = [];
const registry = new Map();
const created = [];
let counter;
const scene = { id: "s1", levels: null, tokens: [], createEmbeddedDocuments: async (_kind, list) => list.map(data => { const region = { documentName: "Region", uuid: `Scene.s1.Region.r${++counter}`, data, deleted: false, delete: async () => { region.deleted = true; } }; created.push(region); registry.set(region.uuid, region); return region; }) };
const CONFIG_GLADE = regionConfigOf({ name: "Glade", shapes: [rect(0, 0, 200, 100)], behaviors: [{ type: "scarmark.crossed", name: "Alarm", system: { actions: [] } }] });
const entryOf = (config = CONFIG_GLADE, uuid = "Compendium.world.regions.Item.e1") => { const entry = { documentName: "Item", type: "region", uuid, name: "Glade", system: config ? regionSystemOf(config) : null }; registry.set(uuid, entry); return entry; };
const ownerOf = (uuid = "Actor.c1") => { const owner = { documentName: "Actor", uuid, flags: {}, getFlag: (_scope, key) => owner.flags[key], setFlag: async (_scope, key, value) => { owner.flags[key] = value; } }; registry.set(uuid, owner); return owner; };

beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  registry.clear();
  created.length = 0;
  counter = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.users = new Map([["u1", { id: "u1" }], ["gm", { id: "gm" }]]);
  globalThis.game.user = { isGM: true, id: "gm" };
  globalThis.game.scenes = Object.assign([scene], { get: (id) => (id === "s1" ? scene : undefined) });
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
});

test("placeRegion: a region is made from the saved entry, centered on the point, with its behaviors", async () => {
  entryOf();
  const answer = await placeRegion({ entryUuid: "Compendium.world.regions.Item.e1", sceneId: "s1", x: 500, y: 300, userId: "u1" });
  assert.deepStrictEqual([answer.ok, answer.name, created.length], [true, "Glade", 1]);
  assert.deepStrictEqual(regionCenter(created[0].data.shapes), { x: 500, y: 300 });
  assert.deepStrictEqual(created[0].data.behaviors, CONFIG_GLADE.behaviors);
  assert.strictEqual(answer.regionUuid, created[0].uuid);
});

test("placeRegion: a region made for an owner is remembered by it, one after another", async () => {
  entryOf();
  const owner = ownerOf();
  await placeRegion({ entryUuid: "Compendium.world.regions.Item.e1", sceneId: "s1", x: 0, y: 0, userId: "u1", ownerUuid: "Actor.c1" });
  await placeRegion({ entryUuid: "Compendium.world.regions.Item.e1", sceneId: "s1", x: 9, y: 9, userId: "u1", ownerUuid: "Actor.c1" });
  assert.deepStrictEqual(owner.flags.regions, created.map(region => region.uuid));
});

test("placeRegion: refused for an entry with no saved configuration, a scene that is not there and a point that is not a number; not for a document that is not an entry", async () => {
  entryOf(null, "Compendium.world.regions.Item.empty");
  entryOf();
  assert.deepStrictEqual(await placeRegion({ entryUuid: "Compendium.world.regions.Item.empty", sceneId: "s1", x: 1, y: 1, userId: "u1" }), { ok: false, reason: "cannotPlace" });
  assert.deepStrictEqual(await placeRegion({ entryUuid: "Compendium.world.regions.Item.e1", sceneId: "nowhere", x: 1, y: 1, userId: "u1" }), { ok: false, reason: "cannotPlace" });
  assert.deepStrictEqual(await placeRegion({ entryUuid: "Compendium.world.regions.Item.e1", sceneId: "s1", x: "left", y: 1, userId: "u1" }), { ok: false, reason: "cannotPlace" });
  registry.set("Actor.c1", { documentName: "Actor" });
  await assert.rejects(placeRegion({ entryUuid: "Actor.c1", sceneId: "s1", x: 1, y: 1, userId: "u1" }));
  assert.strictEqual(created.length, 0);
});

test("deleteRegionsOf: the regions made for an actor go when it goes, one that is already gone does not stop the rest", async () => {
  const gone = { uuid: "Scene.s1.Region.gone", delete: async () => { throw new Error("already deleted"); } };
  const here = { uuid: "Scene.s1.Region.here", deleted: false, delete: async () => { here.deleted = true; } };
  registry.set(gone.uuid, gone);
  registry.set(here.uuid, here);
  console.warn = () => {};
  await deleteRegionsOf({ getFlag: () => [gone.uuid, "Scene.s1.Region.nothing", here.uuid] });
  assert.strictEqual(here.deleted, true);
  await deleteRegionsOf({ getFlag: () => undefined });
});

test("regionConfigOfEntry: the configuration of a saved region item (with its name), or null for anything else", () => {
  const config = regionConfigOfEntry(entryOf());
  assert.deepStrictEqual([config.name, config.gridSize, config.shapes, config.behaviors.map(behavior => behavior.type)], ["Glade", 100, CONFIG_GLADE.shapes, ["scarmark.crossed"]]);
  assert.strictEqual(regionConfigOfEntry(entryOf(null, "Compendium.world.regions.Item.empty")), null, "an item with no data");
  assert.strictEqual(regionConfigOfEntry({ type: "gear", system: {} }), null, "not a region");
  assert.strictEqual(regionConfigOfEntry(null), null);
});

// ---- the action
const item = () => ({ documentName: "Item", name: "Glade stone", uuid: "Item.stone", parent: null, getFlag: () => undefined, setFlag: async () => {} });
const regionAction = (fields = {}) => ({ ...ACTION_DEFAULTS, id: "a1", kind: ACTION_KIND_ADD_REGION, when: "used", regionEntry: "Compendium.world.regions.Item.e1", ...fields });
const standing = (x, y) => ({ getActiveTokens: () => [{ center: { x, y } }] });

test("the place-a-region action puts the saved region where the one who acts stands, and says so in the card", async () => {
  entryOf();
  globalThis.canvas = { scene: { id: "s1" } };
  const run = newRun(null);
  assert.strictEqual(await addRegionAction({ item: item(), run }, regionAction(), standing(700, 400)), "done");
  assert.deepStrictEqual(regionCenter(created[0].data.shapes), { x: 700, y: 400 });
  assert.deepStrictEqual(run.trace.find(entry => entry.type === "line").data, { region: "Glade" });
});

test("the place-a-region action says why not: the entry is gone, or the one who acts has no token here", async () => {
  entryOf();
  globalThis.canvas = { scene: { id: "s1" } };
  assert.strictEqual(await addRegionAction({ item: item(), run: newRun(null) }, regionAction({ regionEntry: "Compendium.world.regions.Item.gone" }), standing(1, 1)), "refused");
  assert.strictEqual(await addRegionAction({ item: item(), run: newRun(null) }, regionAction(), { getActiveTokens: () => [] }), "refused");
  assert.match(warnings.join(" "), /Region\.entryMissing/);
  assert.match(warnings.join(" "), /Region\.noPoint/);
  assert.strictEqual(created.length, 0);
});

// ---- the dialog of a region
const dialog = (document) => { const submit = { after: (node) => { dialog.after = node; } }; return { document, querySelector: (selector) => (selector.includes("data-scarmark-save-region") ? null : (selector.includes("submit") ? submit : null)) }; };

test("the Save to compendium button follows Update region in the dialog of a region, for a GM only; the header has the same action", () => {
  globalThis.document = { createElement: () => ({ dataset: {}, addEventListener() {}, set innerHTML(value) { this.html = value; } }) };
  dialog.after = null;
  addSaveButton({ document: { documentName: "Region" } }, dialog({ documentName: "Region" }));
  assert.ok(dialog.after, "the button is put after the submit button");
  dialog.after = null;
  globalThis.game.user = { isGM: false };
  addSaveButton({ document: { documentName: "Region" } }, dialog({ documentName: "Region" }));
  assert.strictEqual(dialog.after, null, "a player gets none");
  const controls = [];
  addSaveControl({ document: { documentName: "Region" } }, controls);
  assert.strictEqual(controls.length, 0);
  globalThis.game.user = { isGM: true };
  addSaveControl({ document: { documentName: "Region" } }, controls);
  addSaveControl({ document: { documentName: "Item" } }, controls);
  assert.deepStrictEqual(controls.map(control => control.label), ["SCARMARK.Region.save"]);
});

// ---- the roll-down of the action (a list that never reached the panel once left it empty, "(missing)", in the real window)
test("the Actions panel hands the saved regions to the roll-down of a place-a-region action: the chosen one is selected, and one that is gone is marked missing", () => {
  const document = (regionEntry) => ({ documentName: "Actor", type: "container", effects: [], _source: { system: { actions: [{ ...ACTION_DEFAULTS, id: "r1", kind: ACTION_KIND_ADD_REGION, when: "placed", regionEntry }] } } });
  const regions = [{ uuid: "R1", name: "Glade" }, { uuid: "R2", name: "Fire ring" }];
  const row = prepareActionsPanel(document("R2"), undefined, { regions }).rows[0];
  assert.strictEqual(row.isAddRegion, true);
  assert.deepStrictEqual(row.regionEntry.options.map(option => [option.value, option.label, option.selected]), [["R1", "Glade", false], ["R2", "Fire ring", true]]);
  assert.strictEqual(row.regionEntry.name, "system.actions.0.regionEntry");
  const gone = prepareActionsPanel(document("Compendium.world.regions.Item.old"), undefined, { regions }).rows[0];
  assert.deepStrictEqual(gone.regionEntry.options.map(option => option.selected), [false, false, true], "the missing one is listed and chosen, so saving the form does not lose it");
});

// ---- a container actor put on the map (a chest dragged from the sidebar) sets off its placed actions
const groupChest = (actions, extra = {}) => {
  const chest = { documentName: "Actor", type: "container", id: "gc", uuid: "Actor.gc", name: "Group chest", flags: {}, system: { actions }, items: { contents: [] }, effects: { contents: [], get: () => undefined }, getFlag: (_scope, key) => chest.flags[key], setFlag: async (_scope, key, value) => { chest.flags[key] = value; }, unsetFlag: async (_scope, key) => { delete chest.flags[key]; }, ...extra };
  registry.set(chest.uuid, chest);
  return chest;
};
const tokenOf = (actor) => ({ actor, parent: { id: "s1", grid: { size: 100 } }, x: 200, y: 300, width: 1, height: 1 });
const asCreator = () => {
  globalThis.game.user = { isGM: true, id: "gm" };
  globalThis.game.users.filter = (test) => [...globalThis.game.users.values()].filter(test);
};
const placedMessage = () => ({ ...ACTION_DEFAULTS, id: "m1", kind: "message", when: "placed", message: "{item} was set down by {character}." });

test("a container actor dragged onto the map says its placed message (the bug: a message in 'placed on the map' was never sent)", async () => {
  asCreator();
  await onTokenCreated(tokenOf(groupChest([placedMessage()])), {}, "gm");
  assert.strictEqual(stubState.chat.length, 1);
  assert.match(stubState.chat[0].content, /Group chest was set down by Group chest/, "with no character of the user, it speaks for the chest itself");
});

test("a container actor dragged onto the map makes its saved region around the middle of its token, and remembers it", async () => {
  asCreator();
  entryOf();
  const chest = groupChest([{ ...ACTION_DEFAULTS, id: "r1", kind: ACTION_KIND_ADD_REGION, when: "placed", regionEntry: "Compendium.world.regions.Item.e1" }]);
  await onTokenCreated(tokenOf(chest), {}, "gm");
  assert.deepStrictEqual(regionCenter(created[0].data.shapes), { x: 250, y: 350 }, "the middle of the square at 200, 300");
  assert.deepStrictEqual(chest.flags.regions, [created[0].uuid]);
});

test("onTokenCreated leaves alone: a token made by another user, a container with no placed action, and a pile", async () => {
  asCreator();
  await onTokenCreated(tokenOf(groupChest([placedMessage()])), {}, "somebody-else");
  await onTokenCreated(tokenOf(groupChest([])), {}, "gm");
  await onTokenCreated(tokenOf(groupChest([placedMessage()], { flags: { pile: true } })), {}, "gm");
  await onTokenCreated({ actor: { documentName: "Actor", type: "character", system: { actions: [placedMessage()] } } }, {}, "gm");
  assert.strictEqual(stubState.chat.length, 0);
});

test("the last token of a container actor that was dragged out takes its regions away; the actor stays", async () => {
  asCreator();
  globalThis.game.users.activeGM = { id: "gm" };
  const region = { uuid: "Scene.s1.Region.mine", deleted: false, delete: async () => { region.deleted = true; } };
  registry.set(region.uuid, region);
  const chest = groupChest([placedMessage()]);
  chest.flags.regions = [region.uuid];
  await onTokenDeleted({ actor: chest });
  assert.deepStrictEqual([region.deleted, chest.flags.regions], [true, undefined]);
});

// ---- what a saved region says it does (the page of its entry)

const trapConfig = () => regionConfigOf({
  name: "Pit", shapes: [{ type: "circle", x: 0, y: 0, radius: 50 }],
  behaviors: [{ type: "step", name: "Pit trap", system: { when: "stopped", who: "players", frequency: "once", pause: true, actions: [{ ...ACTION_DEFAULTS, id: "t", name: "Dodge", kind: "test", test: "attribute:agl", when: "region" }, { ...ACTION_DEFAULTS, id: "i", name: "Fall", kind: "message", message: "Splat!", when: "outcome", outcomeOf: "t", outcome: "failure" }] } }]
}, 100);


// ---- editing from the compendium: a working copy on the scene, saved back into the same entry
test("editRegionEntry: a working copy is put in the middle of the view and opened, marked with the entry it came from; with no scene the GM is told", async () => {
  const rendered = [];
  const made = [];
  const workScene = { id: "s2", levels: null, createEmbeddedDocuments: async (_kind, list) => list.map(data => { const region = { data, uuid: "Scene.s2.Region.w1", flags: {}, setFlag: async (_scope, key, value) => { region.flags[key] = value; }, sheet: { render: (options) => rendered.push(options) } }; made.push(region); return region; }) };
  const entry = entryOf();
  globalThis.canvas = { scene: workScene, stage: { pivot: { x: 640, y: 480 } } };
  const region = await editRegionEntry(entry);
  assert.deepStrictEqual(regionCenter(region.data.shapes), { x: 640, y: 480 });
  assert.strictEqual(region.flags.editing, entry.uuid);
  assert.deepStrictEqual(rendered, [{ force: true }]);
  globalThis.canvas = { scene: null };
  assert.strictEqual(await editRegionEntry(entry), null);
  assert.match(warnings.join(" "), /Region\.editNoScene/);
});

test("saving a working copy writes it back into its item without asking, with the size of a square, and removes the copy", async () => {
  const written = [];
  const own = { documentName: "Item", type: "region", uuid: "Compendium.world.regions.Item.e1", name: "Glade", update: async (changes) => { written.push(changes); } };
  registry.set(own.uuid, own);
  const copy = { name: "Glade", parent: { grid: { size: 100 } }, getFlag: (_scope, key) => (key === "editing" ? own.uuid : undefined), toObject: () => ({ name: "Glade", shapes: [{ type: "circle", x: 9, y: 9, radius: 200 }], behaviors: [] }), delete: async () => { copy.deleted = true; } };
  const saved = await saveRegionToCompendium(copy);
  assert.strictEqual(saved, own);
  assert.deepStrictEqual([written.length, written[0].system.shapes.length, written[0].system.shapes[0].radius, written[0].system.gridSize], [1, 1, 200, 100]);
  assert.strictEqual(copy.deleted, true);
});

test("a new region made from a saved configuration does not carry the grid size along", () => {
  assert.strictEqual("gridSize" in regionDataAt(trapConfig(), { x: 0, y: 0 }), false);
  assert.strictEqual(trapConfig().gridSize, 100);
  assert.strictEqual("gridSize" in regionConfigOf({ name: "x", shapes: [], behaviors: [] }), false, "no grid, none kept");
});

test("the Do list of a placed action: a message and a saved region, on a container actor and on an item alike", () => {
  const placed = { ...ACTION_DEFAULTS, id: "p", kind: ACTION_KIND_ADD_REGION, when: "placed", regionEntry: "R1" };
  const kindsOf = (document) => prepareActionsPanel(document, undefined, { regions: [{ uuid: "R1", name: "Glade" }] }).rows[0].kind.options.map(option => option.value).sort();
  assert.deepStrictEqual(kindsOf({ documentName: "Actor", type: "container", effects: [], _source: { system: { actions: [placed] } } }), ["addRegion", "change", "message"]);
  assert.deepStrictEqual(kindsOf({ documentName: "Item", type: "gear", effects: [], _source: { system: { actions: [placed] } } }), ["addRegion", "change", "message"]);
});

// ---- a chest that is opened (inspected) makes its saved region around its own token, once
test("an opened chest places its saved region around its own token, not around whoever opened it, and only once", async () => {
  entryOf();
  globalThis.canvas = { scene: { id: "s1" } };
  const chest = groupChest([]);
  chest.getActiveTokens = () => [{ center: { x: 700, y: 400 } }];
  const action = { ...ACTION_DEFAULTS, id: "i1", kind: ACTION_KIND_ADD_REGION, when: "inspected", regionEntry: "Compendium.world.regions.Item.e1" };
  const opener = standing(10, 10);
  assert.strictEqual(await addRegionAction({ item: chest, run: newRun(null) }, action, opener), "done");
  assert.deepStrictEqual(regionCenter(created[0].data.shapes), { x: 700, y: 400 });
  assert.deepStrictEqual(chest.flags.regions, [created[0].uuid], "the chest remembers it");
  assert.strictEqual(await addRegionAction({ item: chest, run: newRun(null) }, action, opener), "skipped", "the next one who opens it makes none");
  assert.strictEqual(created.length, 1);
  registry.delete(created[0].uuid);
  assert.strictEqual(await addRegionAction({ item: chest, run: newRun(null) }, action, opener), "done", "when its region is gone it makes a new one");
  assert.strictEqual(created.length, 2);
});

test("an opened item, which has no token of its own, places the region where the one who opened it stands; the Do list of inspected offers the saved region on an actor", async () => {
  entryOf();
  globalThis.canvas = { scene: { id: "s1" } };
  const lamp = { documentName: "Item", name: "Lamp", uuid: "Item.lamp", getFlag: () => undefined, setFlag: async () => {} };
  const action = { ...ACTION_DEFAULTS, id: "i2", kind: ACTION_KIND_ADD_REGION, when: "inspected", regionEntry: "Compendium.world.regions.Item.e1" };
  assert.strictEqual(await addRegionAction({ item: lamp, run: newRun(null) }, action, standing(300, 200)), "done");
  assert.deepStrictEqual(regionCenter(created[0].data.shapes), { x: 300, y: 200 });
  const chest = { documentName: "Actor", type: "container", effects: [], _source: { system: { actions: [{ ...action, id: "i3" }] } } };
  const kinds = prepareActionsPanel(chest, undefined, { regions: [{ uuid: "R1", name: "Glade" }] }).rows[0].kind.options.map(option => option.value);
  assert.ok(kinds.includes("addRegion") && kinds.includes("message"));
});

// ---- the region item: its fields and its configuration are the same thing seen two ways
const withOther = () => regionConfigOf({
  name: "Mixed", color: "#112233", visibility: 2, elevation: { bottom: 0, top: 10 },
  shapes: [{ type: "rectangle", x: 0, y: 0, width: 300, height: 200 }, { type: "circle", x: 50, y: 50, radius: 20, hole: true }],
  behaviors: [
    { type: "step", name: "Pit", system: { when: "stopped", who: "players", frequency: "once", pause: true, actions: [{ ...ACTION_DEFAULTS, id: "a", kind: "message", message: "Splat" }], spent: true, events: ["tokenEnter"] } },
    { type: "teleportToken", name: "Away", disabled: true, system: { destination: "Scene.s9.Region.r9" } }
  ]
}, 100);

test("regionSystemOf and regionConfigFromSystem: a behavior of the system becomes real fields, any other keeps its settings, and nothing is lost on the way back", () => {
  const system = regionSystemOf(withOther());
  assert.deepStrictEqual([system.color, system.gridSize, system.extra], ["#112233", 100, { visibility: 2, elevation: { bottom: 0, top: 10 } }]);
  assert.deepStrictEqual(system.behaviors[0], { type: "step", name: "Pit", disabled: false, when: "stopped", who: "players", frequency: "once", pause: true, actions: [{ ...ACTION_DEFAULTS, id: "a", kind: "message", message: "Splat" }], other: {} });
  assert.deepStrictEqual(system.behaviors[1], { type: "teleportToken", name: "Away", disabled: true, other: { destination: "Scene.s9.Region.r9" } });
  const back = regionConfigFromSystem(system);
  assert.deepStrictEqual(back.shapes, withOther().shapes);
  assert.deepStrictEqual(back.behaviors[0].system, { when: "stopped", who: "players", frequency: "once", pause: true, actions: [{ ...ACTION_DEFAULTS, id: "a", kind: "message", message: "Splat" }] });
  assert.deepStrictEqual(back.behaviors[1], { type: "teleportToken", name: "Away", disabled: true, system: { destination: "Scene.s9.Region.r9" } });
  assert.deepStrictEqual([back.visibility, back.elevation], [2, { bottom: 0, top: 10 }]);
  const data = regionDataAt(back, { x: 1000, y: 1000 });
  assert.strictEqual("gridSize" in data, false, "a new region does not get the grid size");
  assert.deepStrictEqual(regionCenter(data.shapes), { x: 1000, y: 1000 });
});

test("regionSystemOf: a configuration with no grid or look gets sensible fields, and the data of the item stays a copy", () => {
  const system = regionSystemOf({ name: "Bare", shapes: [], behaviors: [] });
  assert.deepStrictEqual([system.gridSize, typeof system.color, system.shapes, system.behaviors, system.extra], [100, "string", [], [], {}]);
  const config = withOther();
  const made = regionSystemOf(config);
  made.shapes[0].width = 1;
  assert.strictEqual(config.shapes[0].width, 300, "changing the item data does not change the configuration it came from");
});

test("shapeText: a shape in squares when the grid is known, just its kind when it is not; a hole says so", () => {
  const t = (key, data) => (data ? `${key}${JSON.stringify(data)}` : key);
  assert.strictEqual(shapeText({ type: "circle", radius: 100 }, 100, t), 'shapeCircle{"n":2}');
  assert.strictEqual(shapeText({ type: "circle", radius: 100 }, null, t), "shapeCircleBare");
  assert.strictEqual(shapeText({ type: "rectangle", width: 300, height: 150 }, 100, t), 'shapeRectangle{"w":3,"h":1.5}');
  assert.strictEqual(shapeText({ type: "polygon", points: [] }, 100, t), "shapePolygon");
  assert.strictEqual(shapeText({ type: "ellipse", hole: true }, 100, t), "shapeEllipse hole");
  assert.strictEqual(shapeText({ type: "mystery" }, 100, t), "shapeOther");
});

test("buildRegionSheet: the shapes in words, each behavior of the system with its roll-downs and its own Actions panel, any other as a note", () => {
  const item = { system: { color: "#112233", gridSize: 100, shapes: [{ type: "circle", radius: 50 }], behaviors: regionSystemOf(withOther()).behaviors } };
  const view = buildRegionSheet(item, { localize: (key) => key, format: (key, data) => (data ? `${key}${JSON.stringify(data)}` : key), panelOf: (index) => ({ path: `system.behaviors.${index}.actions` }) });
  assert.deepStrictEqual(view.shapes, ['SCARMARK.RegionSheet.shapeCircle{"n":1}']);
  const [mine, other] = view.behaviors;
  assert.deepStrictEqual([mine.mine, mine.prefix, mine.panel.path, mine.pause], [true, "system.behaviors.0", "system.behaviors.0.actions", true]);
  assert.deepStrictEqual(mine.whenOptions.filter(entry => entry.selected).map(entry => entry.value), ["stopped"]);
  assert.deepStrictEqual(mine.whoOptions.filter(entry => entry.selected).map(entry => entry.value), ["players"]);
  assert.deepStrictEqual(mine.frequencyOptions.filter(entry => entry.selected).map(entry => entry.value), ["once"]);
  assert.deepStrictEqual([other.mine, other.panel, other.disabled, other.whenOptions], [false, null, true, []]);
  assert.match(other.otherText, /otherBehavior\{"type":"teleportToken"\}/);
});

test("the Actions panel of a region item offers one trigger, the one of a region, and picks it for a new action; the behavior's actions are read at their own path", () => {
  const item = { documentName: "Item", type: "region", effects: [], _source: { system: { behaviors: [{ type: "step", actions: [{ ...ACTION_DEFAULTS, id: "x", kind: "message", message: "Hi", when: "region" }] }] } } };
  const panel = prepareActionsPanel(item, "system.behaviors.0.actions", {});
  assert.deepStrictEqual(panel.rows.map(row => row.when.options.map(entry => entry.value)), [["region"]]);
  assert.strictEqual(panel.path, "system.behaviors.0.actions");
  assert.strictEqual(panel.rows[0].message.name, "system.behaviors.0.actions.0.message", "its fields are saved at that path");
});

test("a saved region is not put on an actor", () => {
  assert.strictEqual(refuseRegionOnActor({ type: "region", parent: { documentName: "Actor" } }), false);
  assert.match(warnings.join(" "), /Region\.notOnActor/);
  assert.strictEqual(refuseRegionOnActor({ type: "region", parent: null }), true, "in a compendium or the Items directory it is fine");
  assert.strictEqual(refuseRegionOnActor({ type: "gear", parent: { documentName: "Actor" } }), true);
});
