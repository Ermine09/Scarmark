// "Update from library": a copy of an action compendium entry or a library effect is made identical to its parent again. The rules are pure (rules/library-sync.mjs); the helper reads the documents and writes the result (helpers/library-sync.mjs).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { FLAGS } from "../module/constants.mjs";
import { REMOVE, kindOf, actionsFromEntry, sameData, parentAction, refreshedAction, planActionRefresh, planRelinks, effectRefresh, effectParentOf, itemParentOf, itemLibraryMatch, planItemRefresh } from "../module/rules/index.mjs";
import { buildReport, applyReport, reportFor, syncChildrenOf } from "../module/helpers/library-sync.mjs";

const ENTRY = "Compendium.world.actions.Item.E1";
const LIB_EFFECT = "Compendium.world.effects.ActiveEffect.F1";

const parent = (over = {}) => ({ id: "p1", name: "Sip", disabled: false, kind: "message", test: "", alteration: "", message: "Ahh", effect: "", macro: "", on: "", targetItem: "", when: "used", source: "", sourceId: "", ...over });
const child = (over = {}) => ({ ...parent({ id: "c1" }), source: ENTRY, sourceId: "p1", ...over });
const entries = (map) => (uuid) => map[uuid] ?? null;

test("sameData: the same data in another key order is the same", () => {
  assert.ok(sameData({ a: 1, b: { c: [1, { d: 2, e: 3 }] } }, { b: { c: [1, { e: 3, d: 2 }] }, a: 1 }));
  assert.ok(!sameData({ a: 1 }, { a: 2 }));
  assert.ok(!sameData([1, 2], [2, 1]), "the order of a list matters");
});

test("parentAction: the action with the remembered id; with no id the only action of the entry; otherwise null", () => {
  const list = [parent({ id: "p1" }), parent({ id: "p2", name: "Gulp" })];
  assert.strictEqual(parentAction(list, "p2").name, "Gulp");
  assert.strictEqual(parentAction(list, "gone"), null, "the entry no longer has that action");
  assert.strictEqual(parentAction(list, ""), null, "two actions and no id to tell them apart");
  assert.strictEqual(parentAction([parent()], "").id, "p1");
  assert.strictEqual(parentAction(undefined, "p1"), null);
});

test("refreshedAction: everything of the parent, with the copy's own id and link; an unnamed action takes the entry's name", () => {
  const next = refreshedAction(child({ message: "old", when: "consumed", disabled: true }), parent({ name: "", message: "new" }), "Tonic");
  assert.deepStrictEqual(next, parent({ id: "c1", name: "Tonic", message: "new", source: ENTRY, sourceId: "p1" }));
});

test("refreshedAction: an add-effect action keeps the item's own copy of the library effect the parent names", () => {
  const entryAction = parent({ kind: "effect", effect: LIB_EFFECT });
  const kept = refreshedAction(child({ kind: "effect", effect: "ownId" }), entryAction, "T", { ownId: LIB_EFFECT });
  assert.strictEqual(kept.effect, "ownId");
  const changed = refreshedAction(child({ kind: "effect", effect: "ownId" }), entryAction, "T", { ownId: "Compendium.world.effects.ActiveEffect.OTHER" });
  assert.strictEqual(changed.effect, LIB_EFFECT, "a copy of another effect is not the parent's effect: point at the library effect (the item then makes a new copy)");
});

test("planActionRefresh: same, update, unlinked, noEntry and noAction", () => {
  const lookup = entries({ [ENTRY]: { name: "Tonic", actions: [parent({ message: "new" })] } });
  const actions = [
    child({ message: "new" }),
    child({ message: "old" }),
    parent({ id: "hand", source: "", sourceId: "" }),
    child({ source: "Compendium.world.actions.Item.GONE" }),
    child({ sourceId: "removed" })
  ];
  const plan = planActionRefresh(actions, lookup);
  assert.deepStrictEqual(plan.map(p => p.status), ["same", "update", "unlinked", "noEntry", "noAction"]);
  assert.strictEqual(plan[1].next.message, "new");
});

test("planActionRefresh: after an update the next plan has nothing left to do", () => {
  const lookup = entries({ [ENTRY]: { name: "Tonic", actions: [parent({ message: "new", when: "consumed" })] } });
  const [first] = planActionRefresh([child({ message: "old" })], lookup);
  assert.strictEqual(first.status, "update");
  assert.strictEqual(planActionRefresh([first.next], lookup)[0].status, "same");
});

test("a copy made by actionsFromEntry is already identical to its parent", () => {
  const entry = { name: "Tonic", actions: [parent({ id: "p1", message: "Ahh" })] };
  const copies = actionsFromEntry(entry.actions, entry.name, () => "new1", ENTRY);
  assert.strictEqual(planActionRefresh(copies, entries({ [ENTRY]: entry }))[0].status, "same");
});

test("planRelinks: one match by name and kind links; two matches are ambiguous; none, a manual name or another kind are left alone", () => {
  const library = [
    { uuid: "E1", name: "Tonic", actions: [parent({ id: "a", name: "Sip" })] },
    { uuid: "E2", name: "Brew", actions: [parent({ id: "b", name: "Gulp" })] },
    { uuid: "E3", name: "Brew 2", actions: [parent({ id: "c", name: "gulp" })] },
    { uuid: "E4", name: "Plain", actions: [parent({ id: "d", name: "", kind: "test", test: "skill:x" })] }
  ];
  const hand = (name, over = {}) => parent({ id: `h${name}`, name, ...over });
  const actions = [hand("Sip"), hand("Gulp"), hand("Nothing like it"), hand("Sip", { kind: "test" }), hand("Plain", { kind: "test" }), hand(""), child({ name: "Sip" })];
  const plan = planRelinks(actions, library, kindOf);
  assert.deepStrictEqual(plan, [
    { index: 0, status: "link", source: "E1", sourceId: "a" },
    { index: 1, status: "ambiguous" },
    { index: 2, status: "none" },
    { index: 3, status: "none" },
    { index: 4, status: "link", source: "E4", sourceId: "d" }
  ]);
});

test("effectRefresh: an identical copy is left alone", () => {
  const data = { name: "Drunk", img: "i.png", changes: [{ key: "k", mode: 2, value: "1" }], duration: { rounds: 3 }, flags: { scarmark: { immediate: false } } };
  const copy = { ...structuredClone(data), transfer: false, flags: { scarmark: { immediate: false, [FLAGS.librarySource]: LIB_EFFECT } } };
  assert.deepStrictEqual(effectRefresh(copy, data), { status: "same" });
});

test("effectRefresh: takes the parent's definition, keeps transfer and the flags the system manages, follows the parent's own flags", () => {
  const parentEffect = { name: "Drunk 2", img: "i.png", changes: [{ key: "k", mode: 2, value: "2" }], flags: { scarmark: { immediate: true } } };
  const copy = { name: "Drunk", img: "i.png", transfer: true, changes: [{ key: "k", mode: 2, value: "1" }], flags: { scarmark: { [FLAGS.librarySource]: LIB_EFFECT, [FLAGS.ownedByAction]: true, unique: true } } };
  const result = effectRefresh(copy, parentEffect);
  assert.strictEqual(result.status, "update");
  assert.deepStrictEqual(result.update, {
    name: "Drunk 2",
    changes: [{ key: "k", mode: 2, value: "2" }],
    [`flags.scarmark.immediate`]: true,
    [`flags.scarmark.unique`]: REMOVE
  });
  assert.ok(!("transfer" in result.update), "the copy keeps its own transfer");
  assert.ok(!(`flags.scarmark.${FLAGS.ownedByAction}` in result.update), "the flags the system manages stay");
});

/** A document with the given actions and library effects, recording what is written to it. */
function fakeDocument(name, actions, effects = [], documentName = "Item") {
  const writes = { updates: [], embedded: [] };
  return {
    documentName,
    name,
    writes,
    _source: { system: { actions } },
    effects: effects.map(e => ({ id: e.id, name: e.name, _source: e.source, getFlag: (scope, key) => e.source.flags?.[scope]?.[key] })),
    update: async (data) => { writes.updates.push(data); },
    updateEmbeddedDocuments: async (type, data) => { writes.embedded.push([type, data]); }
  };
}

test("buildReport and applyReport: update rewrites the copies, relink only links, a missing parent is reported and left alone", async () => {
  const saved = globalThis.fromUuid;
  const entry = { type: "action", name: "Tonic", _source: { system: { actions: [parent({ message: "new" })] } } };
  globalThis.fromUuid = async (uuid) => (uuid === ENTRY ? entry : null);
  try {
    const doc = fakeDocument("Potion", [child({ message: "old" }), child({ id: "c2", source: "Compendium.world.actions.Item.GONE" })]);
    const report = await buildReport([{ document: doc, where: "Potion" }]);
    assert.deepStrictEqual({ update: report.counts.update, noEntry: report.counts.noEntry }, { update: 1, noEntry: 1 });
    assert.strictEqual(doc.writes.updates.length, 0, "a report writes nothing");

    const done = await applyReport(report, { update: true });
    assert.deepStrictEqual([done.actions, done.effects, done.failed.length], [1, 0, 0]);
    const written = doc.writes.updates[0]["system.actions"];
    assert.strictEqual(written[0].message, "new");
    assert.deepStrictEqual([written[0].id, written[0].source], ["c1", ENTRY], "the copy keeps its id and link");
    assert.strictEqual(written[1].source, "Compendium.world.actions.Item.GONE", "the orphan is untouched");
  } finally { globalThis.fromUuid = saved; }
});

test("buildReport and applyReport: the item's copy of a library effect is updated, a copy whose library effect is gone is reported", async () => {
  const saved = globalThis.fromUuid;
  const libraryEffect = { toObject: () => ({ name: "Drunk 2", changes: [] }) };
  globalThis.fromUuid = async (uuid) => (uuid === LIB_EFFECT ? libraryEffect : null);
  try {
    const effects = [
      { id: "e1", name: "Drunk", source: { name: "Drunk", changes: [], flags: { scarmark: { [FLAGS.librarySource]: LIB_EFFECT } } } },
      { id: "e2", name: "Lost", source: { name: "Lost", flags: { scarmark: { [FLAGS.librarySource]: "Compendium.world.effects.ActiveEffect.GONE" } } } }
    ];
    const doc = fakeDocument("Potion", [], effects);
    const report = await buildReport([{ document: doc, where: "Potion" }]);
    assert.deepStrictEqual({ effectUpdate: report.counts.effectUpdate, effectNoEntry: report.counts.effectNoEntry }, { effectUpdate: 1, effectNoEntry: 1 });
    await applyReport(report, { update: true });
    assert.deepStrictEqual(doc.writes.embedded, [["ActiveEffect", [{ _id: "e1", name: "Drunk 2" }]]]);
  } finally { globalThis.fromUuid = saved; }
});

test("applyReport with relink links an unlinked copy and changes nothing else about it", async () => {
  const doc = fakeDocument("Potion", [parent({ id: "h1", name: "Sip", message: "my own words" })]);
  const report = { counts: {}, entries: [{ document: doc, where: "Potion", actions: [], effects: [], relinks: [{ index: 0, status: "link", source: ENTRY, sourceId: "p1", name: "Sip" }] }] };
  const done = await applyReport(report, { relink: true });
  assert.strictEqual(done.linked, 1);
  const written = doc.writes.updates[0]["system.actions"][0];
  assert.deepStrictEqual([written.source, written.sourceId, written.message], [ENTRY, "p1", "my own words"]);
});

test("effectParentOf: the flag of an item's copy, the compendium an effect was dragged from, or the origin of a library effect put on a character; never the flag on a character, an alteration or an effect of another origin", () => {
  const flagged = { flags: { scarmark: { [FLAGS.librarySource]: LIB_EFFECT } } };
  assert.strictEqual(effectParentOf(flagged, true), LIB_EFFECT, "an item's copy");
  assert.strictEqual(effectParentOf(flagged, false), "", "the flag rides along when an item's action stamps the effect on a character, and that effect may have been changed since");
  assert.strictEqual(effectParentOf({ _stats: { compendiumSource: LIB_EFFECT } }, false), LIB_EFFECT, "dragged out of a compendium");
  assert.strictEqual(effectParentOf({ origin: LIB_EFFECT }, false), LIB_EFFECT, "put on a character from the library");
  assert.strictEqual(effectParentOf({ origin: "Item.torch" }, false), "", "an effect an item's action put there");
  assert.strictEqual(effectParentOf({ _stats: { compendiumSource: "Compendium.world.actions.Item.E1" } }, false), "", "not an effect");
  assert.strictEqual(effectParentOf({ ...flagged, flags: { scarmark: { [FLAGS.librarySource]: LIB_EFFECT, [FLAGS.improvedBy]: "x" } } }, true), "", "an alteration put on an item by an alter action");
  assert.strictEqual(effectParentOf({}, true), "");
});

test("effectRefresh: an effect running a countdown keeps its duration, its start and its expiry; one with no countdown follows the library effect completely", () => {
  const parent = { name: "Drunk", duration: { value: 4, units: "hours" }, changes: [{ key: "k", type: "add", value: "2" }] };
  const running = { name: "Drunk", duration: { value: 2, units: "hours" }, start: { time: 100 }, changes: [{ key: "k", type: "add", value: "1" }], flags: { scarmark: { [FLAGS.expireWorldTime]: 7300 } } };
  assert.deepStrictEqual(effectRefresh(running, parent), { status: "update", update: { changes: [{ key: "k", type: "add", value: "2" }] } }, "the changes follow the library, the countdown does not, and the expiry flag stays");
  const passive = { name: "Drunk", duration: { value: 2, units: "hours" }, start: { time: 100 }, changes: [{ key: "k", type: "add", value: "2" }] };
  assert.deepStrictEqual(effectRefresh(passive, parent).update, { duration: { value: 4, units: "hours" } }, "no countdown running: the duration is the library's too");
  const inCombat = { name: "Drunk", duration: { rounds: 3 }, start: { round: 2, turn: 0 }, changes: [{ key: "k", type: "add", value: "2" }] };
  assert.deepStrictEqual(effectRefresh(inCombat, parent), { status: "same" }, "started on a combat round: running");
});

test("a character's own effects are refreshed too: one put there from the library follows it, an effect an item's action put there is left alone", async () => {
  const saved = globalThis.fromUuid;
  globalThis.fromUuid = async (uuid) => (uuid === LIB_EFFECT ? { toObject: () => ({ name: "Drunk 2", changes: [] }) } : null);
  try {
    const effects = [
      { id: "e1", name: "Drunk", source: { name: "Drunk", changes: [], origin: LIB_EFFECT, flags: { scarmark: {} } } },
      { id: "e2", name: "Wine", source: { name: "Wine", changes: [{ key: "k", type: "add", value: "3" }], origin: "Item.wine", flags: { scarmark: { [FLAGS.librarySource]: LIB_EFFECT } } } }
    ];
    const mara = fakeDocument("Mara", undefined, effects, "Actor");
    const report = await buildReport([{ document: mara, where: "Mara" }]);
    assert.deepStrictEqual({ effectUpdate: report.counts.effectUpdate, effectNoEntry: report.counts.effectNoEntry }, { effectUpdate: 1, effectNoEntry: 0 });
    const done = await applyReport(report, { update: true });
    assert.deepStrictEqual([done.effects, done.actions, done.failed.length], [1, 0, 0]);
    assert.deepStrictEqual(mara.writes.embedded, [["ActiveEffect", [{ _id: "e1", name: "Drunk 2" }]]]);
    assert.deepStrictEqual(mara.writes.updates, [], "a character has no actions to write");
  } finally { globalThis.fromUuid = saved; }
});

const LIB_ITEM = "Compendium.world.currencies.Item.I1";
const libItem = (over = {}) => ({ type: "gear", name: "Pfennig", img: "pfennig.png", system: { quantity: 1, container: "", carried: true, weight: 0.01, notes: "new", actions: [] }, effects: [], ...over });
const myItem = (over = {}) => ({ type: "gear", name: "Pfennig", img: "pfennig.png", _id: "i1", system: { quantity: 7, container: "bag1", carried: false, weight: 0.01, notes: "new", actions: [] }, ...over });

test("itemParentOf: the compendium item an item was dragged from; a world item, a compendium effect or nothing is no parent", () => {
  assert.strictEqual(itemParentOf({ _stats: { compendiumSource: LIB_ITEM } }), LIB_ITEM);
  assert.strictEqual(itemParentOf({ flags: { core: { sourceId: LIB_ITEM } } }), LIB_ITEM, "an older world remembers it in the core flag");
  assert.strictEqual(itemParentOf({ _stats: { compendiumSource: "Item.abc" } }), "");
  assert.strictEqual(itemParentOf({ _stats: { compendiumSource: LIB_EFFECT } }), "");
  assert.strictEqual(itemParentOf({}), "");
  assert.strictEqual(itemParentOf(undefined), "");
});

test("planItemRefresh: the library item's name, icon and data, but the copy keeps its quantity, container and carried flag", () => {
  const plan = planItemRefresh(myItem({ name: " pfennig ", img: "old.png", system: { quantity: 7, container: "bag1", carried: false, weight: 0.5, notes: "old", actions: [] } }), libItem());
  assert.strictEqual(plan.status, "update");
  assert.deepStrictEqual(plan.update, { name: "Pfennig", img: "pfennig.png", system: { quantity: 7, container: "bag1", carried: false, weight: 0.01, notes: "new", actions: [] } });
  assert.deepStrictEqual(planItemRefresh(myItem(), libItem()), { status: "same" }, "only the kept fields differ: nothing to do");
  assert.deepStrictEqual(planItemRefresh(myItem(), libItem({ system: { ...libItem().system, quantity: 99, carried: true } })), { status: "same" }, "the library's quantity is not taken");
});

test("planItemRefresh: a library item without actions leaves the copy's own actions alone; one with actions replaces them", () => {
  const own = [{ id: "a1", kind: "message", name: "Sip" }];
  const mine = myItem({ system: { ...myItem().system, actions: own } });
  assert.deepStrictEqual(planItemRefresh(mine, libItem({ system: { ...libItem().system, actions: [] } })), { status: "same" }, "an empty library list does not wipe the copy");
  const taken = [{ id: "b1", kind: "message", name: "Drink" }];
  assert.deepStrictEqual(planItemRefresh(mine, libItem({ system: { ...libItem().system, actions: taken } })).update.system.actions, taken);
});

test("planItemRefresh: an item with another name than its library item is the character's own variation and is left alone", () => {
  assert.deepStrictEqual(planItemRefresh(myItem({ name: "Singing Stone" }), libItem({ name: "Pet Rock" })), { status: "renamed" });
  assert.strictEqual(planItemRefresh(myItem({ name: "PET  rock" }), libItem({ name: "Pet Rock", system: { ...libItem().system, notes: "x" } })).status, "update", "case and spacing do not make it another item");
});

test("planItemRefresh: only the kinds of item that have no wear are replaced, and never into another kind", () => {
  assert.strictEqual(planItemRefresh(myItem({ type: "weapon" }), libItem({ type: "weapon" })).status, "wrongKind");
  assert.strictEqual(planItemRefresh(myItem(), libItem({ type: "container" })).status, "wrongKind");
});

test("planItemRefresh: the effects follow by name: refreshed, added when missing, an effect only the copy has is left alone", () => {
  const parentEffects = [{ _id: "p1", name: "Shiny", changes: [{ key: "k", type: "add", value: "2" }] }, { _id: "p2", name: "Heavy", changes: [] }];
  const own = [{ _id: "e1", name: "Shiny", changes: [{ key: "k", type: "add", value: "1" }] }, { _id: "e9", name: "Mine", changes: [] }];
  const plan = planItemRefresh(myItem(), libItem({ effects: parentEffects }), own);
  assert.strictEqual(plan.status, "update");
  assert.deepStrictEqual(plan.update, {}, "the data is already the library's");
  assert.deepStrictEqual(plan.effects.updates.map(u => u.id), ["e1"]);
  assert.deepStrictEqual(plan.effects.creates.map(c => c.name), ["Heavy"]);
  assert.ok(!("_id" in plan.effects.creates[0]), "a new effect gets an id of its own");
});

/** An item of a character that came from the library, recording what is written to it. */
function fakeCharacterItem({ source = myItem(), type = "gear", parent = { documentName: "Actor" }, compendiumSource = LIB_ITEM, effects = [] } = {}) {
  const writes = { updates: [], embedded: [], created: [] };
  return {
    documentName: "Item",
    type,
    name: source.name,
    parent,
    writes,
    _source: { ...source, _stats: { compendiumSource }, system: { ...source.system } },
    effects: effects.map(e => ({ id: e._id, name: e.name, _source: e })),
    update: async (data) => { writes.updates.push(data); },
    updateEmbeddedDocuments: async (kind, data) => { writes.embedded.push([kind, data]); },
    createEmbeddedDocuments: async (kind, data) => { writes.created.push([kind, data]); }
  };
}

test("buildReport and applyReport: an item on a character is replaced with its library item and nothing else is touched until Update", async () => {
  const saved = globalThis.fromUuid;
  const library = { toObject: () => libItem({ system: { ...libItem().system, notes: "newer" }, effects: [{ _id: "p1", name: "Shiny", changes: [] }] }) };
  globalThis.fromUuid = async (uuid) => (uuid === LIB_ITEM ? library : null);
  try {
    const doc = fakeCharacterItem();
    const report = await buildReport([{ document: doc, where: "Mara > Pfennig" }]);
    assert.strictEqual(report.counts.itemUpdate, 1);
    assert.strictEqual(report.entries[0].item.status, "update");
    assert.deepStrictEqual([doc.writes.updates.length, doc.writes.created.length], [0, 0], "a report writes nothing");

    const done = await applyReport(report, { update: true });
    assert.deepStrictEqual([done.items, done.failed.length], [1, 0]);
    assert.strictEqual(doc.writes.updates[0].system.notes, "newer");
    assert.deepStrictEqual([doc.writes.updates[0].system.quantity, doc.writes.updates[0].system.container], [7, "bag1"]);
    assert.deepStrictEqual(doc.writes.created.map(([kind, list]) => [kind, list.map(e => e.name)]), [["ActiveEffect", ["Shiny"]]]);

    const linkOnly = await applyReport(await buildReport([{ document: fakeCharacterItem(), where: "Mara > Pfennig" }]), { relink: true });
    assert.strictEqual(linkOnly.items, 0, "linking by name does not replace items");
  } finally { globalThis.fromUuid = saved; }
});

test("buildReport: a library item that is gone is listed and left alone; an item that is not on a character, a weapon or one without a library item is not looked at", async () => {
  const saved = globalThis.fromUuid;
  globalThis.fromUuid = async () => null;
  try {
    const gone = fakeCharacterItem();
    const report = await buildReport([
      { document: gone, where: "Mara > Pfennig" },
      { document: fakeCharacterItem({ parent: null }), where: "world" },
      { document: fakeCharacterItem({ type: "weapon", source: myItem({ type: "weapon" }) }), where: "Mara > Sword" },
      { document: fakeCharacterItem({ compendiumSource: "" }), where: "Mara > Own" }
    ]);
    assert.deepStrictEqual(report.entries.map(entry => [entry.where, entry.item.status]), [["Mara > Pfennig", "noEntry"]]);
    assert.strictEqual(report.counts.itemNoEntry, 1);
    await applyReport(report, { update: true });
    assert.deepStrictEqual(gone.writes.updates, [], "nothing is written for an item whose library item is gone");
  } finally { globalThis.fromUuid = saved; }
});

test("itemLibraryMatch: the single item with the same name and kind; two are ambiguous, none is the character's own", () => {
  const library = [
    { uuid: "Compendium.scarmark.currencies.Item.A", name: "Pfennig", type: "gear" },
    { uuid: "Compendium.scarmark.currencies.Item.B", name: "Groschen", type: "gear" },
    { uuid: "Compendium.scarmark.gear.Item.C", name: "Groschen", type: "gear" },
    { uuid: "Compendium.scarmark.gear.Item.D", name: "Purse", type: "container" }
  ];
  assert.deepStrictEqual(itemLibraryMatch({ name: " pfennig ", type: "gear" }, library), { status: "link", uuid: "Compendium.scarmark.currencies.Item.A" });
  assert.deepStrictEqual(itemLibraryMatch({ name: "Groschen", type: "gear" }, library).status, "ambiguous");
  assert.deepStrictEqual(itemLibraryMatch({ name: "Groschen", type: "gear" }, library).uuids.length, 2);
  assert.strictEqual(itemLibraryMatch({ name: "Purse", type: "gear" }, library).status, "none", "another kind of item is no match");
  assert.strictEqual(itemLibraryMatch({ name: "Own thing", type: "gear" }, library).status, "none");
});

test("buildReport and applyReport: an item that remembers no library item is matched by name, replaced and linked; a name in two compendiums is listed and left alone", async () => {
  const saved = { fromUuid: globalThis.fromUuid, packs: globalThis.game.packs };
  const index = [
    { uuid: LIB_ITEM, name: "Pfennig", type: "gear" },
    { uuid: "Compendium.world.currencies.Item.G1", name: "Groschen", type: "gear" },
    { uuid: "Compendium.world.gear.Item.G2", name: "Groschen", type: "gear" }
  ];
  globalThis.game.packs = [{ documentName: "Item", collection: "world.items", metadata: { packageType: "world" }, getIndex: async () => index }];
  globalThis.fromUuid = async (uuid) => (uuid === LIB_ITEM ? { toObject: () => libItem({ name: "Pfennig", system: { ...libItem().system, notes: "newer" } }) } : null);
  try {
    const pfennig = fakeCharacterItem({ compendiumSource: "" });
    const groschen = fakeCharacterItem({ source: myItem({ name: "Groschen" }), compendiumSource: "" });
    const own = fakeCharacterItem({ source: myItem({ name: "Heirloom" }), compendiumSource: "" });
    const report = await buildReport([{ document: pfennig, where: "Mara > Pfennig" }, { document: groschen, where: "Mara > Groschen" }, { document: own, where: "Mara > Heirloom" }]);
    assert.deepStrictEqual(report.entries.map(entry => [entry.where, entry.item.status]), [["Mara > Pfennig", "update"], ["Mara > Groschen", "ambiguous"]]);
    assert.deepStrictEqual([report.counts.itemUpdate, report.counts.itemAmbiguous], [1, 1]);
    assert.strictEqual(report.entries[0].item.link, LIB_ITEM);

    await applyReport(report, { update: true });
    assert.strictEqual(pfennig.writes.updates[0]["_stats.compendiumSource"], LIB_ITEM, "the update records the link");
    assert.strictEqual(pfennig.writes.updates[0].system.notes, "newer");
    assert.deepStrictEqual([groschen.writes.updates.length, own.writes.updates.length], [0, 0]);
  } finally { globalThis.fromUuid = saved.fromUuid; globalThis.game.packs = saved.packs; }
});


test("reportFor: narrowed to the copies of one parent; another parent's copy on the same document, and a document with none of this one, are left out", async () => {
  const saved = { fromUuid: globalThis.fromUuid, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, user: globalThis.game.user };
  const entry = { type: "action", name: "Tonic", _source: { system: { actions: [parent({ message: "new" })] } } };
  globalThis.fromUuid = async (uuid) => (uuid === ENTRY ? entry : null);
  globalThis.game.user = { isGM: true };
  try {
    const mixed = fakeDocument("Potion", [child({ message: "old" }), { ...child({ id: "c2", message: "unrelated" }), source: "Compendium.world.actions.Item.OTHER" }]);
    const unrelated = fakeDocument("Bomb", [{ ...child({ id: "c3" }), source: "Compendium.world.actions.Item.OTHER" }]);
    globalThis.game.items = [mixed, unrelated];
    globalThis.game.actors = [];
    globalThis.game.scenes = [];

    const report = await reportFor(ENTRY);
    assert.strictEqual(report.entries.length, 1, "only the document that has a copy of this entry");
    assert.strictEqual(report.entries[0].document, mixed);
    assert.deepStrictEqual(report.entries[0].actions.map(plan => plan.status), ["update"], "only the copy of this entry, not the unrelated action on the same document");
    assert.deepStrictEqual(report.counts, { update: 1, effectUpdate: 0, itemUpdate: 0, link: 0 });

    await applyReport(report, { update: true });
    const written = mixed.writes.updates[0]["system.actions"];
    assert.strictEqual(written[0].message, "new", "the copy of this entry was updated");
    assert.strictEqual(written[1].message, "unrelated", "the other action on the same document is untouched");
    assert.strictEqual(unrelated.writes.updates.length, 0, "a document with none of this entry's copies is never written");
  } finally {
    globalThis.fromUuid = saved.fromUuid; globalThis.game.items = saved.items; globalThis.game.actors = saved.actors; globalThis.game.scenes = saved.scenes; globalThis.game.user = saved.user;
  }
});

test("syncChildrenOf: a GM only, finds and updates the children of this one entry through the same report dialog as Update from library", async () => {
  const saved = { fromUuid: globalThis.fromUuid, items: globalThis.game.items, actors: globalThis.game.actors, scenes: globalThis.game.scenes, user: globalThis.game.user, wait: globalThis.foundry.applications.api.DialogV2.wait };
  const entry = { type: "action", name: "Tonic", uuid: ENTRY, _source: { system: { actions: [parent({ message: "new" })] } } };
  globalThis.fromUuid = async (uuid) => (uuid === ENTRY ? entry : null);
  globalThis.game.items = [fakeDocument("Potion", [child({ message: "old" })])];
  globalThis.game.actors = [];
  globalThis.game.scenes = [];
  globalThis.foundry.applications.api.DialogV2.wait = async () => "update";
  try {
    globalThis.game.user = { isGM: false };
    assert.strictEqual(await syncChildrenOf(entry), undefined, "a non-GM is told, nothing is read or written");
    assert.strictEqual(globalThis.game.items[0].writes.updates.length, 0);

    globalThis.game.user = { isGM: true };
    const done = await syncChildrenOf(entry);
    assert.deepStrictEqual([done.actions, done.effects, done.items], [1, 0, 0]);
    assert.strictEqual(globalThis.game.items[0].writes.updates[0]["system.actions"][0].message, "new");

    globalThis.game.items = [fakeDocument("Nothing to do with it", [])];
    assert.strictEqual(await syncChildrenOf(entry), null, "nothing in the world copies this entry");
  } finally {
    globalThis.fromUuid = saved.fromUuid; globalThis.game.items = saved.items; globalThis.game.actors = saved.actors; globalThis.game.scenes = saved.scenes; globalThis.game.user = saved.user;
    globalThis.foundry.applications.api.DialogV2.wait = saved.wait;
  }
});