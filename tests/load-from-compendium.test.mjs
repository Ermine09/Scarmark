// "Load from compendium" on an effect and on an action (helpers/load-from-compendium.mjs): the library match by name, the none / same / ambiguous / differs branches, the question, and what is written on Yes, No and a failed update.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { loadEffectFromCompendium, loadActionFromCompendium } from "../module/helpers/load-from-compendium.mjs";
import { FLAGS } from "../module/constants.mjs";

const UUIDS = new Map();
let saved;
let notes;
let asked;
let answer;

const pack = (collection, documentName, entries, label = collection) => ({
  collection, documentName, visible: true, metadata: { label, packageName: collection.split(".")[0] },
  index: entries.map(entry => ({ ...entry, uuid: `Compendium.${collection}.${documentName}.${entry._id}` })),
  getIndex: async () => entries.map(entry => ({ ...entry, uuid: `Compendium.${collection}.${documentName}.${entry._id}` }))
});

/** A library effect in a compendium (what fromUuid answers). */
function libraryEffect(collection, id, data) {
  const uuid = `Compendium.${collection}.ActiveEffect.${id}`;
  const doc = { uuid, name: data.name, documentName: "ActiveEffect", toObject: () => structuredClone(data) };
  UUIDS.set(uuid, doc);
  return doc;
}

/** An action compendium entry in a compendium (what fromUuid answers). */
function actionEntry(collection, id, name, actions) {
  const uuid = `Compendium.${collection}.Item.${id}`;
  const doc = { uuid, name, documentName: "Item", type: "action", _source: { system: { actions: structuredClone(actions) } }, system: { actions } };
  UUIDS.set(uuid, doc);
  return doc;
}

/** An effect of a character: `source` is its stored data. */
function effectOf(data, { uuid = "Actor.hero.ActiveEffect.e1", fail = null } = {}) {
  const effect = { uuid, name: data.name, _source: structuredClone(data), updates: [] };
  effect.update = async changes => { if (fail) throw fail; effect.updates.push(changes); };
  return effect;
}

/** An item holding actions at system.actions. */
function holder(actions, { fail = null } = {}) {
  const doc = { effects: [], _source: { system: { actions: structuredClone(actions) } }, updates: [] };
  doc.update = async changes => { if (fail) throw fail; doc.updates.push(changes); };
  return doc;
}

/** A page element that accepts everything the tooltip builder does to it and renders as a fixed box (the tooltip content itself is covered by its own tests). */
const quietElement = () => new Proxy(function quiet() {}, {
  get: (target, key) => (key === "outerHTML" ? "<div data-tooltip-box></div>" : key === Symbol.toPrimitive ? () => "" : key === "length" ? 0 : quietElement()),
  set: () => true,
  apply: () => quietElement()
});

beforeEach(() => {
  resetStubState();
  globalThis.document = { createElement: () => quietElement(), createTextNode: () => quietElement() };
  UUIDS.clear();
  notes = [];
  asked = [];
  answer = true;
  const api = globalThis.foundry.applications.api;
  saved = { packs: globalThis.game.packs, confirm: api.DialogV2.confirm, fromUuid: globalThis.fromUuid, ui: globalThis.ui.notifications, deepClone: globalThis.foundry.utils.deepClone, randomID: globalThis.foundry.utils.randomID };
  globalThis.game.packs = Object.assign([], { get: () => undefined, filter: Array.prototype.filter });
  globalThis.fromUuid = async uuid => UUIDS.get(uuid) ?? null;
  api.DialogV2.confirm = async config => { asked.push(config); return answer; };
  globalThis.foundry.utils.deepClone = structuredClone;
  globalThis.ui.notifications = { info: message => notes.push(["info", message]), warn: message => notes.push(["warn", message]), error: message => notes.push(["error", message]) };
  mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.restoreAll();
  delete globalThis.document;
  const api = globalThis.foundry.applications.api;
  globalThis.game.packs = saved.packs;
  globalThis.fromUuid = saved.fromUuid;
  api.DialogV2.confirm = saved.confirm;
  globalThis.foundry.utils.deepClone = saved.deepClone;
  globalThis.ui.notifications = saved.ui;
});

/** game.packs with packs, found by .get(collection) and filterable. */
const withPacks = (...list) => { globalThis.game.packs = Object.assign([...list], { get: collection => list.find(entry => entry.collection === collection) }); };

const KEEN = { name: "Keen edge", img: "icons/k.svg", changes: [{ key: "system.itemMods.impact.edged", type: "add", value: 3 }], flags: {} };

test("loadEffectFromCompendium: no effect is nothing to do", async () => {
  assert.equal(await loadEffectFromCompendium(null), false);
  assert.equal(await loadEffectFromCompendium(undefined), false);
  assert.deepEqual(notes, []);
});

test("loadEffectFromCompendium: no library effect of that name warns and changes nothing", async () => {
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "x", name: "Something else" }]));
  const effect = effectOf({ ...KEEN });
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.deepEqual(notes, [["warn", 'SCARMARK.Compendium.loadNone{"name":"Keen edge"}']]);
  assert.equal(asked.length, 0);
  assert.deepEqual(effect.updates, []);
});

test("loadEffectFromCompendium: the library entry whose uuid is the effect's own is not loaded onto itself", async () => {
  const library = libraryEffect("scarmark.character-effects", "k1", KEEN);
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }]));
  const effect = effectOf({ ...KEEN, changes: [] }, { uuid: library.uuid });
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.equal(asked.length, 0);
  assert.deepEqual(notes, []);
  assert.deepEqual(effect.updates, []);
});

test("loadEffectFromCompendium: an effect already the same as its library effect only says so", async () => {
  libraryEffect("scarmark.character-effects", "k1", KEEN);
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }], "Character effects"));
  const effect = effectOf({ ...KEEN });
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.loadSame{"name":"Keen edge","pack":"Character effects"}']]);
  assert.equal(asked.length, 0);
  assert.deepEqual(effect.updates, []);
});

test("loadEffectFromCompendium: a different effect asks, and on Yes takes what the library effect says (the name matched ignoring case and spacing)", async () => {
  libraryEffect("scarmark.weapon-effects", "k1", KEEN);
  withPacks(pack("scarmark.weapon-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }], "Weapon effects"));
  const effect = effectOf({ name: "KEEN  edge", img: "old.svg", changes: [], flags: {} });
  assert.equal(await loadEffectFromCompendium(effect), true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].window.title, 'SCARMARK.Compendium.loadTitle{"name":"KEEN  edge"}');
  assert.ok(asked[0].content.includes("SCARMARK.Compendium.loadQuestion"));
  assert.ok(asked[0].content.includes("Weapon effects"));
  assert.equal(effect.updates.length, 1);
  assert.equal(effect.updates[0].name, "Keen edge");
  assert.equal(effect.updates[0].img, "icons/k.svg");
  assert.deepEqual(effect.updates[0].changes, KEEN.changes);
  assert.equal(effect.updates[0].duration, undefined, "what is already equal is not written");
});

test("loadEffectFromCompendium: No, or a closed dialog, changes nothing", async () => {
  libraryEffect("scarmark.character-effects", "k1", KEEN);
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }]));
  const effect = effectOf({ ...KEEN, changes: [] });
  answer = false;
  assert.equal(await loadEffectFromCompendium(effect), false);
  answer = null;
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.deepEqual(effect.updates, []);
});

test("loadEffectFromCompendium: a running effect keeps its countdown and the flags the system keeps; only the library's part is taken", async () => {
  libraryEffect("scarmark.character-effects", "k1", { ...KEEN, duration: { rounds: 10 }, flags: { [FLAGS.scope]: { effectType: "weapon" } } });
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }]));
  const effect = effectOf({ ...KEEN, duration: { rounds: 3, startRound: 1, startTime: 5 }, flags: { [FLAGS.scope]: { ownedByAction: "act1", expireWorldTime: 99 } } });
  assert.equal(await loadEffectFromCompendium(effect), true);
  const [update] = effect.updates;
  assert.equal("duration" in update, false, "the running countdown stays");
  assert.equal(update[`flags.${FLAGS.scope}.effectType`], "weapon");
  assert.equal(`flags.${FLAGS.scope}.ownedByAction` in update, false);
  assert.equal(`flags.${FLAGS.scope}.expireWorldTime` in update, false);
});

test("loadEffectFromCompendium: a female form is found by the male name it remembers", async () => {
  libraryEffect("scarmark.character-effects", "k1", { ...KEEN, name: "Tired", changes: [] });
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Tired" }]));
  const effect = effectOf({ name: "Tired (she)", img: "icons/k.svg", changes: [], flags: { [FLAGS.scope]: { [FLAGS.maleName]: "Tired" } } });
  assert.equal(await loadEffectFromCompendium(effect), true, "the name it remembers is looked up, not the one it wears");
  assert.equal(asked.length, 1);
});

test("loadEffectFromCompendium: a library effect that no longer resolves is told as none", async () => {
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "gone", name: "Keen edge" }]));
  const effect = effectOf({ ...KEEN });
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.deepEqual(notes, [["warn", 'SCARMARK.Compendium.loadNone{"name":"Keen edge"}']]);
});

test("loadEffectFromCompendium: a failed update is reported to the user and gives false", async () => {
  libraryEffect("scarmark.character-effects", "k1", KEEN);
  withPacks(pack("scarmark.character-effects", "ActiveEffect", [{ _id: "k1", name: "Keen edge" }]));
  const effect = effectOf({ ...KEEN, changes: [] }, { fail: new Error("locked") });
  assert.equal(await loadEffectFromCompendium(effect), false);
  assert.deepEqual(notes, [["error", 'SCARMARK.Compendium.failed{"error":"locked"}']]);
});

const SHARPEN = { id: "cid", name: "Sharpen", kind: "message", message: "sharpened" };
const actionPack = (...entries) => pack("scarmark.actions", "Item", entries.map(entry => ({ _id: entry.uuid.split(".").pop(), name: entry.name, type: "action" })), "Actions");

test("loadActionFromCompendium: an index with no action there gives false and says nothing", async () => {
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 5), false);
  assert.equal(await loadActionFromCompendium(holder([]), "system.actions", 0), false);
  assert.deepEqual(notes, []);
  assert.deepEqual(document.updates, []);
});

test("loadActionFromCompendium: an unlinked action with no entry of its name and kind warns (none)", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Other", [{ id: "x", name: "Other", kind: "message" }]);
  withPacks(actionPack(entry));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(notes, [["warn", 'SCARMARK.Compendium.loadActionNone{"name":"Sharpen"}']]);
  assert.deepEqual(document.updates, []);
  assert.equal(asked.length, 0);
});

test("loadActionFromCompendium: the same name and kind in a different kind of action is no match", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "test" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.equal(notes[0][1].startsWith("SCARMARK.Compendium.loadActionNone"), true);
});

test("loadActionFromCompendium: two entries with an action of that name and kind are ambiguous: warn, link nothing", async () => {
  const one = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  actionEntry("world.actions", "e2", "Sharpen blade", [{ ...SHARPEN, id: "c2", name: "sharpen" }]);
  withPacks(actionPack(one), pack("world.actions", "Item", [{ _id: "e2", name: "Sharpen blade", type: "action" }]));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(notes, [["warn", 'SCARMARK.Compendium.loadActionAmbiguous{"name":"Sharpen"}']]);
  assert.deepEqual(document.updates, []);
  assert.equal(asked.length, 0);
});

test("loadActionFromCompendium: an unlinked action identical to the single entry of its name only has the link recorded", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", message: "sharpened", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), true);
  assert.equal(asked.length, 0, "nothing to ask when the data is the same");
  assert.deepEqual(document.updates, [{ "system.actions": [{ id: "a1", name: "Sharpen", kind: "message", message: "sharpened", source: entry.uuid, sourceId: "cid" }] }]);
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.loadActionSame{"name":"Sharpen","entry":"Sharpen"}']]);
});

test("loadActionFromCompendium: an action matched by name that differs asks and, on Yes, becomes the entry's action with its own id and the link recorded", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const other = { id: "a2", name: "Other", kind: "message", message: "mine" };
  const document = holder([other, { id: "a1", name: "Sharpen", kind: "message", message: "old text", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 1), true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].window.title, 'SCARMARK.Compendium.loadTitle{"name":"Sharpen"}');
  assert.ok(asked[0].content.includes('SCARMARK.Compendium.loadActionQuestion{&quot;entry&quot;:&quot;Sharpen&quot;}'));
  assert.equal(document.updates.length, 1);
  const [stored] = document.updates[0]["system.actions"].slice(1);
  assert.deepEqual(stored, { id: "a1", name: "Sharpen", kind: "message", message: "sharpened", source: entry.uuid, sourceId: "cid" });
  assert.deepEqual(document.updates[0]["system.actions"][0], other, "the other actions stay");
});

test("loadActionFromCompendium: No leaves the document alone, and the name match is not recorded as a link", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", message: "old", source: "", sourceId: "" }]);
  answer = false;
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(document.updates, []);
  assert.equal(asked.length, 1);
});

test("loadActionFromCompendium: a linked action already the same says so, writes nothing and gives false", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = holder([{ ...SHARPEN, id: "a1", source: entry.uuid, sourceId: "cid" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(document.updates, []);
  assert.deepEqual(notes, [["info", 'SCARMARK.Compendium.loadActionSame{"name":"Sharpen","entry":"Sharpen"}']]);
});

test("loadActionFromCompendium: a linked action uses its link, even when the library has other entries of that name", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  const twin = actionEntry("world.actions", "e2", "Sharpen twin", [{ ...SHARPEN, id: "c2" }]);
  withPacks(actionPack(entry), pack("world.actions", "Item", [{ _id: "e2", name: "Sharpen twin", type: "action" }]));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", message: "old", source: entry.uuid, sourceId: "cid" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), true);
  assert.equal(document.updates[0]["system.actions"][0].source, entry.uuid);
  assert.equal(document.updates[0]["system.actions"][0].message, "sharpened");
  assert.ok(twin);
});

test("loadActionFromCompendium: a linked action whose entry is gone, or no longer has that action, warns (none)", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const gone = holder([{ id: "a1", name: "Sharpen", kind: "message", source: "Compendium.scarmark.actions.Item.missing", sourceId: "cid" }]);
  assert.equal(await loadActionFromCompendium(gone, "system.actions", 0), false);
  const removed = holder([{ id: "a1", name: "Sharpen", kind: "message", source: entry.uuid, sourceId: "was-deleted" }]);
  assert.equal(await loadActionFromCompendium(removed, "system.actions", 0), false);
  assert.deepEqual(notes.map(note => note[1]), ['SCARMARK.Compendium.loadActionNone{"name":"Sharpen"}', 'SCARMARK.Compendium.loadActionNone{"name":"Sharpen"}']);
  assert.deepEqual([...gone.updates, ...removed.updates], []);
});

test("loadActionFromCompendium: an unnamed action is called by the unnamed text in the messages", async () => {
  withPacks(actionPack());
  const document = holder([{ id: "a1", name: "", kind: "message", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(notes, [["warn", 'SCARMARK.Compendium.loadActionNone{"name":"SCARMARK.Action.unnamed"}']]);
});

test("loadActionFromCompendium: a failed update is reported and gives false", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", message: "old", source: entry.uuid, sourceId: "cid" }], { fail: new Error("denied") });
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.deepEqual(notes, [["error", 'SCARMARK.Compendium.failed{"error":"denied"}']]);
});

test("loadActionFromCompendium: a document with no _source reads and writes the path the caller gives", async () => {
  const entry = actionEntry("scarmark.actions", "e1", "Sharpen", [SHARPEN]);
  withPacks(actionPack(entry));
  const document = { effects: [], system: { actions: [{ id: "a1", name: "Sharpen", kind: "message", message: "old", source: entry.uuid, sourceId: "cid" }] }, updates: [] };
  document.update = async changes => { document.updates.push(changes); };
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), true);
  assert.equal(document.updates[0]["system.actions"][0].message, "sharpened");
});

test("loadActionFromCompendium: an entry action with no id matches by name only when it is the single action of its entry", async () => {
  const multi = actionEntry("scarmark.actions", "e1", "Bundle", [{ name: "Sharpen", kind: "message", message: "a" }, { id: "z", name: "Polish", kind: "message" }]);
  withPacks(actionPack(multi));
  const document = holder([{ id: "a1", name: "Sharpen", kind: "message", source: "", sourceId: "" }]);
  assert.equal(await loadActionFromCompendium(document, "system.actions", 0), false);
  assert.equal(notes[0][1].startsWith("SCARMARK.Compendium.loadActionNone"), true);
});
