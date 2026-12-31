// Modifiers on weapon and armor stats (rules/item-mods.mjs) and repairing armor (rules/armor-care.mjs). All pure.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { itemModsOf, applyItemMods, weaponEffective, armorEffective, gearEffective, injuryEffective, statChangesOf, derivedStatOf, effectiveStat, repairedArmor, armorRepairProblem, repairedWeapon, weaponRepairProblem, isTimedDuration } from "../module/rules/index.mjs";
import { buildEffectTypes } from "../module/view/effects-view.mjs";

const change = (key, value, extra = {}) => ({ key: `system.itemMods.${key}`, type: "add", value, ...extra });
const effect = (changes, extra = {}) => ({ disabled: false, transfer: false, system: { changes }, ...extra });
const add = (value, priority = 20) => ({ type: "add", value, priority });
const set = (value, priority = 50) => ({ type: "override", value, priority });

test("itemModsOf: the item-stat changes of the effects that count, per stat, with their priority", () => {
  const mods = itemModsOf([
    effect([change("impact.edged", 2), change("attack", -1)]),
    effect([change("impact.edged", "1", { type: "override", priority: 5 }), { key: "system.mods.skill.Vitality", type: "add", value: 5 }]),
    effect([change("attack", 9)], { disabled: true }),
    effect([change("attack", 9)], { transfer: true })
  ]);
  assert.deepStrictEqual(mods, { "impact.edged": [add(2), set(1, 5)], attack: [add(-1)] });
});

test("itemModsOf: the types the rules know, a number value, the older modes, the default priority of the type, no effects", () => {
  const mods = itemModsOf([effect([change("attack", 4, { type: "multiply" }), change("attack", 4, { type: "custom" }), change("defense", "x"), { key: "system.itemMods.defense", mode: 2, value: 3 }, { key: "system.itemMods.quality", mode: 5, value: 7 }, change("attack", 1, { priority: null })])]);
  assert.deepStrictEqual(mods, { defense: [add(3)], quality: [set(7)], attack: [{ type: "multiply", value: 4, priority: 10 }, add(1)] });
  assert.deepStrictEqual(itemModsOf([{ changes: [change("attack", 2)] }]), { attack: [add(2)] });
  assert.deepStrictEqual(itemModsOf(undefined), {});
  assert.deepStrictEqual(itemModsOf([]), {});
});

test("applyItemMods: in priority order, an add adds and a set replaces; a set wins over an add by default", () => {
  assert.strictEqual(applyItemMods(5, undefined), 5);
  assert.strictEqual(applyItemMods(5, [add(2), add(-1)]), 6);
  assert.strictEqual(applyItemMods(5, [set(9), add(2)]), 9, "the add has the lower default priority, so it comes first and the set replaces it");
  assert.strictEqual(applyItemMods(5, [add(2, 60), set(9)]), 11, "an add given a later priority is applied on top of the set");
  assert.strictEqual(applyItemMods(5, [set(1, 10), set(3, 10)]), 3, "equal priorities: the later effect wins");
  const times = (value, priority = 10) => ({ type: "multiply", value, priority });
  assert.strictEqual(applyItemMods(5, [add(1), times(2)]), 11, "a multiply comes before an add by default (Foundry's order)");
  assert.strictEqual(applyItemMods(5, [times(2), set(3)]), 3);
  assert.strictEqual(applyItemMods(5, [{ type: "upgrade", value: 8, priority: 40 }]), 8);
  assert.strictEqual(applyItemMods(5, [{ type: "downgrade", value: 2, priority: 30 }]), 2);
});

test("gearEffective and injuryEffective: weight and value (not rounded, never below 0); Wound Level (whole, never below 0) and Heavy Bleeding", () => {
  const times = (value) => ({ type: "multiply", value, priority: 10 });
  assert.deepStrictEqual(gearEffective({ weight: 3, value: 10 }, { weight: [times(0.5)], value: [add(-20)] }), { weight: 1.5, value: 0 });
  assert.deepStrictEqual(gearEffective({ weight: 3, value: 10 }, {}), { weight: 3, value: 10 });
  assert.deepStrictEqual(injuryEffective({ woundLevel: 3, heavyBleeding: true }, { woundLevel: [add(-1)], heavyBleeding: [set(0)] }), { woundLevel: 2, heavyBleeding: false });
  assert.deepStrictEqual(injuryEffective({ woundLevel: 1, heavyBleeding: false }, { woundLevel: [add(-5)], heavyBleeding: [set(1)] }), { woundLevel: 0, heavyBleeding: true });
  assert.deepStrictEqual(injuryEffective({ woundLevel: 3, heavyBleeding: false }, { woundLevel: [times(1.5)] }), { woundLevel: 5, heavyBleeding: false });
});

test("statChangesOf and derivedStatOf: a derived stat takes the adds from the accumulator while it has only adds, else every change of its key in priority order", () => {
  const changes = statChangesOf([{ system: { changes: [{ key: "system.mods.move", type: "add", value: 2 }, { key: "system.mods.move", type: "multiply", value: 2 }, { key: "x", type: "custom", value: 1 }] } }]);
  assert.deepStrictEqual(changes, { "system.mods.move": [add(2), { type: "multiply", value: 2, priority: 10 }] });
  assert.strictEqual(derivedStatOf(10, 0, changes["system.mods.move"]), 22, "Foundry multiplied the accumulator: the changes apply, the multiply first (10 x 2 + 2)");
  assert.strictEqual(derivedStatOf(10, 3, [add(3)]), 13, "only adds: the accumulator");
  assert.strictEqual(derivedStatOf(10, 3, undefined), 13);
  assert.strictEqual(derivedStatOf(10, Number.NaN, undefined), 10, "an accumulator Foundry left as no number counts as 0");
  assert.strictEqual(derivedStatOf(10, 5, [add(5), set(4)]), 4);
});

test("weaponEffective: stored values with the modifiers applied; no aspect (-1) and no durability (0) stay as they are", () => {
  const weapon = { quality: 8, attack: 5, defense: 3, specialization: 2, impact: { blunt: 1, edged: 4, piercing: -1, fire: 0 } };
  assert.deepStrictEqual(weaponEffective(weapon, { quality: [add(2)], attack: [add(2)], specialization: [set(0)], "impact.edged": [add(1)], "impact.piercing": [add(3)], "impact.fire": [set(4)] }), { quality: 10, attack: 7, defense: 3, specialization: 0, impact: { blunt: 1, edged: 5, piercing: -1, fire: 4 }, weight: 0, value: 0 });
  assert.deepStrictEqual(weaponEffective({ ...weapon, weight: 2, value: 8 }, { attack: [{ type: "multiply", value: 1.5, priority: 10 }], weight: [add(1)] }), { quality: 8, attack: 8, defense: 3, specialization: 2, impact: weapon.impact, weight: 3, value: 8 }, "a whole-number stat is rounded");
  assert.deepStrictEqual(weaponEffective(weapon, {}).impact, weapon.impact);
  assert.strictEqual(weaponEffective({ ...weapon, quality: 0 }, { quality: [add(5)] }).quality, 0);
});

test("armorEffective: the protection with the modifiers applied; durability is one number, never below 0, and a worn-out or natural piece stays as it is", () => {
  const armor = { protection: { blunt: 1, edged: 2, piercing: 0, fire: 0 }, quality: 3 };
  assert.deepStrictEqual(armorEffective(armor, { "protection.edged": [add(2)], "protection.fire": [set(1)] }).protection, { blunt: 1, edged: 4, piercing: 0, fire: 1 });
  assert.strictEqual(armorEffective(armor, { quality: [add(2)] }).quality, 5);
  assert.strictEqual(armorEffective(armor, { quality: [set(6)] }).quality, 6);
  assert.strictEqual(armorEffective(armor, { quality: [add(-9)] }).quality, 0);
  assert.strictEqual(armorEffective(armor, {}).quality, 3);
  assert.strictEqual(armorEffective({ ...armor, quality: 0 }, { quality: [add(2)] }).quality, 0);
  assert.strictEqual(armorEffective({ ...armor, quality: -1 }, { quality: [add(2)] }).quality, -1);
});

test("effectiveStat: the effective value when the item has one, else the stored one", () => {
  assert.strictEqual(effectiveStat({ attack: 5, effective: { attack: 7 } }, "attack"), 7);
  assert.strictEqual(effectiveStat({ attack: 5 }, "attack"), 5);
  assert.strictEqual(effectiveStat({ impact: { edged: 2 }, effective: { impact: { edged: 0 } } }, "impact.edged"), 0);
  assert.strictEqual(effectiveStat({ impact: { edged: 2 } }, "impact.edged"), 2);
  assert.strictEqual(effectiveStat({ protection: { blunt: 3 } }, "protection.blunt"), 3);
  assert.strictEqual(effectiveStat({ quality: 8, effective: { quality: 0 } }, "quality"), 0);
});

const piece = (fields = {}) => ({ originalQuality: 8, quality: 3, ...fields });

test("repairedArmor: the piece goes back to its original durability, nothing else changes", () => {
  const armor = piece();
  const copy = structuredClone(armor);
  assert.deepStrictEqual(repairedArmor(armor), { quality: 8 });
  assert.deepStrictEqual(armor, copy);
});

test("repairedArmor: a piece with no original durability is repaired to its current one, else the default", () => {
  assert.strictEqual(repairedArmor(piece({ originalQuality: 0, quality: 6 })).quality, 6);
  assert.strictEqual(repairedArmor(piece({ originalQuality: 0, quality: 0 })).quality, 10);
});

test("armorRepairProblem: natural armor cannot be repaired", () => {
  assert.strictEqual(armorRepairProblem(piece()), null);
  assert.strictEqual(armorRepairProblem(piece({ quality: -1 })), "natural");
});

test("isTimedDuration: world time, rounds and turns are timed; no duration is permanent", () => {
  assert.strictEqual(isTimedDuration({ value: 2, units: "hours" }), true);
  assert.strictEqual(isTimedDuration({ rounds: 3 }), true);
  assert.strictEqual(isTimedDuration({ turns: 1 }), true);
  assert.strictEqual(isTimedDuration({}), false);
  assert.strictEqual(isTimedDuration(undefined), false);
  assert.strictEqual(isTimedDuration({ value: 0, units: "hours" }), false);
});

test("effect picker: gear, a weapon, an armor piece and a wound have their own stats, the character none of them", () => {
  const stats = (type) => buildEffectTypes({}, { localize: key => key }).types.find(entry => entry.type === type).groups.flatMap(group => group.options.map(([key]) => key));
  assert.deepStrictEqual(stats("gear"), ["weight", "value"].map(stat => `system.itemMods.${stat}`));
  assert.deepStrictEqual(stats("weapon"), ["quality", "attack", "defense", "specialization", "impact.blunt", "impact.edged", "impact.piercing", "impact.fire", "weight", "value"].map(stat => `system.itemMods.${stat}`));
  assert.deepStrictEqual(stats("armor"), ["quality", "protection.blunt", "protection.edged", "protection.piercing", "protection.fire", "weight", "value"].map(stat => `system.itemMods.${stat}`));
  assert.deepStrictEqual(stats("wound"), ["woundLevel", "heavyBleeding"].map(stat => `system.itemMods.${stat}`));
  assert.ok(stats("character").every(key => !key.startsWith("system.itemMods.")));
});

test("weapon repair is checked against quality: a broken weapon is repaired by clearing the flag, a natural weapon (quality 0) and a weapon that is not broken are refused", () => {
  assert.strictEqual(weaponRepairProblem({ quality: 5, broken: true }), null);
  assert.strictEqual(weaponRepairProblem({ quality: 0, broken: true }), "naturalWeapon");
  assert.strictEqual(weaponRepairProblem({ quality: 5, broken: false }), "intact");
  assert.strictEqual(weaponRepairProblem({ broken: true }), "naturalWeapon", "no durability at all counts as a natural weapon");
  assert.deepStrictEqual(repairedWeapon(), { broken: false });
});
