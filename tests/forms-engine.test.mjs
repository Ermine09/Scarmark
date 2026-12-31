// A change of form moves what the form carries and loses nothing (helpers/forms.mjs), with fake actors.
import { test } from "node:test";
import assert from "node:assert";
import "./support/foundry-stub.mjs";
import { applyFormChange, formsOf, activeIdOf } from "../module/helpers/forms.mjs";

globalThis.foundry.data ??= {};
globalThis.foundry.data.operators ??= {};
const ForcedDeletion = (globalThis.foundry.data.operators.ForcedDeletion ??= class ForcedDeletion {});
globalThis.game.scenes = [];
globalThis.game.combats = [];
globalThis.foundry.utils.deepClone ??= (value) => structuredClone(value);
const clone = (value) => structuredClone(value);
const FORMS = "forms";

/** Apply Foundry-style update data (dotted keys, a ForcedDeletion deletes) to a plain object. */
function applyUpdate(target, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop();
    const holder = keys.reduce((at, key) => (at[key] ??= {}), target);
    if (value instanceof ForcedDeletion) delete holder[last];
    else holder[last] = clone(value);
  }
}

/** Foundry writes into the options of a call (the parent, the updates): a call that is handed options an earlier call already used fails there ("Actor is not a valid embedded Document within the Actor Document"). The fakes do the same. */
const used = (operation) => {
  assert.ok(operation && !("parent" in operation), "a write was given options that an earlier write already used");
  operation.parent = {};
};

class Collection extends Map { map(fn) { return [...this.values()].map(fn); } }
const flagsOf = (data) => ({ getFlag: (scope, key) => data.flags?.[scope]?.[key], toObject: () => clone(data) });
const piece = (data) => ({ id: data._id, type: data.type, system: data.system ?? {}, ...flagsOf(data), _data: data });

function actor(id, { system = {}, flags = {}, items = [], effects = [], failCreate = false } = {}) {
  const self = { id, name: id, img: `${id}.png`, prototypeToken: { actorLink: true, toObject: () => ({ name: id, actorLink: true, texture: { src: `${id}.webp` }, width: 1, height: 1 }) }, _source: { system: clone(system), flags: clone(flags) }, items: new Collection(), effects: new Collection(), failCreate };
  const add = (collection, data) => collection.set(data._id, piece(clone(data)));
  items.forEach(data => add(self.items, data));
  effects.forEach(data => add(self.effects, data));
  self.getFlag = (scope, key) => self._source.flags[scope]?.[key];
  self.setFlag = async (scope, key, value) => { (self._source.flags[scope] ??= {})[key] = clone(value); };
  self.update = async (changes, operation) => { used(operation); applyUpdate(self._source, changes); };
  const collectionOf = (name) => (name === "Item" ? self.items : self.effects);
  self.createEmbeddedDocuments = async (name, list, operation) => { used(operation); if (!self.failCreate) list.forEach(data => add(collectionOf(name), data)); };
  self.deleteEmbeddedDocuments = async (name, ids, operation) => { used(operation); ids.forEach(docId => collectionOf(name).delete(docId)); };
  self.updateEmbeddedDocuments = async (name, updates, operation) => { used(operation); updates.forEach(({ _id, ...changes }) => {
    const document = collectionOf(name).get(_id);
    applyUpdate(document._data, changes);
    Object.assign(document, flagsOf(document._data));
  }); };
  return self;
}
const gear = (id, extra = {}) => ({ _id: id, type: "gear", system: {}, flags: {}, ...extra });
const injury = (id) => ({ _id: id, type: "injury", system: {}, flags: {} });
const ids = (collection) => [...collection.keys()].sort();

function world(carry, { original = {}, form = {}, second = null } = {}) {
  const origin = actor("human", { ...original, flags: { scarmark: { [FORMS]: { forms: [{ actorId: "bat", carry }, ...(second ? [{ actorId: "wolf", carry: second }] : [])], active: null } } } });
  const bat = actor("bat", { ...form, flags: { scarmark: { [FORMS]: { origin: "human", carry } } } });
  const wolf = actor("wolf", { flags: { scarmark: { [FORMS]: { origin: "human", carry: second ?? [] } } } });
  globalThis.game.actors = new Map([["human", origin], ["bat", bat], ["wolf", wolf]]);
  return { origin, bat, wolf };
}

test("a vampire takes its gear and wounds along, keeps its own gear, and brings a new wound back", async () => {
  const { origin, bat } = world(["gear", "wounds"], { original: { items: [gear("g1"), gear("g2", { system: { container: "g1" } }), injury("w0")] }, form: { items: [gear("own")] } });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual(ids(origin.items), []);
  assert.deepStrictEqual(ids(bat.items), ["g1", "g2", "own", "w0"]);
  assert.strictEqual(bat.items.get("g2").system.container, "g1");
  assert.strictEqual(origin.getFlag("scarmark", FORMS).active, "bat");
  bat.createEmbeddedDocuments("Item", [injury("w1")], {});
  await applyFormChange({ originalId: "human", toId: "human" });
  assert.deepStrictEqual(ids(origin.items), ["g1", "g2", "w0", "w1"]);
  assert.deepStrictEqual(ids(bat.items), ["own"]);
  assert.strictEqual(origin.getFlag("scarmark", FORMS).active, null);
  assert.strictEqual(origin.getFlag("scarmark", "formPending"), undefined);
});

test("a werewolf leaves its gear with the human form but takes its wounds", async () => {
  const { origin, bat } = world(["wounds"], { original: { items: [gear("g1"), injury("w0")] } });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual(ids(origin.items), ["g1"]);
  assert.deepStrictEqual(ids(bat.items), ["w0"]);
  await applyFormChange({ originalId: "human", toId: "human" });
  assert.deepStrictEqual(ids(origin.items), ["g1", "w0"]);
});

test("borrowed attributes: the form gets the current ones and gets its own back when the character leaves", async () => {
  const { origin, bat } = world(["attributes"], { original: { system: { attributes: { str: { base: 10 } } } }, form: { system: { attributes: { str: { base: 30 } } } } });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.strictEqual(bat._source.system.attributes.str.base, 10);
  bat._source.system.attributes.str.base = 12;
  await applyFormChange({ originalId: "human", toId: "human" });
  assert.strictEqual(origin._source.system.attributes.str.base, 12);
  assert.strictEqual(bat._source.system.attributes.str.base, 30);
});

test("effects move with the character when the list carries them", async () => {
  const { origin, bat } = world(["effects"], { original: { effects: [{ _id: "e1", flags: {} }] } });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual([ids(origin.effects), ids(bat.effects)], [[], ["e1"]]);
});

test("nothing is removed when the pieces did not arrive", async () => {
  const { origin, bat } = world(["gear"], { original: { items: [gear("g1")] } });
  bat.failCreate = true;
  await assert.rejects(applyFormChange({ originalId: "human", toId: "bat" }));
  assert.deepStrictEqual(ids(origin.items), ["g1"]);
  assert.ok(origin.getFlag("scarmark", "formPending"));
  bat.failCreate = false;
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual([ids(origin.items), ids(bat.items)], [[], ["g1"]]);
  assert.strictEqual(origin.getFlag("scarmark", "formPending"), undefined);
});

test("from one form to another goes through the original and loses nothing", async () => {
  const { origin, bat, wolf } = world(["gear", "wounds"], { original: { items: [gear("g1"), injury("w0")] }, second: ["wounds"] });
  await applyFormChange({ originalId: "human", toId: "bat" });
  await applyFormChange({ originalId: "human", toId: "wolf" });
  assert.deepStrictEqual([ids(origin.items), ids(bat.items), ids(wolf.items)], [["g1"], [], ["w0"]]);
  assert.strictEqual(origin.getFlag("scarmark", FORMS).active, "wolf");
});

test("the tokens of the sheet the character left follow it, with the look of the new one", async () => {
  const { origin } = world(["wounds"]);
  const updates = [];
  const token = { id: "t1", actorId: "human" };
  globalThis.game.scenes = [{ tokens: { filter: (fn) => [token].filter(fn) }, updateEmbeddedDocuments: async (name, list) => updates.push(...list) }];
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual(updates, [{ _id: "t1", actorId: "bat", actorLink: true, name: "bat", texture: { src: "bat.webp" }, width: 1, height: 1 }]);
  globalThis.game.scenes = [];
  assert.strictEqual(origin.getFlag("scarmark", FORMS).active, "bat");
});

test("borrowed skills: a skill the form has and the original lacks is gone while borrowed and back afterwards", async () => {
  const { origin, bat } = world(["skills"], { original: { system: { skills: { swim: { level: 2 } } } }, form: { system: { skills: { bite: { level: 5 } } } } });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual(Object.keys(bat._source.system.skills), ["swim"]);
  await applyFormChange({ originalId: "human", toId: "human" });
  assert.deepStrictEqual(Object.keys(bat._source.system.skills), ["bite"]);
  assert.deepStrictEqual(Object.keys(origin._source.system.skills), ["swim"]);
});

test("a form whose token has no picture shows its portrait, and with none the token keeps its picture", async () => {
  const { bat } = world(["wounds"]);
  const updates = [];
  globalThis.game.scenes = [{ tokens: { filter: (fn) => [{ id: "t1", actorId: "human" }].filter(fn) }, updateEmbeddedDocuments: async (name, list) => updates.push(...list) }];
  bat.prototypeToken.toObject = () => ({ name: "bat", actorLink: true, texture: { src: null }, width: 1, height: 1 });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.strictEqual(updates[0].texture.src, "bat.png");
  bat.img = "";
  await applyFormChange({ originalId: "human", toId: "human" });
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.ok(!("texture" in updates.at(-1)));
  globalThis.game.scenes = [];
});

test("a form whose sheet was deleted is no form: it is not listed and holds nobody", async () => {
  const { origin } = world(["wounds"]);
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual([formsOf(origin).length, activeIdOf(origin)], [1, "bat"]);
  globalThis.game.actors.delete("bat");
  assert.deepStrictEqual([formsOf(origin).length, activeIdOf(origin)], [0, "human"]);
});

test("a token left on the wrong sheet is put right even when the marker already says the character is there", async () => {
  const { origin } = world(["wounds"]);
  await applyFormChange({ originalId: "human", toId: "bat" });
  const updates = [];
  const tokens = [{ id: "t1", actorId: "human" }, { id: "t2", actorId: "bat" }];
  globalThis.game.scenes = [{ tokens: { filter: (fn) => tokens.filter(fn) }, updateEmbeddedDocuments: async (name, list) => updates.push(...list) }];
  await applyFormChange({ originalId: "human", toId: "bat" });
  assert.deepStrictEqual(updates.map(update => [update._id, update.actorId]), [["t1", "bat"]]);
  assert.strictEqual(origin.getFlag("scarmark", FORMS).active, "bat");
  globalThis.game.scenes = [];
});
