// What an effect can change since the effects rework, and the change action that makes it (rules/change-action.mjs): the derived stats of a character with add, multiply and set (data/base-actor-schema.mjs applyDerivedCombat with rules/derived.mjs derivedStatOf), a wound effect on its injury, and the effects "of your choice" (rules/effect-picks.mjs). The dialogs of the picks need Foundry (docs/SMOKE_TEST.md).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { applyDerivedCombat } from "../module/data/base-actor-schema.mjs";
import { picksOf, withPicks, itemKindOf, changeEffectData, changeActionFromEffect, changeConversionProblem, entriesNamed, missingEntryActions } from "../module/rules/index.mjs";
import { SYSTEM_ID } from "../module/constants.mjs";

const ATTRIBUTE_KEYS = ["str", "sta", "dex", "agl", "wil", "per", "pre", "int", "spi"];

/** A character with every attribute at 10, the given items and effects, prepared as after Foundry applied the effects (`mods` is what Foundry left in the accumulators). */
function prepared({ effects = [], items = [], mods = {} } = {}) {
  const list = Object.assign([...items], { get: (id) => items.find(item => item.id === id) });
  const actor = { items: list, appliedEffects: effects };
  const system = {
    attributes: Object.fromEntries(ATTRIBUTE_KEYS.map(key => [key, { base: 10 }])),
    resources: { fatigue: 0, condition: { value: 0, max: 0 }, move: { value: 0, max: 0 } },
    mods: { meleeAttack: 0, injury: 0, endurance: 0, move: 0, skills: {}, skill: {}, ...mods },
    skillList: []
  };
  applyDerivedCombat(system, actor);
  return system;
}

const change = (key, type, value) => ({ system: { changes: [{ key, type, value }] } });

test("derived stats: with no effect, Endurance and Condition 10, Move 10, Burden 0", () => {
  const system = prepared();
  assert.deepStrictEqual([system.endurance, system.condition.value, system.move, system.burden], [10, 10, 10, 0]);
});

test("derived stats: Move and Endurance (max Condition) take add, multiply and set", () => {
  // Foundry multiplied the empty accumulator (0 x 2): the chain does the multiply itself.
  assert.strictEqual(prepared({ effects: [change("system.mods.move", "multiply", 2)], mods: { move: 0 } }).move, 20);
  assert.strictEqual(prepared({ effects: [change("system.mods.move", "add", 3)], mods: { move: 3 } }).move, 13);
  assert.strictEqual(prepared({ effects: [change("system.mods.move", "override", 4)], mods: { move: 4 } }).move, 4);
  const tough = prepared({ effects: [change("system.mods.endurance", "multiply", 1.5)] });
  assert.deepStrictEqual([tough.endurance, tough.condition.max, tough.condition.value], [15, 15, 15]);
});

test("derived stats: Condition is set or changed after the wounds, never below 0 or above Endurance", () => {
  assert.strictEqual(prepared({ effects: [change("system.mods.condition", "override", 3)] }).condition.value, 3);
  assert.strictEqual(prepared({ effects: [change("system.mods.condition", "add", 5)], mods: { condition: 5 } }).condition.value, 10);
  assert.strictEqual(prepared({ effects: [change("system.mods.condition", "add", -15)], mods: { condition: -15 } }).condition.value, 0);
  const hurt = prepared({ effects: [change("system.mods.condition", "override", 3)] });
  assert.notStrictEqual(hurt.condition.band, "ok", "the band follows the Condition the effect set");
});

test("derived stats: Burden (load steps) can be set, lowers AGL and so Move, and stays within 0 and the base AGL", () => {
  const heavy = prepared({ effects: [change("system.mods.burden", "override", 2)] });
  assert.deepStrictEqual([heavy.burden, heavy.attributes.agl.effective, heavy.move], [2, 8, 8]);
  assert.strictEqual(prepared({ effects: [change("system.mods.burden", "override", 99)] }).burden, 10, "capped at the base AGL");
  assert.strictEqual(prepared({ effects: [change("system.mods.burden", "add", -3)], mods: { burden: -3 } }).burden, 0);
});

test("a wound effect: the actor's Wound Level and bleeding count read the effective values of the injury", () => {
  const injury = { id: "w1", type: "injury", system: { woundLevel: 3, heavyBleeding: true, vital: "", effective: { woundLevel: 1, heavyBleeding: false } } };
  const system = prepared({ items: [injury] });
  assert.deepStrictEqual([system.wl, system.heavyBleed, system.condition.value], [1, 0, 9]);
});

test("picksOf and withPicks: the placeholders of a skill and an attribute of the player's choice, replaced by what was picked", () => {
  const data = { name: "Inspired", system: { changes: [
    { key: "system.mods.skill.@pick", type: "add", value: 10 },
    { key: "system.rollMods.attribute.@pick", type: "add", value: 5 },
    { key: "system.mods.move", type: "add", value: 1 }
  ] } };
  assert.deepStrictEqual(picksOf(data), ["skill", "attribute"]);
  assert.deepStrictEqual(picksOf({ system: { changes: [{ key: "system.mods.move" }] } }), []);
  const done = withPicks(data, { skill: "stealth", attribute: "dex" });
  assert.deepStrictEqual(done.system.changes.map(entry => entry.key), ["system.mods.skill.stealth", "system.rollMods.attribute.dex", "system.mods.move"]);
  assert.strictEqual(data.system.changes[0].key, "system.mods.skill.@pick", "the original is left as it was");
  assert.strictEqual(withPicks(data, { skill: "stealth" }).system.changes[1].key, "system.rollMods.attribute.@pick", "a kind nobody picked keeps its placeholder");
});

test("itemKindOf: an effect about gear, a weapon, an armor piece or a wound goes on an item; a character effect and an older one without a type do not", () => {
  const typed = (effectType) => ({ flags: { [SYSTEM_ID]: { effectType } } });
  assert.deepStrictEqual(["gear", "weapon", "armor", "wound"].map(type => itemKindOf(typed(type))), ["gear", "weapon", "armor", "wound"]);
  assert.strictEqual(itemKindOf(typed("character")), null);
  assert.strictEqual(itemKindOf(typed("bogus")), null);
  assert.strictEqual(itemKindOf({}), null);
});

test("changeEffectData: a change action rewrites once with an immediate effect made from itself, about the kind it says", () => {
  const action = { name: "", about: "character", changes: [{ key: "system.attributes.str.base", type: "add", value: 1 }, { key: "system.rollMods.all", type: "multiply", value: 2 }, { key: "", type: "add", value: 1 }] };
  const data = changeEffectData(action, { name: "Strength tonic", img: "potion.webp" });
  assert.deepStrictEqual([data.name, data.img, data.transfer, data.duration], ["Strength tonic", "potion.webp", false, {}]);
  assert.deepStrictEqual(data.system.changes.map(change => [change.key, change.type, change.value]), [["system.attributes.str.base", "add", "1"], ["system.rollMods.all", "add", "2"]], "a roll modifier only adds; a row with no stat is left out");
  assert.deepStrictEqual(data.flags[SYSTEM_ID], { effectType: "character", immediate: true });
  assert.strictEqual(changeEffectData({ ...action, name: "Mend" }, { name: "x" }).name, "Mend");
  assert.strictEqual(changeEffectData({ ...action, about: "weapon" }, { name: "Oil" }).flags[SYSTEM_ID].effectType, "weapon", "an item kind: the player picks the item");
  assert.strictEqual(changeEffectData({ ...action, about: "pickSkill" }, { name: "Focus" }).flags[SYSTEM_ID].effectType, "character", "a skill of the player's choice is the character's");
});

test("changeActionFromEffect and changeConversionProblem: an older add-effect action that sent an immediate effect of its item becomes a change action; an on-hit poison stays", () => {
  const effect = { name: "Warmth", flags: { [SYSTEM_ID]: { effectType: "character", immediate: true } }, system: { changes: [{ key: "system.resources.fatigue", type: "add", value: "-2" }, { key: "system.attributes.str.base", mode: 1, value: "2" }] } };
  const action = { id: "a1", kind: "effect", name: "", when: "consumed", on: "self", effect: "e1" };
  assert.deepStrictEqual(changeActionFromEffect(effect, action), { id: "a1", kind: "change", name: "Warmth", when: "consumed", on: "self", effect: "", about: "character", changes: [{ key: "system.resources.fatigue", type: "add", value: -2 }, { key: "system.attributes.str.base", type: "multiply", value: 2 }] });
  assert.strictEqual(changeActionFromEffect({ system: { changes: [{ key: "system.mods.skill.@pick", value: 5 }] } }, action).about, "pickSkill");
  assert.strictEqual(changeActionFromEffect({ flags: { [SYSTEM_ID]: { effectType: "wound" } }, system: { changes: [] } }, action).about, "wound");
  assert.strictEqual(changeConversionProblem(effect), null);
  assert.strictEqual(changeConversionProblem({ ...effect, flags: { [SYSTEM_ID]: { onHit: true } } }), "onHit");
});

test("entriesNamed: one name, one library effect (case and spacing ignored); the entry being saved again does not clash with itself", () => {
  const entries = [{ uuid: "A", name: "is freshly shaved" }, { uuid: "B", name: "Is  Freshly shaved" }, { uuid: "C", name: "smells nice" }];
  assert.deepStrictEqual(entriesNamed(entries, "IS FRESHLY SHAVED").map(entry => entry.uuid), ["A", "B"]);
  assert.deepStrictEqual(entriesNamed(entries, "smells nice", "C"), []);
});

test("missingEntryActions: a bundle that got one more action after it was copied gives the copy the new one, linked; an old copy without ids is left alone", () => {
  const entry = { name: "Full bath", actions: [{ id: "x1", kind: "effect", effect: "U1" }, { id: "x2", kind: "effect", effect: "U2" }, { id: "x3", kind: "effect", effect: "U3" }] };
  let n = 0;
  const newId = () => `new${++n}`;
  const copies = [{ id: "c1", source: "E", sourceId: "x1" }, { id: "c2", source: "E", sourceId: "x2" }];
  assert.deepStrictEqual(missingEntryActions(copies, uuid => (uuid === "E" ? entry : null), newId), [{ index: -1, status: "add", next: { id: "new1", kind: "effect", effect: "U3", name: "Full bath", source: "E", sourceId: "x3" } }]);
  assert.deepStrictEqual(missingEntryActions([{ id: "c1", source: "E", sourceId: "" }], () => entry, newId), []);
  assert.deepStrictEqual(missingEntryActions([{ id: "c1", source: "gone", sourceId: "x1" }], () => null, newId), []);
});

test("mayMoveNow: in a running combat a player moves a token of it only on its turn; a GM, a token outside the fight, a combat not started or the setting off move freely", async () => {
  const { mayMoveNow } = await import("../module/rules/index.mjs");
  const base = { enabled: true, isGM: false, started: true, inCombat: true, isCurrent: false };
  assert.strictEqual(mayMoveNow(base), false);
  assert.strictEqual(mayMoveNow({ ...base, isCurrent: true }), true);
  assert.strictEqual(mayMoveNow({ ...base, isGM: true }), true);
  assert.strictEqual(mayMoveNow({ ...base, inCombat: false }), true);
  assert.strictEqual(mayMoveNow({ ...base, started: false }), true);
  assert.strictEqual(mayMoveNow({ ...base, enabled: false }), true);
});

test("mayMoveWithMove: a player cannot move a token whose Move is 0; a GM, an actor with no Move and a Move above 0 move freely", async () => {
  const { mayMoveWithMove } = await import("../module/rules/index.mjs");
  assert.strictEqual(mayMoveWithMove({ isGM: false, move: 0 }), false);
  assert.strictEqual(mayMoveWithMove({ isGM: false, move: 4 }), true);
  assert.strictEqual(mayMoveWithMove({ isGM: true, move: 0 }), true);
  assert.strictEqual(mayMoveWithMove({ isGM: false, move: undefined }), true);
});

test("cleanup: one name key (case, spacing and dash kind), the magic missile shots and cost from one rule", async () => {
  const { nameKey, magicMissileShots, magicMissileCost } = await import("../module/rules/index.mjs");
  const { normalizeName } = await import("../module/helpers/packs.mjs");
  assert.strictEqual(nameKey("Long–Sword  I"), nameKey("long-sword i"));
  assert.strictEqual(normalizeName, nameKey, "the pack helper is the same function");
  assert.strictEqual(nameKey(undefined), "");
  assert.deepStrictEqual([magicMissileShots(7, { spellClass: 3 }), magicMissileShots(7, { spellClass: 0 }), magicMissileShots(undefined, { spellClass: 2 })], [2, 7, 0]);
  assert.deepStrictEqual([magicMissileCost({ spellClass: 3 }), magicMissileCost({}), magicMissileCost({ spellClass: 0 })], [3, 1, 1]);
});

test("freeName: the base name when free, else the first free number", async () => {
  const { freeName } = await import("../module/rules/index.mjs");
  assert.strictEqual(freeName("New Effect", () => false), "New Effect");
  const taken = new Set(["New Effect", "New Effect 2"]);
  assert.strictEqual(freeName("New Effect", name => taken.has(name)), "New Effect 3");
});

test("changeEffectData: a change about a wound may be limited to one kind of wound", () => {
  const flags = (action) => changeEffectData({ changes: [], ...action }, { name: "x" }).flags.scarmark;
  assert.equal(flags({ about: "wound", woundAspect: "piercing" }).woundAspect, "piercing");
  assert.equal(flags({ about: "wound", woundAspect: "" }).woundAspect, undefined);
  assert.equal(flags({ about: "wound", woundAspect: "bogus" }).woundAspect, undefined);
  assert.equal(flags({ about: "weapon", woundAspect: "piercing" }).woundAspect, undefined);
});
