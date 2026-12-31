// saveItemToCompendium (helpers/save-to-compendium.mjs): where an item is offered to be saved, the plain copy that is made, the overwrite of an entry of the same name, cancel and failure, plus the report of a failed copy sync after an overwrite of an action entry (tests/save-to-compendium.test.mjs covers the action and effect parts).
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { saveItemToCompendium, saveActionToCompendium } from "../module/helpers/save-to-compendium.mjs";

const saved = {};
let notes;
let prompts;
let pick;
let overwriteChoice;
let created;
let documents;

/** A compendium pack: `docs` are the entries it holds, `locked` packs are never offered. */
function fakePack(collection, { locked = false, documentName = "Item", label = collection } = {}) {
  const docs = new Map();
  const pack = {
    collection, documentName, locked, configured: [],
    metadata: { label, packageType: "world", packageName: collection.split(".")[0] },
    get index() { return [...docs.values()].map(doc => ({ _id: doc.id, name: doc.name, uuid: doc.uuid })); },
    getIndex: async () => [...docs.values()].map(doc => ({ _id: doc.id, name: doc.name })),
    getDocument: async id => docs.get(id) ?? null,
    configure: async change => { pack.configured.push(change); pack.locked = change.locked; },
    addDoc(doc) { docs.set(doc.id, doc); return doc; }
  };
  return pack;
}

/** An entry already in a compendium: records what update was asked and applies it to its own copy of the data. */
function fakeEntry(id, name, extra = {}) {
  const entry = {
    id, name, uuid: `Compendium.world.gear.Item.${id}`, documentName: "Item", updates: [], failWith: null, embedded: [], effects: [],
    async update(data) { if (entry.failWith) throw entry.failWith; entry.updates.push(data); },
    async createEmbeddedDocuments(...args) { entry.embedded.push(["create", ...args]); },
    async updateEmbeddedDocuments(...args) { entry.embedded.push(["update", ...args]); },
    async deleteEmbeddedDocuments(...args) { entry.embedded.push(["delete", ...args]); },
    ...extra
  };
  return entry;
}

/** The item being saved: a character's gear in a container, with its own effect. */
function itemOf(type = "gear", overrides = {}) {
  const data = {
    _id: "i1", name: "Silver dagger", type, img: "icons/dagger.svg", folder: "fold1", ownership: { default: 3 }, sort: 500, _stats: { compendiumSource: null },
    system: { quantity: 2, container: "box1", tags: ["blade"] }, flags: { scarmark: { mark: 1 } },
    effects: [{ _id: "e1", name: "Silvered", changes: [{ key: "system.x", type: "add", value: 1 }] }],
    ...overrides
  };
  return { name: data.name, type: data.type, toObject: () => structuredClone(data) };
}

const gamePacks = (...packs) => Object.assign([...packs], { get: collection => packs.find(pack => pack.collection === collection) });

/** The dialog answers: the pack picked (a function of the options shown), and the overwrite choice. */
function installDialogs() {
  const api = globalThis.foundry.applications.api;
  api.DialogV2.prompt = async config => {
    prompts.push(config);
    const value = typeof pick === "function" ? pick() : pick;
    if (value === null) return null;
    return config.ok.callback({}, { form: { elements: { namedItem: () => ({ value }) } } });
  };
  api.DialogV2.wait = async config => { documents.push(config); return overwriteChoice; };
}

beforeEach(() => {
  const api = globalThis.foundry.applications.api;
  Object.assign(saved, { packs: globalThis.game.packs, prompt: api.DialogV2.prompt, wait: api.DialogV2.wait, Item: globalThis.Item, ui: globalThis.ui.notifications, deepClone: globalThis.foundry.utils.deepClone, randomID: globalThis.foundry.utils.randomID, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, fromUuid: globalThis.fromUuid, documents: globalThis.foundry.documents });
  notes = [];
  prompts = [];
  documents = [];
  created = [];
  overwriteChoice = "overwrite";
  globalThis.game.items = [];
  globalThis.game.actors = [];
  globalThis.game.scenes = [];
  globalThis.foundry.utils.deepClone = structuredClone;
  let n = 0;
  globalThis.foundry.utils.randomID = () => `r${++n}`;
  globalThis.ui.notifications = { info: message => notes.push(["info", message]), warn: message => notes.push(["warn", message]), error: message => notes.push(["error", message]) };
  globalThis.Item = { implementation: { create: async (data, options) => { created.push({ data, options }); return { ...data, id: "new1" }; } } };
  installDialogs();
  mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.restoreAll();
  const api = globalThis.foundry.applications.api;
  Object.assign(globalThis.game, { packs: saved.packs, items: saved.items, actors: saved.actors, scenes: saved.scenes });
  api.DialogV2.prompt = saved.prompt;
  api.DialogV2.wait = saved.wait;
  globalThis.Item = saved.Item;
  globalThis.ui.notifications = saved.ui;
  globalThis.foundry.utils.deepClone = saved.deepClone;
  globalThis.foundry.utils.randomID = saved.randomID;
  globalThis.fromUuid = saved.fromUuid;
  globalThis.foundry.documents = saved.documents;
});

test("saveItemToCompendium: no item is nothing to save, and no dialog opens", async () => {
  assert.equal(await saveItemToCompendium(null), null);
  assert.equal(await saveItemToCompendium(undefined), null);
  assert.equal(prompts.length, 0);
});

test("saveItemToCompendium: only unlocked world compendiums of items are offered, the one of the item's kind selected", async () => {
  const weapons = fakePack("world.weapons");
  const gear = fakePack("world.gear");
  const locked = fakePack("world.locked", { locked: true });
  const effects = fakePack("world.effects", { documentName: "ActiveEffect" });
  const system = fakePack("scarmark.weapons");
  globalThis.game.packs = gamePacks(system, locked, effects, gear, weapons);
  pick = "world.weapons";
  await saveItemToCompendium(itemOf("weapon"));
  assert.equal(prompts.length, 1);
  const html = prompts[0].content;
  assert.match(html, /<option value="world\.gear">/);
  assert.match(html, /<option value="world\.weapons" selected>/);
  assert.equal(html.includes("world.locked"), false);
  assert.equal(html.includes("world.effects"), false);
  assert.equal(html.includes("scarmark.weapons"), false, "a system compendium is locked, so not offered");
  assert.equal(html.includes("__new__"), false, "the usual compendium exists, nothing to make");
  assert.equal(prompts[0].window.title, 'SCARMARK.Compendium.title{"name":"Silver dagger"}');
});

test("saveItemToCompendium: a trap goes first to the traps compendium", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear"), fakePack("world.traps"));
  pick = null;
  await saveItemToCompendium({ ...itemOf("gear"), system: { isTrap: true } });
  assert.match(prompts[0].content, /<option value="world\.traps" selected>/);
});

test("saveItemToCompendium: each type goes first to the compendium it belongs to, an unknown type to gear", async () => {
  const names = ["gear", "bags", "weapons", "armor", "racial-traits", "skills", "invocations"];
  globalThis.game.packs = gamePacks(...names.map(name => fakePack(`world.${name}`)));
  pick = null;
  const expected = { gear: "gear", potion: "gear", container: "bags", weapon: "weapons", missile: "weapons", armor: "armor", trait: "racial-traits", skill: "skills", invocation: "invocations", region: "gear" };
  for (const [type, name] of Object.entries(expected)) {
    prompts.length = 0;
    await saveItemToCompendium(itemOf(type));
    assert.ok(prompts[0].content.includes(`<option value="world.${name}" selected>`), `${type} -> ${name}`);
  }
});

test("saveItemToCompendium: the usual compendium missing offers to make it, selected, and picking it makes it and saves into it", async () => {
  const other = fakePack("world.misc");
  globalThis.game.packs = gamePacks(other);
  const made = fakePack("world.gear", { label: "Gear" });
  const makeCalls = [];
  globalThis.foundry.documents = { collections: { CompendiumCollection: { createCompendium: async config => { makeCalls.push(config); return made; } } } };
  pick = "__new__";
  const entry = await saveItemToCompendium(itemOf("gear"));
  assert.match(prompts[0].content, /<option value="__new__" selected>/);
  assert.deepEqual(makeCalls, [{ type: "Item", label: "gear", name: "gear" }]);
  assert.equal(created.length, 1);
  assert.equal(created[0].options.pack, "world.gear");
  assert.equal(entry.id, "new1");
});

test("saveItemToCompendium: the label of a made compendium is the system one's label when there is one", async () => {
  const sys = fakePack("scarmark.gear", { label: "Gear and goods" });
  globalThis.game.packs = gamePacks(sys);
  const makeCalls = [];
  globalThis.foundry.documents = { collections: { CompendiumCollection: { createCompendium: async config => { makeCalls.push(config); return fakePack("world.gear"); } } } };
  pick = "__new__";
  await saveItemToCompendium(itemOf("gear"));
  assert.equal(makeCalls[0].label, "Gear and goods");
});

test("saveItemToCompendium: the usual compendium locked and nothing else to pick warns and saves nothing", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear", { locked: true }));
  pick = "world.gear";
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.equal(prompts.length, 0);
  assert.deepEqual(notes, [["warn", "SCARMARK.Compendium.noPack"]]);
  assert.equal(created.length, 0);
});

test("saveItemToCompendium: a closed dialog saves nothing", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear"));
  pick = null;
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.equal(created.length, 0);
  assert.deepEqual(notes, []);
});

test("saveItemToCompendium: a pack that is no longer there when picked saves nothing", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear"));
  pick = "world.vanished";
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.equal(created.length, 0);
});

test("saveItemToCompendium: a new entry is a plain copy (no id, folder, ownership, sort; out of its container), keeps its effects, and the user is told", async () => {
  const pack = fakePack("world.gear", { label: "My gear" });
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  const entry = await saveItemToCompendium(itemOf("gear"));
  assert.equal(entry.id, "new1");
  assert.equal(created.length, 1);
  const { data, options } = created[0];
  assert.deepEqual(options, { pack: "world.gear" });
  for (const key of ["_id", "folder", "ownership", "sort", "_stats"]) assert.equal(key in data, false, key);
  assert.equal(data.system.container, "");
  assert.equal(data.system.quantity, 2);
  assert.deepEqual(data.system.tags, ["blade"]);
  assert.equal(data.effects.length, 1);
  assert.equal(data.effects[0].name, "Silvered");
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.saved{"name":"Silver dagger","pack":"My gear"}']]);
  assert.equal(documents.length, 0, "no clash, no question");
});

test("saveItemToCompendium: an item with no container field is copied as it is", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear"));
  pick = "world.gear";
  await saveItemToCompendium(itemOf("gear", { system: { quantity: 1 } }));
  assert.deepEqual(created[0].data.system, { quantity: 1 });
});

test("saveItemToCompendium: a name already in the pack (case and spacing ignored) asks; overwrite changes that entry's name, img, system and flags in place", async () => {
  const pack = fakePack("world.gear", { label: "My gear" });
  const entry = pack.addDoc(fakeEntry("g1", "SILVER  dagger"));
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  const result = await saveItemToCompendium(itemOf("gear"));
  assert.equal(result, entry);
  assert.equal(documents.length, 1);
  assert.ok(documents[0].buttons.some(button => button.action === "new"), "an item may also be saved as a new entry");
  assert.equal(entry.updates.length, 1);
  assert.deepEqual(Object.keys(entry.updates[0]).sort(), ["flags", "img", "name", "system"]);
  assert.equal(entry.updates[0].name, "Silver dagger");
  assert.equal(entry.updates[0].img, "icons/dagger.svg");
  assert.equal(entry.updates[0].system.container, "", "out of its container");
  assert.deepEqual(entry.updates[0].flags, { scarmark: { mark: 1 } });
  assert.equal(created.length, 0);
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.saved{"name":"Silver dagger","pack":"My gear"}']]);
});

test("saveItemToCompendium: choosing a new entry saves a second one and leaves the old one alone; cancel changes nothing", async () => {
  const pack = fakePack("world.gear");
  const entry = pack.addDoc(fakeEntry("g1", "Silver dagger"));
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  overwriteChoice = "new";
  const second = await saveItemToCompendium(itemOf("gear"));
  assert.equal(second.id, "new1");
  assert.equal(created.length, 1);
  assert.deepEqual(entry.updates, []);
  overwriteChoice = "cancel";
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  overwriteChoice = null;
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.equal(created.length, 1);
  assert.deepEqual(entry.updates, []);
});

test("saveItemToCompendium: a failed overwrite is reported and nothing is saved", async () => {
  const pack = fakePack("world.gear");
  const entry = pack.addDoc(fakeEntry("g1", "Silver dagger"));
  entry.failWith = new Error("write denied");
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.deepEqual(notes, [["error", 'SCARMARK.Compendium.failed{"error":"write denied"}']]);
  assert.equal(created.length, 0, "a failed overwrite does not fall back to a new entry");
});

test("saveItemToCompendium: a failed create is reported and gives null", async () => {
  globalThis.game.packs = gamePacks(fakePack("world.gear"));
  pick = "world.gear";
  globalThis.Item = { implementation: { create: async () => { throw new Error("quota"); } } };
  assert.equal(await saveItemToCompendium(itemOf("gear")), null);
  assert.deepEqual(notes, [["error", 'SCARMARK.Compendium.failed{"error":"quota"}']]);
});

test("saveItemToCompendium: an entry of another name does not clash", async () => {
  const pack = fakePack("world.gear");
  const other = pack.addDoc(fakeEntry("g2", "Silver dagger +1"));
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  await saveItemToCompendium(itemOf("gear"));
  assert.equal(documents.length, 0);
  assert.equal(created.length, 1);
  assert.deepEqual(other.updates, []);
});

test("saveItemToCompendium: overwriting an entry also writes the embedded effects of the item to it", async () => {
  const pack = fakePack("world.gear");
  const entry = pack.addDoc(fakeEntry("g1", "Silver dagger"));
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  await saveItemToCompendium(itemOf("gear"));
  const inUpdate = entry.updates.some(update => Array.isArray(update.effects) && update.effects.some(effect => effect.name === "Silvered"));
  const inEmbedded = entry.embedded.some(([kind, type, rows]) => (kind === "create" || kind === "update") && type === "ActiveEffect" && rows.some(row => row.name === "Silvered"));
  assert.ok(inUpdate || inEmbedded, "the Silvered effect is on the entry after the overwrite");
});

test("saveItemToCompendium: overwriting removes effects the item no longer has from the entry", async () => {
  const pack = fakePack("world.gear");
  const entry = pack.addDoc(fakeEntry("g1", "Silver dagger", { effects: [{ id: "old1", name: "Old effect" }] }));
  globalThis.game.packs = gamePacks(pack);
  pick = "world.gear";
  await saveItemToCompendium(itemOf("gear", { effects: [] }));
  const inUpdate = entry.updates.some(update => Array.isArray(update.effects) && update.effects.length === 0);
  const inEmbedded = entry.embedded.some(([kind, type, ids]) => kind === "delete" && type === "ActiveEffect" && ids.includes("old1"));
  assert.ok(inUpdate || inEmbedded, "the old effect is gone from the entry");
});

/** An action entry already in the pack whose update changes its own data, so the copy sync sees the new action. */
function actionEntryIn(pack, id, name) {
  const entry = {
    id, name, uuid: `Compendium.world.actions.Item.${id}`, documentName: "Item", type: "action", updates: [],
    _source: { system: { actions: [{ id: "own-id", name, kind: "message", message: "old" }] } },
    async update(data) { entry.updates.push(data); entry._source.system.actions = structuredClone(data["system.actions"]); }
  };
  entry.system = entry._source.system;
  pack.addDoc(entry);
  globalThis.fromUuid = async uuid => (uuid === entry.uuid ? entry : null);
  return entry;
}

/** A world item that holds a linked copy of the entry's action; `fail` makes writing it throw. */
function copyOf(entry, { fail = false } = {}) {
  const item = {
    documentName: "Item", type: "gear", name: "Whetstone", effects: [], updates: [],
    _source: { system: { actions: [{ id: "c1", name: entry.name, kind: "message", message: "old", source: entry.uuid, sourceId: "own-id" }] } },
    async update(data) { if (fail) throw new Error("copy is locked"); item.updates.push(data); }
  };
  return item;
}

test("saveActionToCompendium: overwriting an entry makes its copies the same and tells how many", async () => {
  const pack = fakePack("world.actions", { label: "Actions" });
  const entry = actionEntryIn(pack, "e1", "Sharpen");
  const copy = copyOf(entry);
  globalThis.game.items = [copy];
  globalThis.game.packs = gamePacks(pack);
  pick = "world.actions";
  const result = await saveActionToCompendium({ effects: { get: () => undefined } }, { name: "Sharpen", kind: "message", message: "new text", effect: "", source: "", sourceId: "" });
  assert.equal(result, entry);
  assert.equal(copy.updates.length, 1);
  assert.equal(copy.updates[0]["system.actions"][0].message, "new text");
  assert.equal(copy.updates[0]["system.actions"][0].id, "c1", "the copy keeps its own id");
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.overwritten{"name":"Sharpen","pack":"Actions","copies":1}']]);
});

test("saveActionToCompendium: when a copy could not be made the same after the overwrite, the user is told", async () => {
  const pack = fakePack("world.actions", { label: "Actions" });
  const entry = actionEntryIn(pack, "e1", "Sharpen");
  const copy = copyOf(entry, { fail: true });
  globalThis.game.items = [copy];
  globalThis.game.packs = gamePacks(pack);
  pick = "world.actions";
  await saveActionToCompendium({ effects: { get: () => undefined } }, { name: "Sharpen", kind: "message", message: "new text", effect: "", source: "", sourceId: "" });
  assert.ok(notes.some(([kind]) => kind === "error" || kind === "warn"), "an error or a warning names the copy that failed");
  assert.ok(notes.some(([, message]) => String(message).includes("Whetstone")), "the failed copy is named");
});
