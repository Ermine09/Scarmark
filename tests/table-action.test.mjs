// The "roll table" action (helpers/actions/tables.mjs): it rolls once on a table of the compendium "Scarmark Tables" (or a world compendium of the same name), finds the table again by its remembered name when the uuid went stale, and tells the user when it cannot. Fake tables and documents only.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { PACKS } from "../module/constants.mjs";
import { ACTION_TRIGGERS, ACTION_KIND_TABLE } from "../module/config/index.mjs";
import { runActions } from "../module/helpers/actions/run.mjs";
import { rememberEntryNames } from "../module/helpers/actions/entries.mjs";
import { listRollTables } from "../module/helpers/roll-tables.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";

const warnings = [];
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { isGM: false };
  globalThis.game.macros = [];
  globalThis.game.packs = [];
});

const fakePack = (collection, entries, documentName = "RollTable") => ({ collection, documentName, visible: true, metadata: { label: collection, packageName: collection.split(".")[0] }, getIndex: async () => entries.map(([_id, name]) => ({ _id, name })) });
const withPacks = (list) => { globalThis.game.packs = { get: id => list.find(p => p.collection === id), filter: test => list.filter(test) }; };

const mara = { documentName: "Actor", id: "mara", uuid: "Actor.mara", name: "Mara" };
const itemWith = (actions, flags = {}) => ({ name: "Potion", uuid: "Item.p", parent: mara, system: { actions }, effects: { get: () => undefined }, getFlag: (scope, key) => flags[key], setFlag: async () => {} });
const action = (fields = {}) => ({ id: "a1", kind: "table", when: "used", rollTable: "Compendium.scarmark.tables.RollTable.t1", ...fields });
const table = (draws, extra = {}) => ({ uuid: "Compendium.scarmark.tables.RollTable.t1", documentName: "RollTable", name: "Potion Side Effects", draw: async () => { draws.push("draw"); }, ...extra });
const live = (...docs) => { globalThis.fromUuid = async (uuid) => docs.find(doc => doc.uuid === uuid) ?? null; };

test("the table action rolls the table once, as the character that uses the item", async () => {
  const draws = [];
  live(table(draws));
  assert.strictEqual(await runActions(itemWith([action()]), "used"), 1);
  assert.deepStrictEqual(draws, ["draw"], "one draw");
  assert.deepStrictEqual(warnings, []);
});

test("a table that is gone is reported and nothing is rolled", async () => {
  live();
  assert.strictEqual(await runActions(itemWith([action()]), "used"), 0);
  assert.match(warnings.join(" "), /tableMissing/);
});

test("something that is not a table is refused too (a uuid that names another kind of document)", async () => {
  const draws = [];
  live(table(draws, { documentName: "Macro" }));
  assert.strictEqual(await runActions(itemWith([action()]), "used"), 0);
  assert.deepStrictEqual(draws, []);
  assert.match(warnings.join(" "), /tableMissing/);
});

test("a table in a rebuilt compendium is found again by the name the item remembers", async () => {
  const draws = [];
  withPacks([fakePack(PACKS.tables, [["t9", "POTION  Side Effects"]])]);
  live(table(draws, { uuid: "Compendium.scarmark.tables.RollTable.t9" }));
  const item = itemWith([action({ rollTable: "Compendium.scarmark.tables.RollTable.OLD" })], { entryNames: { a1: "potion side effects" } });
  assert.strictEqual(await runActions(item, "used"), 1);
  assert.deepStrictEqual(draws, ["draw"]);
});

test("an item remembers the name of the table it rolls", async () => {
  const written = [];
  live(table([]));
  const item = itemWith([action()]);
  item.setFlag = async (scope, key, value) => { written.push(value); };
  assert.strictEqual(await rememberEntryNames(item), 1);
  assert.deepStrictEqual(written, [{ a1: "Potion Side Effects" }]);
});

test("the table list holds the system tables and those of a world compendium of the same name, sorted, the world one winning a name clash", async () => {
  withPacks([fakePack(PACKS.tables, [["1", "Wild magic"], ["2", "Loot"]]), fakePack("world.tables", [["9", "loot"], ["8", "Bear traps"]])]);
  assert.deepStrictEqual((await listRollTables()).map(entry => entry.name), ["Bear traps", "loot", "Wild magic"]);
  withPacks([]);
  assert.deepStrictEqual(await listRollTables(), [], "no compendium of tables: nothing to pick from");
});

test("the table action is offered by used, consumed, inspected, taken, hit, the region and a behavior of a trap actor, and not by owned or placed", () => {
  const offering = Object.entries(ACTION_TRIGGERS).filter(([, trigger]) => !trigger.chained && !trigger.retired).filter(([, trigger]) => !trigger.kinds || trigger.kinds.includes(ACTION_KIND_TABLE)).map(([name]) => name);
  assert.deepStrictEqual(offering.sort(), ["avoidCf", "avoidCs", "avoidMf", "avoidMs", "consumed", "destroyed", "disarmCf", "disarmCs", "disarmMf", "disarmMs", "hit", "inspected", "region", "spotCf", "spotCs", "spotMf", "spotMs", "taken", "used"]);
});

test("the Actions panel lists the tables for a table row and keeps a table that is gone as missing", () => {
  const tables = [{ uuid: "Compendium.scarmark.tables.RollTable.t1", name: "Potion Side Effects" }];
  const rowOf = (fields, flags = {}) => prepareActionsPanel({ documentName: "Item", type: "gear", _source: { flags: { scarmark: flags }, system: { usable: true, actions: [action(fields)] } } }, "system.actions", { tables }).rows[0];
  const row = rowOf({});
  assert.strictEqual(row.isTable, true);
  assert.strictEqual(row.isEffect, false);
  assert.deepStrictEqual(row.rollTable.options.map(option => [option.value, option.selected]), [["Compendium.scarmark.tables.RollTable.t1", true]]);
  const gone = rowOf({ rollTable: "Compendium.scarmark.tables.RollTable.OLD" }, { entryNames: { a1: "Old table" } });
  assert.strictEqual(gone.rollTable.options.at(-1).value, "Compendium.scarmark.tables.RollTable.OLD");
  assert.match(gone.rollTable.options.at(-1).label, /Old table/);
});
