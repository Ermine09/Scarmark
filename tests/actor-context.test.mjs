// The row builders of the Combat and Armor tabs and the weight context (sheets/actor-context.mjs). Fake actors and items only; the sheets themselves need Foundry (docs/SMOKE_TEST.md).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { meleeRows, missileRows, armorLocationRows, injuryRows, prepareCombat, prepareInventory, prepareWeight } from "../module/sheets/actor-context.mjs";

const items = (list) => Object.assign([...list], { get: (id) => list.find(item => item.id === id) });
const actorOf = (list, system = {}) => ({ items: items(list), system: { resources: { fatigue: 2, spiritCapacity: 5 }, wl: 1, burden: 0, ...system }, _source: { system: { resources: { fatigue: 4 } } } });
const weapon = (id, system = {}) => ({ id, type: "weapon", name: id, img: `${id}.svg`, system: { carried: true, quantity: 1, quality: 10, impact: { blunt: 1, edged: -1, piercing: 0, fire: -1 }, ...system } });

test("meleeRows: only what is ready, a missing aspect (-1) shows as a dash", () => {
  const sword = weapon("sword");
  const packed = weapon("packed", { container: "bag" });
  const actor = actorOf([sword, packed, { id: "bag", type: "container", system: {} }]);
  const rows = meleeRows(actor, actor.items);
  assert.deepStrictEqual(rows.map(row => row.id), ["sword"], "a weapon packed in a container is on the Gear tab");
  assert.deepStrictEqual([rows[0].b, rows[0].e, rows[0].p, rows[0].f], [1, "—", 0, "—"]);
});

test("missileRows: none without ready missile weapons", () => {
  const actor = actorOf([weapon("sword")]);
  assert.deepStrictEqual(missileRows(actor, actor.items), []);
});

test("armorLocationRows: a row per location with its type and side, and no layers without worn armor", () => {
  const head = { id: "l1", name: "Head", type: "armorLocation", system: { locationType: "head", side: "", notes: "helm" } };
  const arm = { id: "l2", name: "Left arm", type: "armorLocation", system: { locationType: "arm", side: "left", notes: "" } };
  const actor = actorOf([head, arm]);
  const rows = armorLocationRows(actor, [head, arm]);
  assert.deepStrictEqual(rows.map(row => [row.id, row.type, row.side, row.layers]), [["l1", "head", "", 0], ["l2", "arm", "left", 0]]);
  assert.deepStrictEqual([rows[0].b, rows[0].e, rows[0].p, rows[0].f], [0, 0, 0, 0]);
  assert.strictEqual(rows[0].notes, "helm");
});

test("injuryRows: the fatal state in the form of the wounded one, none for a plain wound", () => {
  const injury = (id, system) => ({ id, type: "injury", name: id, system: { woundLevel: 2, daysLeft: 3, vital: "", treated: false, leeched: true, heavyBleeding: false, bleedWl: 0, notes: "", arrowhead: false, ...system } });
  const actor = { system: { gender: "female" } };
  const rows = injuryRows(actor, [injury("cut", {}), injury("fatal", { vital: "dying" })]);
  assert.deepStrictEqual(rows.map(row => [row.id, row.dying, row.treatable, row.leechable]), [["cut", false, true, false], ["fatal", true, true, false]]);
  assert.strictEqual(rows[0].fatal, "");
  assert.ok(rows[1].fatal.length, "a fatal wound names its state");
});

test("prepareCombat: a stat-less actor (a container) has no combat block; others get the stored Fatigue", () => {
  const container = { items: items([]), system: {}, _source: { system: {} } };
  const context = {};
  prepareCombat(context, container, container.items);
  assert.deepStrictEqual(context, {});
  const actor = actorOf([weapon("sword")]);
  prepareCombat(context, actor, actor.items);
  assert.deepStrictEqual(context.combat, { fatigue: 2, fatigueSource: 4 });
  assert.deepStrictEqual(context.meleeWeapons.map(row => row.id), ["sword"]);
  assert.deepStrictEqual(context.injuries, []);
});

test("prepareWeight: the passengers join the gear weight, the gear summary stays", () => {
  const context = {};
  prepareWeight(context, { prototypeToken: { width: 1, height: 1 }, system: { gearSummary: { total: 10 }, load: { passengers: [{ name: "Mara", kg: 2 }, { name: "Joss", kg: 1 }] } } });
  assert.strictEqual(context.livingLoad.kg, 3);
  assert.strictEqual(context.livingLoad.names, "Mara, Joss");
  assert.ok(context.gearTotal > 10);
  const alone = {};
  prepareWeight(alone, { prototypeToken: { width: 1, height: 1 }, system: { gearSummary: { total: 10 } } });
  assert.strictEqual(alone.livingLoad, null);
  assert.strictEqual(alone.gearTotal, 10);
});

test("prepareInventory: worn armor and ready weapons stay on the Gear tab, marked as in use; natural ones are not listed", () => {
  const armor = (id, system = {}) => ({ id, type: "armor", name: id, system: { carried: true, quantity: 1, layer: 2, ...system } });
  const list = [weapon("sword"), weapon("spare", { equipped: false }), weapon("claw", { natural: true }), armor("mail", { worn: true }), armor("cloak", { worn: false }), armor("skin", { worn: true, layer: 0 })];
  const actor = actorOf(list);
  const Sheet = class { static PARTS = { armor: {} }; };
  const context = {};
  prepareInventory(context, Object.assign(new Sheet(), { document: actor }), actor.items);
  assert.ok(context.canWearArmor);
  assert.deepStrictEqual(context.weaponItems.map(item => item.id).sort(), ["spare", "sword"]);
  assert.deepStrictEqual(context.armorItems.map(item => item.id).sort(), ["cloak", "mail"]);
  assert.deepStrictEqual(Object.keys(context.inUse).sort(), ["mail", "sword"]);
});

test("prepareInventory: a sheet without an Armor tab (a chest, a pile) marks nothing", () => {
  const actor = actorOf([weapon("sword")]);
  const Sheet = class { static PARTS = {}; };
  const context = {};
  prepareInventory(context, Object.assign(new Sheet(), { document: actor }), actor.items);
  assert.deepStrictEqual(context.inUse, {});
  assert.deepStrictEqual(context.weaponItems.map(item => item.id), ["sword"]);
});
