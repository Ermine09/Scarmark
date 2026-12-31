// Only an equipped weapon or missile fights (rules/weapon-ready.mjs); what arrives on a character or is put away is not equipped, a natural weapon always is.
import { test } from "node:test";
import assert from "node:assert";
import "./support/foundry-stub.mjs";
import { weaponIsReady, isNaturalWeapon, weaponIsSeen, containerIsSeen, canBeConcealed } from "../module/rules/index.mjs";
import { readyItems } from "../module/helpers/combat/lookup.mjs";
import { takeOffNewItem, takeOffItemPutAway } from "../module/foundry/item-hooks.mjs";
import { equipWeapon, unequipWeapon } from "../module/helpers/weapon-equipping.mjs";

globalThis.foundry.utils ??= {};
globalThis.foundry.utils.getProperty ??= (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
globalThis.foundry.utils.setProperty ??= (object, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  keys.reduce((node, key) => (node[key] ??= {}), object)[last] = value;
};

const system = (extra = {}) => ({ carried: true, container: "", equipped: true, natural: false, quality: 10, ...extra });
const weapon = (id, extra) => ({ id, type: "weapon", system: system(extra) });

test("equipped means marked, carried and not packed; old data without the mark stays equipped; a natural weapon always is", () => {
  assert.strictEqual(weaponIsReady(weapon("a"), false), true);
  assert.strictEqual(weaponIsReady(weapon("a", { equipped: undefined }), false), true);
  assert.strictEqual(weaponIsReady(weapon("a", { equipped: false }), false), false);
  assert.strictEqual(weaponIsReady(weapon("a", { carried: false }), false), false);
  assert.strictEqual(weaponIsReady(weapon("a"), true), false);
  assert.strictEqual(weaponIsReady(weapon("fist", { equipped: false, quality: 0 }), false), true);
  assert.strictEqual(weaponIsReady(weapon("bite", { equipped: false, natural: true }), false), true);
  assert.strictEqual(isNaturalWeapon({ type: "missile", system: system({ quality: 0 }) }), false);
});

test("only the equipped items of a type are offered in a fight", () => {
  const items = [weapon("a"), weapon("b", { equipped: false }), weapon("c", { container: "bag" }), { id: "bag", type: "container", system: {} }];
  items.get = (id) => items.find(item => item.id === id);
  assert.deepStrictEqual(readyItems({ items }, "weapon").map(item => item.id), ["a"]);
});

test("a weapon or missile that arrives on a character or is put away is not equipped; equipping it is", () => {
  const written = [];
  const arriving = (type, extra) => ({ type, parent: { documentName: "Actor" }, system: system(extra), updateSource: (data) => written.push(data) });
  takeOffNewItem(arriving("weapon"));
  takeOffNewItem(arriving("missile"));
  takeOffNewItem(arriving("weapon", { quality: 0 }));
  takeOffNewItem(arriving("gear"));
  assert.deepStrictEqual(written, [{ "system.equipped": false }, { "system.equipped": false }]);
  const after = (changes, options) => {
    const update = { system: { ...changes } };
    takeOffItemPutAway({ type: "missile", _source: { system: system() } }, update, options);
    return update.system.equipped;
  };
  assert.strictEqual(after({ container: "quiver" }), false);
  assert.strictEqual(after({ carried: false }), false);
  assert.strictEqual(after({ quantity: 3 }), undefined);
  assert.strictEqual(after({ container: "quiver" }, { scarmarkWear: true }), undefined);
});

test("equipping carries the item out of its container; a natural weapon cannot be unequipped", async () => {
  const updates = [];
  const sword = { ...weapon("a", { equipped: false, container: "bag" }), update: async (data, options) => updates.push([data, options]) };
  await equipWeapon({}, sword);
  assert.deepStrictEqual(updates, [[{ "system.equipped": true, "system.carried": true, "system.container": "" }, { scarmarkWear: true }]]);
  await unequipWeapon({}, sword);
  assert.deepStrictEqual(updates[1][0], { "system.equipped": false });
  await unequipWeapon({}, { ...sword, system: system({ quality: 0 }) });
  assert.strictEqual(updates.length, 2);
});

test("an onlooker sees an equipped weapon not worn concealed, never a missile or a body part, and the containers carried, not the nested ones", () => {
  const weapon = (extra = {}) => ({ type: "weapon", system: { carried: true, equipped: true, ...extra } });
  assert.strictEqual(weaponIsSeen(weapon(), false), true);
  assert.strictEqual(weaponIsSeen(weapon({ concealed: true }), false), false, "worn concealed");
  const polearm = weapon({ concealed: true, notes: "Polearm" });
  assert.strictEqual(canBeConcealed(polearm), false, "a polearm cannot be concealed");
  assert.strictEqual(weaponIsSeen(polearm, false), true, "a polearm always shows");
  assert.strictEqual(canBeConcealed(weapon()), true);
  assert.strictEqual(weaponIsSeen(weapon({ equipped: false }), false), false, "not equipped");
  assert.strictEqual(weaponIsSeen(weapon(), true), false, "packed in a container");
  assert.strictEqual(weaponIsSeen(weapon({ natural: true }), false), false, "a body part");
  assert.strictEqual(weaponIsSeen({ type: "missile", system: { carried: true, equipped: true } }, false), false, "a missile");
  assert.strictEqual(containerIsSeen({ type: "container", system: { carried: true, container: "" } }), true);
  assert.strictEqual(containerIsSeen({ type: "container", system: { carried: true, container: "backpack" } }), false, "a pouch in a backpack");
  assert.strictEqual(containerIsSeen({ type: "container", system: { carried: false, container: "" } }), false, "not carried");
  assert.strictEqual(containerIsSeen({ type: "gear", system: { carried: true, container: "" } }), false);
});
