// The shared helpers of the library code: the button dialog, the item copy, which compendiums count, the report counts. Fakes only.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { pickButton } from "../module/helpers/alterations.mjs";
import { chooseSet } from "../module/helpers/action-sets.mjs";
import { itemCopyData, libraryItems, copyLibraryItems } from "../module/helpers/item-library.mjs";
import { ownPacks, listEntries } from "../module/helpers/packs.mjs";
import { countReport } from "../module/helpers/library-sync.mjs";

/** Run `fn` with the dialog answering `answer`; returns what the dialog was asked. */
async function withDialog(answer, fn) {
  const dialog = globalThis.foundry.applications.api.DialogV2;
  const real = dialog.wait;
  const asked = [];
  dialog.wait = async (config) => { asked.push(config); return answer; };
  try { return { result: await fn(), asked }; } finally { dialog.wait = real; }
}

test("pickButton: the value of the choice whose button was pressed; the cancel button and a closed dialog give null", async () => {
  const choices = [{ value: "", label: "Plain" }, { value: "tear", label: "Tear" }];
  assert.strictEqual((await withDialog("pick1", () => pickButton({ title: "Rag", choices }))).result, "tear");
  const plain = await withDialog("pick0", () => pickButton({ title: "Rag", choices, cancel: "No" }));
  assert.strictEqual(plain.result, "", "the plain set is a real answer, not a cancel");
  assert.deepStrictEqual(plain.asked[0].buttons.map(button => [button.action, button.default ?? false]), [["pick0", true], ["pick1", false], ["cancel", false]]);
  assert.strictEqual((await withDialog("cancel", () => pickButton({ title: "Rag", choices, cancel: "No" }))).result, null);
  assert.strictEqual((await withDialog(null, () => pickButton({ title: "Rag", choices }))).result, null);
  assert.strictEqual((await withDialog("pick7", () => pickButton({ title: "Rag", choices }))).result, null, "a button that does not exist is nothing");
});

test("chooseSet: one set (or none) is not asked about; several are, and the plain set is the empty name", async () => {
  const item = (...whens) => ({ name: "Rag", system: { actions: whens.map(set => ({ when: "used", set, kind: "message", message: "x" })) } });
  const single = await withDialog("pick0", () => chooseSet(item(""), "used"));
  assert.strictEqual(single.result, undefined);
  assert.strictEqual(single.asked.length, 0);
  const several = await withDialog("pick1", () => chooseSet(item("", "clean"), "used"));
  assert.strictEqual(several.result, "clean");
});

test("itemCopyData: a plain copy without the fields of its place, outside any container", () => {
  const item = { toObject: () => ({ _id: "a", _stats: { x: 1 }, folder: "f", ownership: {}, sort: 3, name: "Rope", system: { container: "bag", quantity: 2 } }) };
  assert.deepStrictEqual(itemCopyData(item), { name: "Rope", system: { container: "", quantity: 2 } });
  assert.deepStrictEqual(itemCopyData({ toObject: () => ({ name: "Bare" }) }), { name: "Bare" });
});

/** A fake pack of items. */
const pack = (collection, entries, extra = {}) => ({
  collection, documentName: "Item", visible: true, metadata: { packageName: collection.split(".")[0], label: collection }, ...extra,
  getIndex: async () => entries.map(([_id, name, type, value]) => ({ _id, name, type, system: { value, tags: [] } }))
});

async function withPacks(list, fn) {
  const saved = globalThis.game.packs;
  globalThis.game.packs = Object.assign([...list], { get: id => list.find(candidate => candidate.collection === id) });
  try { return await fn(); } finally { globalThis.game.packs = saved; }
}

test("ownPacks: the packs of this system and of the world of one kind; a module's, another kind and (by default) a hidden one are left out", async () => {
  const list = [pack("scarmark.gear", []), pack("world.gear", []), pack("a-module.gear", []), pack("world.hidden", [], { visible: false }), { ...pack("scarmark.fx", []), documentName: "ActiveEffect" }];
  await withPacks(list, () => {
    assert.deepStrictEqual(ownPacks("Item").map(entry => entry.collection), ["scarmark.gear", "world.gear"]);
    assert.deepStrictEqual(ownPacks("Item", { visible: false }).map(entry => entry.collection), ["scarmark.gear", "world.gear", "world.hidden"]);
  });
});

test("libraryItems: one item per name, the world one winning over the system one whichever pack comes first; listEntries sorts by name", async () => {
  const list = [pack("scarmark.gear", [["s1", "Rope", "gear", 5], ["s2", "Lamp", "gear", 3]]), pack("world.gear", [["w1", "rope", "gear", 9]])];
  await withPacks(list, async () => {
    const items = await libraryItems();
    assert.deepStrictEqual(items.map(entry => [entry.name, entry.uuid, entry.value]).sort(), [["Lamp", "Compendium.scarmark.gear.Item.s2", 3], ["rope", "Compendium.world.gear.Item.w1", 9]]);
    assert.deepStrictEqual((await listEntries("scarmark.gear", "Item")).map(entry => entry.name), ["Lamp", "rope"], "the world pack of the same short name adds to the system one and wins the clash");
  });
});

test("copyLibraryItems: copies of the items that resolve, loose; what does not resolve is left out", async () => {
  const saved = globalThis.fromUuid;
  const items = { a: { documentName: "Item", toObject: () => ({ _id: "a", name: "A", system: { container: "x" } }) } };
  globalThis.fromUuid = async (uuid) => items[uuid] ?? null;
  const created = [];
  try {
    const count = await copyLibraryItems({ createEmbeddedDocuments: async (name, data) => { created.push(...data); return data; } }, ["a", "gone"]);
    assert.strictEqual(count, 1);
    assert.deepStrictEqual(created, [{ name: "A", system: { container: "" } }]);
  } finally { globalThis.fromUuid = saved; }
});

test("countReport: one count per status of the plans of a report", () => {
  const counts = countReport([
    { actions: [{ status: "update" }, { status: "add" }, { status: "noEntry" }], relinks: [{ status: "link" }, { status: "ambiguous" }], effects: [{ status: "update" }, { status: "noEntry" }], item: { status: "renamed" } },
    { actions: [], relinks: [], effects: [], item: null }
  ]);
  assert.deepStrictEqual(counts, { update: 1, add: 1, effectUpdate: 1, link: 1, ambiguous: 1, noEntry: 1, noAction: 0, effectNoEntry: 1, itemUpdate: 0, itemNoEntry: 0, itemWrongKind: 0, itemRenamed: 1, itemAmbiguous: 0 });
});
