// Saving to a compendium: the compendium an effect is offered first (the system compendium of its kind), the one-name-one-library-effect rule of effects, and the overwrite of an action entry.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { defaultEffectPack, saveActionToCompendium, saveEffectToCompendium } from "../module/helpers/save-to-compendium.mjs";

const effectOn = (parent) => ({ parent });

test("save to compendium: an effect goes first to the system compendium of its kind", () => {
  assert.strictEqual(defaultEffectPack(effectOn({ documentName: "Item", type: "weapon" })), "scarmark.weapon-effects");
  assert.strictEqual(defaultEffectPack(effectOn({ documentName: "Item", type: "armor" })), "scarmark.armor-effects");
  assert.strictEqual(defaultEffectPack(effectOn({ documentName: "Item", type: "gear" })), "scarmark.character-effects");
  assert.strictEqual(defaultEffectPack(effectOn({ documentName: "Item", type: "injury" })), "scarmark.character-effects");
  assert.strictEqual(defaultEffectPack(effectOn({ documentName: "Actor", type: "character" })), "scarmark.character-effects");
  assert.strictEqual(defaultEffectPack(effectOn(null)), "scarmark.character-effects");
  assert.strictEqual(defaultEffectPack({ parent: null, flags: { scarmark: { effectType: "wound" } } }), "scarmark.character-effects", "a library effect by the kind it says");
  assert.strictEqual(defaultEffectPack({ parent: { documentName: "Item", type: "trait" }, transfer: true }), "scarmark.character-effects");
});

const PACKAGE_TYPE_WORLD = "world";

/** A compendium pack fake: documentName/locked/collection as asked, an index of what it already holds, and documents getDocument can fetch (added with addDoc). */
function fakePack(collection, { locked = false, documentName = "Item" } = {}) {
  const docs = new Map();
  return {
    collection, documentName, locked,
    metadata: { label: collection, packageType: PACKAGE_TYPE_WORLD, packageName: String(collection).split(".")[0] },
    get index() { return [...docs.values()].map((doc) => ({ _id: doc.id, name: doc.name, uuid: doc.uuid })); },
    getIndex: async () => [...docs.values()].map((doc) => ({ _id: doc.id, name: doc.name })),
    getDocument: async (id) => docs.get(id) ?? null,
    addDoc(doc) { docs.set(doc.id, doc); return doc; }
  };
}

/** game.packs: an array (askPack filters it) with a .get(collection) too (both askPack and findByName's caller need it). */
const gamePacks = (...packs) => Object.assign([...packs], { get: (collection) => packs.find((pack) => pack.collection === collection) });

/** The DialogV2.prompt stub for askPack: as if the user picked this pack and pressed Save. */
function promptPack(pack) {
  return async (config) => {
    const form = { elements: { namedItem: () => ({ value: pack.collection }) } };
    return config.ok.callback({}, { form });
  };
}

/** An action compendium entry already in the pack: one action, with its own id. */
function fakeActionEntry(id, name, actionId = "orig-action-id") {
  const updates = [];
  return {
    id, uuid: `Compendium.world.actions.Item.${id}`, name, documentName: "Item", type: "action",
    _source: { system: { actions: [{ id: actionId, name: "", kind: "message", when: "used", message: "old" }] } },
    update: async (data) => { updates.push(data); },
    updates
  };
}

/** An effect compendium entry already in the pack. */
function fakeEffectEntry(id, name) {
  const updates = [];
  return {
    id, uuid: `Compendium.world.effects.ActiveEffect.${id}`, name, documentName: "ActiveEffect",
    _source: { name, changes: [] },
    toObject() { return structuredClone(this._source); },
    update: async (data) => { updates.push(data); },
    updates
  };
}

test("saveActionToCompendium: no entry of that name yet creates one, as before", async () => {
  const saved = { packs: globalThis.game.packs, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, prompt: globalThis.foundry.applications.api.DialogV2.prompt, wait: globalThis.foundry.applications.api.DialogV2.wait, savedItem: globalThis.Item };
  const pack = fakePack("world.actions");
  globalThis.game.packs = gamePacks(pack);
  globalThis.game.items = [];
  globalThis.game.actors = [];
  globalThis.game.scenes = [];
  globalThis.foundry.applications.api.DialogV2.prompt = promptPack(pack);
  globalThis.foundry.utils.deepClone = structuredClone;
  globalThis.foundry.utils.randomID = (() => { let n = 0; return () => `r${++n}`; })();
  const created = [];
  globalThis.Item = { implementation: { create: async (data, options) => { created.push({ data, options }); return { ...data, id: "new1" }; } } };
  try {
    const document = { effects: { get: () => undefined } };
    const action = { name: "Fresh entry", kind: "message", message: "hi", effect: "", source: "", sourceId: "" };
    const entry = await saveActionToCompendium(document, action);
    assert.strictEqual(entry.id, "new1");
    assert.strictEqual(created.length, 1);
    assert.strictEqual(created[0].data.name, "Fresh entry");
  } finally {
    globalThis.game.packs = saved.packs;
    globalThis.game.items = saved.items;
    globalThis.game.actors = saved.actors;
    globalThis.game.scenes = saved.scenes;
    globalThis.foundry.applications.api.DialogV2.prompt = saved.prompt;
    globalThis.foundry.applications.api.DialogV2.wait = saved.wait;
    globalThis.Item = saved.savedItem;
  }
});

test("saveActionToCompendium: a name already in the pack asks; overwrite keeps the entry's own action id and syncs its copies; new saves a second entry; cancel changes nothing", async () => {
  const saved = { packs: globalThis.game.packs, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, prompt: globalThis.foundry.applications.api.DialogV2.prompt, wait: globalThis.foundry.applications.api.DialogV2.wait, savedItem: globalThis.Item };
  const pack = fakePack("world.actions");
  const entry = pack.addDoc(fakeActionEntry("e1", "Sharpen"));
  globalThis.game.packs = gamePacks(pack);
  globalThis.game.items = [];
  globalThis.game.actors = [];
  globalThis.game.scenes = [];
  globalThis.foundry.applications.api.DialogV2.prompt = promptPack(pack);
  globalThis.foundry.utils.deepClone = structuredClone;
  globalThis.foundry.utils.randomID = (() => { let n = 0; return () => `r${++n}`; })();
  let choice = "overwrite";
  globalThis.foundry.applications.api.DialogV2.wait = async () => choice;
  const created = [];
  globalThis.Item = { implementation: { create: async (data) => { created.push(data); return { ...data, id: "new2" }; } } };
  try {
    const document = { effects: { get: () => undefined } };
    const action = { name: "Sharpen", kind: "message", message: "sharpened", effect: "", source: "", sourceId: "" };

    const overwritten = await saveActionToCompendium(document, action);
    assert.strictEqual(overwritten, entry);
    assert.strictEqual(entry.updates.length, 1);
    assert.strictEqual(entry.updates[0]["system.actions"][0].id, "orig-action-id", "the entry's own action id is kept, so its copies stay linked");
    assert.strictEqual(entry.updates[0]["system.actions"][0].message, "sharpened");
    assert.strictEqual(created.length, 0, "nothing new was created");

    choice = "new";
    const separate = await saveActionToCompendium(document, action);
    assert.strictEqual(created.length, 1, "a second, separate entry");
    assert.strictEqual(separate.id, "new2");
    assert.strictEqual(entry.updates.length, 1, "the existing entry was not touched again");

    choice = null;
    const cancelled = await saveActionToCompendium(document, action);
    assert.strictEqual(cancelled, null);
    assert.strictEqual(entry.updates.length, 1);
    assert.strictEqual(created.length, 1);
  } finally {
    globalThis.game.packs = saved.packs;
    globalThis.game.items = saved.items;
    globalThis.game.actors = saved.actors;
    globalThis.game.scenes = saved.scenes;
    globalThis.foundry.applications.api.DialogV2.prompt = saved.prompt;
    globalThis.foundry.applications.api.DialogV2.wait = saved.wait;
    globalThis.Item = saved.savedItem;
  }
});

test("saveEffectToCompendium: a name already in any effect compendium can only be overwritten there, in place (the entry's uuid, which its copies remember, never changes)", async () => {
  const saved = { packs: globalThis.game.packs, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, wait: globalThis.foundry.applications.api.DialogV2.wait, prompt: globalThis.foundry.applications.api.DialogV2.prompt, fromUuid: globalThis.fromUuid };
  const pack = fakePack("world.effects", { documentName: "ActiveEffect" });
  const other = fakePack("scarmark.weapon-effects", { documentName: "ActiveEffect" });
  const entry = pack.addDoc(fakeEffectEntry("f1", "Keen edge"));
  globalThis.game.packs = gamePacks(other, pack);
  globalThis.fromUuid = async (uuid) => (uuid === entry.uuid ? entry : null);
  let prompted = false;
  globalThis.game.items = [];
  globalThis.game.actors = [];
  globalThis.game.scenes = [];
  globalThis.foundry.applications.api.DialogV2.prompt = async (config) => { prompted = true; return promptPack(other)(config); };
  globalThis.foundry.utils.deepClone = structuredClone;
  globalThis.foundry.utils.randomID = (() => { let n = 0; return () => `r${++n}`; })();
  globalThis.foundry.applications.api.DialogV2.wait = async () => "overwrite";
  try {
    const uuidBefore = entry.uuid;
    const effect = { name: "KEEN  edge", toObject: () => ({ name: "Keen edge", changes: [{ key: "system.itemMods.impact.edged", type: "add", value: 3 }], flags: {} }) };
    const result = await saveEffectToCompendium(effect);
    assert.strictEqual(result, entry);
    assert.strictEqual(prompted, false, "no compendium is asked for: the name already belongs to the entry in world.effects");
    assert.strictEqual(entry.uuid, uuidBefore, "overwriting updates the same document; it never gets a new uuid");
    assert.deepStrictEqual(entry.updates[0].changes, [{ key: "system.itemMods.impact.edged", type: "add", value: 3 }]);
  } finally {
    globalThis.game.packs = saved.packs;
    globalThis.game.items = saved.items;
    globalThis.game.actors = saved.actors;
    globalThis.game.scenes = saved.scenes;
    globalThis.foundry.applications.api.DialogV2.wait = saved.wait;
    globalThis.foundry.applications.api.DialogV2.prompt = saved.prompt;
    globalThis.fromUuid = saved.fromUuid;
  }
});
