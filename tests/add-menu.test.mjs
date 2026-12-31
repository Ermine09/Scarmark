// The Add menus: the text search, which compendium entries an Add button offers, and copying a library item onto an actor. Fake packs only.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { searchKey, filterGroups, itemEntryMatches } from "../module/view/add-menu.mjs";
import { listItemLibrary, copyLibraryItem } from "../module/helpers/item-library.mjs";

const groups = [
  { label: "Gear", entries: [{ uuid: "a", name: "Rope, hemp" }, { uuid: "b", name: "Lantern" }] },
  { label: "Weapons", entries: [{ uuid: "c", name: "Šavle" }] }
];

test("searchKey: accents, case and spacing do not matter", () => {
  assert.strictEqual(searchKey("  ŠAVLE  Dlouhá "), "savle dlouha");
  assert.strictEqual(searchKey(undefined), "");
});

test("filterGroups: an empty query keeps everything, words must all be in the name, empty groups go", () => {
  assert.strictEqual(filterGroups(groups, ""), groups);
  assert.strictEqual(filterGroups(groups, "   "), groups);
  assert.deepStrictEqual(filterGroups(groups, "ROPE hemp").map(g => g.label), ["Gear"]);
  assert.deepStrictEqual(filterGroups(groups, "savle")[0].entries.map(e => e.uuid), ["c"]);
  assert.deepStrictEqual(filterGroups(groups, "lant")[0].entries.map(e => e.uuid), ["b"]);
  assert.deepStrictEqual(filterGroups(groups, "nothing like this"), []);
  assert.strictEqual(groups[0].entries.length, 2, "the groups it was given are not changed");
});

test("itemEntryMatches: type, category and rune decide, a missing field of the entry is not a match", () => {
  assert.ok(itemEntryMatches({ type: "gear" }, { type: "gear" }));
  assert.ok(!itemEntryMatches({ type: "weapon" }, { type: "gear" }));
  assert.ok(itemEntryMatches({ type: "skill", system: { category: "combat" } }, { type: "skill", category: "combat" }));
  assert.ok(!itemEntryMatches({ type: "skill", system: { category: "craft" } }, { type: "skill", category: "combat" }));
  assert.ok(!itemEntryMatches({ type: "skill" }, { type: "skill", category: "combat" }));
  assert.ok(itemEntryMatches({ type: "gear" }, { type: "gear", rune: false }), "no rune flag is no rune");
  assert.ok(!itemEntryMatches({ type: "gear", system: { rune: true } }, { type: "gear", rune: false }));
  assert.ok(itemEntryMatches({ type: "gear", system: { rune: true } }, { type: "gear", rune: true }));
  assert.ok(itemEntryMatches({ type: "anything" }, {}), "a spec with nothing in it offers everything");
});

/** A fake pack whose index entries carry the fields the item library asks for. */
const fakePack = (collection, label, entries) => ({
  collection,
  documentName: "Item",
  metadata: { label, packageName: collection.split(".")[0] },
  getIndex: async () => entries.map(([_id, name, type, system]) => ({ _id, name, type, system })),
});

async function withPacks(list, fn) {
  const saved = globalThis.game.packs;
  globalThis.game.packs = { get: id => list.find(p => p.collection === id), filter: test => list.filter(test) };
  try { return await fn(); } finally { globalThis.game.packs = saved; }
}

const names = (found) => found.map(group => [group.label, group.entries.map(e => e.name)]);

test("listItemLibrary: only the type the button adds, whatever pack it sits in; no group is left empty", async () => {
  const gear = fakePack("scarmark.gear", "Gear", [["1", "Rope", "gear"], ["2", "Sling", "missile"], ["3", "Rune of Fire", "gear", { rune: true }], ["4", "Chest", "container"]]);
  const traits = fakePack("scarmark.racial-traits", "Racial Traits", [["5", "Claws", "weapon"], ["6", "Night sight", "trait", { category: "physical" }]]);
  await withPacks([gear, traits], async () => {
    assert.deepStrictEqual(names(await listItemLibrary({ type: "gear", rune: false })), [["Gear", ["Rope"]]]);
    assert.deepStrictEqual(names(await listItemLibrary({ type: "gear", rune: true })), [["Gear", ["Rune of Fire"]]]);
    assert.deepStrictEqual(names(await listItemLibrary({ type: "weapon" })), [["Racial Traits", ["Claws"]]]);
    assert.deepStrictEqual(names(await listItemLibrary({ type: "trait", category: "physical" })), [["Racial Traits", ["Night sight"]]]);
    assert.deepStrictEqual(await listItemLibrary({ type: "trait", category: "psyche" }), [], "nothing to offer: the caller adds a blank item");
    assert.deepStrictEqual(await listItemLibrary({ type: "armor" }), []);
  });
});

test("listItemLibrary: exclude leaves an entry out; a world pack of the same name adds to the group", async () => {
  const system = fakePack("scarmark.skills", "Skills", [["1", "Swords", "skill", { category: "combat" }], ["2", "Axes", "skill", { category: "combat" }]]);
  const world = fakePack("world.skills", "My skills", [["3", "Bolas", "skill", { category: "combat" }]]);
  await withPacks([system, world], async () => {
    const spec = { type: "skill", category: "combat", exclude: entry => entry.name === "Swords" };
    assert.deepStrictEqual(names(await listItemLibrary(spec)), [["Skills", ["Axes", "Bolas"]]]);
  });
});

test("copyLibraryItem: a copy without the library's id, folder and container goes on the actor; a uuid that is no item gives null", async () => {
  const created = [];
  const actor = { createEmbeddedDocuments: async (kind, data) => { created.push([kind, data]); return [{ id: "new" }]; } };
  const saved = globalThis.fromUuid;
  try {
    globalThis.fromUuid = async (uuid) => uuid === "Compendium.x.gear.Item.1"
      ? { documentName: "Item", toObject: () => ({ _id: "1", name: "Rope", folder: "f", sort: 5, ownership: { default: 0 }, system: { container: "box", weight: 2 }, effects: [{ name: "keeps" }] }) }
      : null;
    assert.deepStrictEqual(await copyLibraryItem(actor, "Compendium.x.gear.Item.1"), { id: "new" });
    assert.deepStrictEqual(created, [["Item", [{ name: "Rope", system: { container: "", weight: 2 }, effects: [{ name: "keeps" }] }]]]);
    assert.strictEqual(await copyLibraryItem(actor, "Compendium.x.gear.Item.gone"), null);
    assert.strictEqual(created.length, 1, "nothing is created for a uuid that does not resolve");
    globalThis.fromUuid = async () => ({ documentName: "ActiveEffect", toObject: () => ({}) });
    assert.strictEqual(await copyLibraryItem(actor, "Compendium.x.effects.ActiveEffect.1"), null);
  } finally { globalThis.fromUuid = saved; }
});
