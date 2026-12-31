// An item is known by its stable key, whatever it is called; without one by the English original the translation macro stores, or by its name.
import { test } from "node:test";
import assert from "node:assert";
import "./support/foundry-stub.mjs";
import { isShield } from "../module/helpers/combat/lookup.mjs";
import { findSkillByName } from "../module/helpers/skills.mjs";
import { slug, rulesName, keyOf, itemNames, refersTo, isArmorPiercing, isPolearm, skillRoll, rollBonus } from "../module/rules/index.mjs";
import { offeredRef } from "../module/view/skill-refs.mjs";

const weapon = (name, flags, system = { isShield: false }) => ({ name, flags, system });
const renamed = (name, original) => weapon(name, { world: { smCsOriginal: [{ path: "system.notes", text: "x" }, { path: "name", text: original }] } });

test("translated shields: the stored English name counts, a plain name works as before", () => {
  assert.strictEqual(rulesName(renamed("Pukléř", "Buckler")), "Buckler");
  assert.ok(isShield(renamed("Pukléř", "Buckler")));
  assert.ok(isShield(weapon("Round Shield", undefined)));
  assert.ok(!isShield(renamed("Dlouhý meč", "Longsword")));
  assert.ok(!isShield(weapon("Pukléř", {})));
  assert.strictEqual(rulesName(weapon("Meč", { world: { smCsOriginal: [{ path: "system.notes", text: "x" }] } })), "Meč");
});

test("translated skills: found by the Czech and by the English name, and effects on either name count once", () => {
  const skill = { ...renamed("Úhyb", "Dodge"), type: "skill" };
  const actor = { items: [skill] };
  assert.strictEqual(findSkillByName(actor, "dodge"), skill);
  assert.strictEqual(findSkillByName(actor, "Úhyb"), skill);
  assert.strictEqual(findSkillByName(actor, "Stealth"), undefined);
  assert.deepStrictEqual(itemNames(skill), ["Úhyb", "Dodge"]);
  assert.deepStrictEqual(itemNames({ name: "Dodge" }), ["Dodge"]);
  assert.strictEqual(rollBonus({ skill: { Dodge: 10, "Úhyb": 5 } }, skillRoll(...itemNames(skill))), 15);
});

const keyed = (name, key, extra = {}) => ({ type: "skill", name, flags: { scarmark: { key } }, system: {}, ...extra });

test("keys: a stored key survives any new name; without one the key comes from the English original or the name", () => {
  assert.strictEqual(slug("Language - Other"), "language-other");
  assert.strictEqual(slug("Pukléř"), "pukler");
  assert.strictEqual(keyOf({ name: "Close Combat" }), "close-combat");
  assert.strictEqual(keyOf(renamed("Úhyb", "Dodge")), "dodge");
  assert.strictEqual(keyOf(keyed("Cokoli", "close-combat")), "close-combat");
  assert.strictEqual(keyOf(keyed("Close Combat", "")), "close-combat");
  const skill = keyed("Rvačka", "close-combat");
  const actor = { items: [skill, keyed("Close Combat", "other")] };
  assert.strictEqual(findSkillByName(actor, "Rvačka"), skill);
  assert.strictEqual(findSkillByName({ items: [skill] }, "Close Combat"), skill);
  assert.ok(refersTo(skill, "close-combat") && refersTo(skill, "CLOSE COMBAT") && !refersTo(skill, "dodge") && !refersTo(skill, ""));
  assert.strictEqual(rollBonus({ skill: { "close-combat": 10, "Close Combat": 1 } }, skillRoll(...itemNames(skill))), 11);
  assert.ok(isShield({ name: "Malá deska", flags: { scarmark: { key: "buckler" } }, system: {} }));
});

test("keys: armor-piercing and polearm follow the box when set, else the name or the note", () => {
  assert.ok(isArmorPiercing({ name: "Arrow (Bodkin)" }));
  assert.ok(!isArmorPiercing({ name: "Arrow (Bodkin)", flags: { scarmark: { armorPiercing: false } } }));
  assert.ok(isArmorPiercing({ name: "Šíp", flags: { scarmark: { armorPiercing: true } } }));
  assert.ok(isPolearm({ name: "Kůsa", system: { notes: "WR: Polearm" } }));
  assert.ok(isPolearm({ name: "Kůsa", flags: { scarmark: { polearm: true } }, system: {} }));
  assert.ok(!isPolearm({ name: "Meč", system: { notes: "" } }));
});

test("keys: a reference stored with a name selects the offered key of the same skill", () => {
  const offered = ["system.mods.skill.close-combat", "system.rollMods.skill.close-combat", "skill:close-combat", "attribute:str"];
  assert.strictEqual(offeredRef("system.mods.skill.Close Combat", offered), "system.mods.skill.close-combat");
  assert.strictEqual(offeredRef("skill:Close Combat", offered), "skill:close-combat");
  assert.strictEqual(offeredRef("skill:Unknown", offered), "skill:Unknown");
  assert.strictEqual(offeredRef("system.mods.defense", offered), "system.mods.defense");
});
