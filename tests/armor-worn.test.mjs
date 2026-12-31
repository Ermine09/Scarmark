// Armor is on only when it is put on (rules/armor-worn.mjs): only then it protects and lets its effects act; what arrives on a character or is put away is not worn.
import { test } from "node:test";
import assert from "node:assert";
import "./support/foundry-stub.mjs";
import { armorIsOn, startsOff, putsAway } from "../module/rules/index.mjs";
import { armorProtection } from "../module/helpers/combat/armor.mjs";
import { takeOffNewItem, takeOffItemPutAway } from "../module/foundry/item-hooks.mjs";
import { isOfArmorNotWorn, isOfItemNotCarried } from "../module/foundry/worn-effects.mjs";
import { wearArmor, takeOffArmor } from "../module/helpers/armor-wearing.mjs";

globalThis.foundry.utils ??= {};
globalThis.foundry.utils.getProperty ??= (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
globalThis.foundry.utils.setProperty ??= (object, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  keys.reduce((node, key) => (node[key] ??= {}), object)[last] = value;
};

const system = (extra = {}) => ({ carried: true, container: "", worn: true, layer: 5, quality: 6, quantity: 1, protection: { blunt: 5 }, coverage: [{ type: "chest", side: "", wear: 0 }], ...extra });
const cuirass = (id, extra) => ({ id, type: "armor", system: system(extra) });
const actorWith = (...items) => ({ documentName: "Actor", items: Object.assign(items, { get: (id) => items.find(item => item.id === id) }) });

test("only the cuirass that is on protects; the spare one in the inventory does not count", () => {
  assert.strictEqual(armorProtection(actorWith(cuirass("a"), cuirass("b", { worn: false })), "chest", "blunt"), 5);
  assert.strictEqual(armorProtection(actorWith(cuirass("a"), cuirass("b")), "chest", "blunt"), 10);
});

test("armor saved before has no mark and stays on; put away or packed it is off; natural armor is always on", () => {
  assert.strictEqual(armorIsOn(system({ worn: undefined }), false), true);
  assert.strictEqual(armorIsOn(system(), true), false);
  assert.strictEqual(armorIsOn(system({ carried: false }), false), false);
  assert.strictEqual(armorIsOn(system({ worn: false, layer: 0 }), false), true);
  assert.strictEqual(armorIsOn(system({ worn: false, quality: -1 }), false), true);
});

test("armor that arrives on a character starts off, natural armor does not", () => {
  assert.strictEqual(startsOff(system()), true);
  assert.strictEqual(startsOff(system({ layer: 0 })), false);
  const written = [];
  const arriving = (parent, extra) => ({ type: "armor", parent, system: system(extra), updateSource: (data) => written.push(data) });
  takeOffNewItem(arriving({ documentName: "Actor" }));
  takeOffNewItem(arriving({ documentName: "Actor" }, { quality: -1 }));
  takeOffNewItem(arriving(null));
  assert.deepStrictEqual(written, [{ "system.worn": false }]);
});

test("putting a piece away or bringing it back takes it off; other changes and putting it on do not", () => {
  assert.strictEqual(putsAway(system(), { quality: 3 }), false);
  assert.strictEqual(putsAway(system(), { carried: true, container: "" }), false);
  assert.strictEqual(putsAway(system(), { container: "bag" }), true);
  const after = (stored, changes, options) => {
    const update = { system: { ...changes } };
    takeOffItemPutAway({ type: "armor", _source: { system: stored } }, update, options);
    return update.system.worn;
  };
  assert.strictEqual(after(system(), { carried: false }), false);
  assert.strictEqual(after(system({ carried: false }), { carried: true }), false);
  assert.strictEqual(after(system({ container: "bag" }), { container: "" }), false);
  assert.strictEqual(after(system(), { quality: 2 }), undefined);
  assert.strictEqual(after(system({ carried: false }), { carried: true }, { scarmarkWear: true }), undefined);
});

test("the effects of a piece act only while it is worn", () => {
  const effectOf = (extra, transfer = true) => {
    const item = { documentName: "Item", ...cuirass("helm", extra) };
    item.parent = actorWith(item);
    return { transfer, parent: item };
  };
  assert.strictEqual(isOfArmorNotWorn(effectOf()), false);
  assert.strictEqual(isOfArmorNotWorn(effectOf({ worn: false })), true);
  assert.strictEqual(isOfArmorNotWorn(effectOf({ worn: false }, false)), false, "an effect on the piece itself stays");
});

test("the effects a gear item or a weapon hands on act only while it is carried, also inside a carried container", () => {
  const effectOf = (extra, { transfer = true, bag = true } = {}) => {
    const fish = { documentName: "Item", id: "fish", type: "gear", system: { carried: true, container: "", ...extra } };
    const sack = { documentName: "Item", id: "sack", type: "container", system: { carried: bag, container: "" } };
    fish.parent = actorWith(fish, sack);
    return { transfer, parent: fish };
  };
  assert.strictEqual(isOfItemNotCarried(effectOf()), false);
  assert.strictEqual(isOfItemNotCarried(effectOf({ carried: false })), true, "put aside");
  assert.strictEqual(isOfItemNotCarried(effectOf({ container: "sack" })), false, "in a carried sack");
  assert.strictEqual(isOfItemNotCarried(effectOf({ container: "sack" }, { bag: false })), true, "in a sack that is not carried");
  assert.strictEqual(isOfItemNotCarried(effectOf({ carried: false }, { transfer: false })), false, "an effect on the item itself stays");
  assert.strictEqual(isOfItemNotCarried({ transfer: true, parent: { documentName: "Item", type: "gear", system: { carried: false }, parent: null } }), false, "not on a character");
  const sword = { documentName: "Item", id: "sword", type: "weapon", system: { carried: false, container: "" } };
  sword.parent = actorWith(sword);
  assert.strictEqual(isOfItemNotCarried({ transfer: true, parent: sword }), true, "a weapon put aside");
});

test("putting on carries the piece out of its container; natural armor cannot be taken off", async () => {
  const updates = [];
  const piece = { ...cuirass("a", { worn: false, container: "bag" }), update: async (data, options) => updates.push([data, options]) };
  await wearArmor(actorWith(piece), piece);
  assert.deepStrictEqual(updates, [[{ "system.worn": true, "system.carried": true, "system.container": "" }, { scarmarkWear: true }]]);
  await takeOffArmor(actorWith(piece), piece);
  assert.deepStrictEqual(updates[1][0], { "system.worn": false });
  await takeOffArmor(actorWith(piece), { ...piece, system: system({ layer: 0 }) });
  assert.strictEqual(updates.length, 2);
});
