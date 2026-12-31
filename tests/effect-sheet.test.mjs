// The effect sheet: its view model (view/effect-sheet-view.mjs), its template (templates/effect/sheet.hbs) and the rules an immediate effect rewrites by (rules/rewrite.mjs). All run without Foundry.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { SYSTEM_ID } from "../module/constants.mjs";
import { changeOf, rewriteTarget, rewrittenValues, rewrittenItem, itemModsOf, isImmediateEffect } from "../module/rules/index.mjs";
import { buildEffectTypes, rowsForType, transfersToOwner } from "../module/view/effects-view.mjs";
import { buildEffectSheet } from "../module/view/effect-sheet-view.mjs";
import { createRenderer } from "./support/render.mjs";

const t = (key) => key;
/** A library effect (it sits nowhere yet), so every type is offered. */
const library = null;
const sheet = (effect, onItem = false, parent = library) => buildEffectSheet(effect, { picker: buildEffectTypes({ ...effect, parent }, { localize: t, skillNames: ["Vitality"] }), localize: t, onItem, parentType: parent?.type ?? "" });
const effect = (scope = {}, extra = {}) => ({ name: "Tonic", flags: { [SYSTEM_ID]: scope }, system: { changes: [{ key: "system.attributes.str.base", type: "add", value: 2, priority: null, phase: "initial" }] }, ...extra });
const selected = (options) => options.filter(entry => entry.selected).map(entry => entry.value);

test("changeOf: add, multiply, at least, at most and set with a number, the default priority of the type, nothing else", () => {
  assert.deepStrictEqual(changeOf({ key: "a", type: "add", value: "3" }), { key: "a", type: "add", value: 3, priority: 20 });
  assert.deepStrictEqual(changeOf({ key: "a", type: "override", value: 1, priority: 7 }), { key: "a", type: "override", value: 1, priority: 7 });
  assert.deepStrictEqual(changeOf({ key: "a", mode: 5, value: 1 }), { key: "a", type: "override", value: 1, priority: 50 });
  assert.deepStrictEqual(changeOf({ key: "a", type: "multiply", value: 2 }), { key: "a", type: "multiply", value: 2, priority: 10 });
  assert.deepStrictEqual(changeOf({ key: "a", mode: 1, value: "1.5" }), { key: "a", type: "multiply", value: 1.5, priority: 10 });
  assert.deepStrictEqual(changeOf({ key: "a", type: "upgrade", value: 4 }), { key: "a", type: "upgrade", value: 4, priority: 40 });
  for (const change of [{ key: "a", type: "custom", value: 2 }, { key: "a", mode: 0, value: 2 }, { key: "a", type: "add", value: "" }, { key: "a", type: "add", value: null }, { key: "a", type: "add", value: "x" }]) assert.strictEqual(changeOf(change), null);
});

test("rewriteTarget: attribute bases, fatigue, nerves and skill levels can be rewritten, the mods of an effect cannot", () => {
  assert.deepStrictEqual(rewriteTarget("system.attributes.str.base"), { kind: "actor", path: "system.attributes.str.base" });
  assert.deepStrictEqual(rewriteTarget("system.resources.fatigue"), { kind: "actor", path: "system.resources.fatigue" });
  assert.deepStrictEqual(rewriteTarget("system.resources.stress"), { kind: "actor", path: "system.resources.stress" });
  assert.deepStrictEqual(rewriteTarget("system.mods.skill.Vitality"), { kind: "skill", name: "Vitality" });
  for (const key of ["system.mods.meleeAttack", "system.mods.skills.combat", "system.mods.skill.", "system.attributes.str.effective", ""]) assert.strictEqual(rewriteTarget(key), null);
  assert.deepStrictEqual(rewriteTarget("system.attributes.@pick.base"), { kind: "actor", path: "system.attributes.@pick.base" }, "the attribute of the player's choice is offered to an immediate effect (it is picked before the rewrite)");
  assert.deepStrictEqual(rewriteTarget("system.mods.skill.@pick"), { kind: "skill", name: "@pick" });
});

test("rewrittenValues: a multiply is rounded to a whole number", () => {
  assert.deepStrictEqual(rewrittenValues({ a: 5 }, [{ key: "a", type: "multiply", value: 1.5, priority: 10 }]), { a: 8 });
  assert.deepStrictEqual(rewrittenValues({ a: 5 }, [{ key: "a", type: "multiply", value: 2, priority: 10 }, { key: "a", type: "add", value: 1, priority: 20 }]), { a: 11 }, "multiply comes first by default");
});

test("rewrittenItem: weight and value of any gear (not rounded, never below 0), the Wound Level and Heavy Bleeding of a wound", () => {
  const mods = (changes) => itemModsOf([{ system: { changes } }]);
  const change = (stat, type, value) => ({ key: `system.itemMods.${stat}`, type, value });
  assert.deepStrictEqual(rewrittenItem("gear", { weight: 2, value: 10 }, mods([change("weight", "multiply", 0.25), change("value", "add", -20)])), { "system.weight": 0.5, "system.value": 0 });
  assert.deepStrictEqual(rewrittenItem("weapon", { quality: 5, weight: 3, value: 4 }, mods([change("value", "override", 12)])), { "system.value": 12 });
  assert.deepStrictEqual(rewrittenItem("injury", { woundLevel: 3, heavyBleeding: true }, mods([change("woundLevel", "add", -1), change("heavyBleeding", "override", 0)])), { "system.woundLevel": 2, "system.heavyBleeding": false });
  assert.deepStrictEqual(rewrittenItem("injury", { woundLevel: 1, heavyBleeding: false }, mods([change("woundLevel", "add", -3), change("heavyBleeding", "add", 1)])), { "system.woundLevel": 0, "system.heavyBleeding": true });
});

test("rewrittenValues: the changes of a key apply in priority order to its stored value, never below 0", () => {
  const add = (key, value, priority = 20) => ({ key, type: "add", value, priority });
  const set = (key, value, priority = 50) => ({ key, type: "override", value, priority });
  assert.deepStrictEqual(rewrittenValues({ a: 5, b: 2 }, [add("a", 2), add("b", -9), add("c", 1)]), { a: 7, b: 0 });
  assert.deepStrictEqual(rewrittenValues({ a: 5 }, [set("a", 9), add("a", 2)]), { a: 9 });
  assert.deepStrictEqual(rewrittenValues({ a: 5 }, []), {});
});

test("rewrittenItem: a weapon's stats and durability, an armor piece's protection and durability, nothing the item lacks", () => {
  const mods = (changes) => itemModsOf([{ system: { changes } }]);
  const add = (stat, value) => ({ key: `system.itemMods.${stat}`, type: "add", value });
  const weapon = { quality: 15, attack: 3, defense: 1, specialization: 0, impact: { blunt: 2, edged: 4, piercing: -1, fire: 0 } };
  assert.deepStrictEqual(rewrittenItem("weapon", weapon, mods([add("attack", 2), add("quality", 4), add("impact.edged", -9), add("impact.piercing", 3), add("protection.blunt", 1)])), { "system.attack": 5, "system.quality": 16, "system.impact.edged": 0 });
  assert.deepStrictEqual(rewrittenItem("weapon", { ...weapon, quality: 0 }, mods([add("quality", 3)])), {});
  const armor = { protection: { blunt: 1, edged: 2, piercing: 0, fire: 0 }, quality: 3 };
  const update = rewrittenItem("armor", armor, mods([add("quality", 2), add("protection.edged", 1)]));
  assert.strictEqual(update["system.quality"], 5);
  assert.strictEqual(update["system.protection.edged"], 3);
  assert.strictEqual(armor.quality, 3);
  assert.deepStrictEqual(rewrittenItem("armor", { ...armor, quality: 0 }, mods([add("quality", 2)])), {});
});

test("isImmediateEffect: only an effect flagged immediate", () => {
  assert.strictEqual(isImmediateEffect(effect({ immediate: true })), true);
  assert.strictEqual(isImmediateEffect(effect({ immediate: false })), false);
  assert.strictEqual(isImmediateEffect(effect()), false);
});

test("effect sheet: a character effect lists the character stats and every change type, with the priority of each row", () => {
  const view = sheet(effect());
  assert.deepStrictEqual(selected(view.typeOptions), ["character"]);
  assert.deepStrictEqual(selected(view.kindOptions), ["ongoing"]);
  assert.deepStrictEqual(view.rows[0].typeOptions.map(entry => entry.value), ["add", "multiply", "upgrade", "downgrade", "override"]);
  assert.deepStrictEqual(selected(view.rows[0].keyGroups.flatMap(group => group.options)), ["system.attributes.str.base"]);
  assert.strictEqual(view.rows[0].priorityHint, "20");
  assert.ok(view.showDuration && view.showUnique);
  assert.ok(!view.showOnHit && !view.showRepair);
});

test("effect sheet: an immediate character effect offers only stored values (also the ones of the player's choice) and add, multiply or set, and lasts nothing", () => {
  const view = sheet(effect({ immediate: true }));
  assert.deepStrictEqual(selected(view.kindOptions), ["immediate"]);
  assert.deepStrictEqual(view.rows[0].typeOptions.map(entry => entry.value), ["add", "multiply", "override"]);
  const keys = view.rows[0].keyGroups.flatMap(group => group.options.map(entry => entry.value));
  assert.ok(keys.includes("system.attributes.str.base") && keys.includes("system.resources.fatigue") && keys.includes("system.mods.skill.Vitality"));
  assert.ok(keys.every(key => !key.startsWith("system.mods.") || key.startsWith("system.mods.skill.")));
  assert.ok(keys.includes("system.mods.skill.@pick") && keys.includes("system.attributes.@pick.base"));
  assert.ok(!keys.includes("system.rollMods.skill.@pick"), "a roll modifier is not a stored value");
  assert.ok(!view.showDuration && !view.showUnique);
});

test("effect sheet: a weapon effect lists weapon stats and add, multiply or set; on hit only on a weapon that is ongoing; repair only on immediate armor", () => {
  const weapon = sheet(effect({ effectType: "weapon" }));
  assert.ok(weapon.showOnHit);
  assert.deepStrictEqual(weapon.rows[0].typeOptions.map(entry => entry.value), ["add", "multiply", "override"]);
  assert.ok(weapon.rows[0].keyGroups.some(group => group.options.some(entry => entry.value === "system.itemMods.attack")));
  assert.ok(!sheet(effect({ effectType: "weapon", immediate: true })).showOnHit);
  assert.ok(!sheet(effect({ effectType: "armor" })).showRepair);
  assert.ok(sheet(effect({ effectType: "armor", immediate: true, alteration: "repair" })).repair);
});

test("effect sheet: a key no stat list offers is kept in a group of its own; an effect on a weapon starts as a weapon effect unless it transfers", () => {
  const odd = effect();
  odd.system.changes[0].key = "system.custom.thing";
  assert.deepStrictEqual(sheet(odd).rows[0].keyGroups.at(-1).options.map(entry => entry.value), ["system.custom.thing"]);
  const onWeapon = { documentName: "Item", type: "weapon", parent: { documentName: "Actor", items: [] } };
  assert.deepStrictEqual(selected(sheet(effect(), true, onWeapon).typeOptions), ["weapon"]);
  assert.deepStrictEqual(selected(sheet(effect({}, { transfer: true }), true, onWeapon).typeOptions), ["character"]);
  assert.ok(sheet(effect({}, { transfer: true }), true, onWeapon).showTransfer, "an effect saved with transfer keeps the box, so it can be unticked");
  assert.ok(!sheet(effect()).showTransfer);
});

test("effect sheet: a trait, an injury and the physical items pass a character effect to the owner (the box); an effect about the item shows none", () => {
  const on = (type) => ({ documentName: "Item", type, parent: { documentName: "Actor", items: [] } });
  assert.ok(sheet(effect(), true, on("trait")).showTransfer);
  assert.ok(sheet(effect({ effectType: "character" }), true, on("injury")).showTransfer);
  assert.ok(!sheet(effect(), true, on("injury")).showTransfer, "a wound effect (the start on an injury) changes the wound, it passes nothing on");
  for (const type of ["gear", "weapon", "armor", "missile", "container"]) assert.ok(sheet(effect({ effectType: "character" }), true, on(type)).showTransfer, type);
  assert.ok(!sheet(effect({ effectType: "gear" }), true, on("gear")).showTransfer, "an effect about the gear itself passes nothing on");
});

test("effect sheet: on an item the item's own kind and the character; on an actor only the character; a library effect any kind", () => {
  const types = (parent) => sheet(effect(), Boolean(parent), parent).typeOptions.map(entry => entry.value);
  assert.deepStrictEqual(types(null), ["character", "gear", "weapon", "armor", "wound"]);
  assert.deepStrictEqual(types({ documentName: "Actor", items: [] }), ["character"]);
  assert.deepStrictEqual(types({ documentName: "Item", type: "weapon" }), ["character", "weapon"]);
  const blank = (parent) => sheet({ name: "New", flags: {}, system: { changes: [] } }, true, parent).typeOptions.map(entry => entry.value);
  assert.deepStrictEqual(blank({ documentName: "Item", type: "weapon" }), ["character", "weapon"], "a new effect on a weapon may be about its owner");
  assert.deepStrictEqual(blank({ documentName: "Item", type: "gear" }), ["character", "gear"], "a gear item may hold a character effect, for its owner or for Consume");
  assert.deepStrictEqual(blank({ documentName: "Item", type: "trait" }), ["character"]);
  assert.deepStrictEqual(types({ documentName: "Item", type: "missile" }), ["character", "gear"]);
  assert.deepStrictEqual(types({ documentName: "Item", type: "injury" }), ["character", "wound"]);
  assert.deepStrictEqual(types({ documentName: "Item", type: "trait" }), ["character"]);
  assert.deepStrictEqual(selected(sheet(effect(), true, { documentName: "Item", type: "injury" }).typeOptions), ["wound"], "a new effect on a wound starts as a wound effect");
});

test("effect sheet template: renders the rows, the kind choice and the sections the view model switches on", () => {
  const renderer = createRenderer();
  const html = renderer.render("systems/scarmark/templates/effect/sheet.hbs", sheet(effect({ effectType: "weapon" })));
  const names = [
    "name", "disabled", "flags.scarmark.effectType", "flags.scarmark.kind", "system.changes.0.key", "system.changes.0.type",
    "system.changes.0.value", "system.changes.0.priority", "system.changes.0.phase", "duration.value", "duration.units",
    "flags.scarmark.unique", "flags.scarmark.onHit", "flags.scarmark.onHitTest", "flags.scarmark.onHitEffect",
    "flags.scarmark.charges"
  ];
  for (const name of names) assert.ok(html.includes(`name="${name}"`), name);
  for (const action of ["editImage", "addChange", "deleteChange"]) assert.ok(html.includes(`data-action="${action}"`), action);
  assert.ok(!html.includes("prose-mirror"), "an effect has no description on this sheet");
  const immediate = renderer.render("systems/scarmark/templates/effect/sheet.hbs", sheet(effect({ effectType: "armor", immediate: true })));
  assert.ok(immediate.includes('name="repair"') && !immediate.includes('name="duration.value"') && !immediate.includes("onHitTest"));
});

test("rowsForType: kept as they are, unless the type was just changed: then the stats the new type does not offer go, a blank row stays", () => {
  const picker = buildEffectTypes({}, { localize: t });
  const rows = [{ key: "system.attributes.str.base" }, { key: "" }, { key: "system.itemMods.attack" }];
  assert.deepStrictEqual(rowsForType(rows, picker, "weapon", false), rows);
  assert.deepStrictEqual(rowsForType(rows, picker, "weapon", true), [{ key: "" }, { key: "system.itemMods.attack" }]);
  assert.deepStrictEqual(rowsForType(rows, picker, "character", true), [{ key: "system.attributes.str.base" }, { key: "" }]);
  assert.deepStrictEqual(rowsForType(rows, picker, "unknown", true), [{ key: "" }]);
});

test("an effect of a potion is about the kind of its line's target and nothing else, so the sheet opens for every target", () => {
  const potion = { documentName: "Item", type: "potion" };
  const line = (target) => ({ name: "Line", flags: { [SYSTEM_ID]: target ? { potionTarget: target } : {} }, system: { changes: [] }, parent: potion });
  for (const [target, type] of [["creature", "character"], ["weapon", "weapon"], ["armor", "armor"], ["wound", "wound"], ["", "character"]]) {
    const picker = buildEffectTypes(line(target), { localize: t, skillNames: [] });
    assert.deepStrictEqual([picker.start, picker.types.map(entry => entry.type)], [type, [type]], target || "toxicity");
    assert.doesNotThrow(() => buildEffectSheet(line(target), { picker, localize: t, onItem: true, parentType: "potion" }), target || "toxicity");
  }
});

test("transfersToOwner: a character effect added to an item that hands effects on passes to the owner, not on a consumable", () => {
  assert.strictEqual(transfersToOwner({ type: "gear", system: {} }), true);
  assert.strictEqual(transfersToOwner({ type: "weapon", system: {} }), true);
  assert.strictEqual(transfersToOwner({ type: "trait", system: {} }), true);
  assert.strictEqual(transfersToOwner({ type: "gear", system: { consumable: true } }), false, "its effects go on the one who consumes it");
  assert.strictEqual(transfersToOwner({ type: "potion", system: {} }), false, "a potion's effects are lines for its targets");
  assert.strictEqual(transfersToOwner({ type: "spell", system: {} }), false);
});
