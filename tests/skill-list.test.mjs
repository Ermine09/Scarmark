import { headerSkill, skillGroups, languageSplit } from "../module/view/actor-view.mjs";
// The hardcoded skill list (config/skills.mjs) and the pure rules around it (rules/skills.mjs): the records an actor's skills are read as, and the migration of the old skill items.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { SKILLS, SKILL_BY_KEY, REPLACED_SKILLS, SKILL_CATEGORIES, ESOTERIC_KINDS, ATTRIBUTES, SUNSIGNS } from "../module/config/index.mjs";
import { listedAndOld, skillRecords, skillsFromItems, ownSkillOf, refersTo, keyOf, slug, skillBase } from "../module/rules/index.mjs";
import { ROOT, langFile, flatten } from "./support/lang-rules.mjs";

const en = flatten(langFile("en"));
const attrs = (o = {}) => Object.fromEntries(Object.entries({ str: 12, sta: 11, dex: 14, agl: 10, wil: 13, per: 9, pre: 8, int: 15, spi: 7, ...o }).map(([k, v]) => [k, { base: v }]));
const skillItem = (name, system = {}, extra = {}) => ({ _id: extra._id ?? name, type: "skill", name, flags: extra.flags ?? {}, system: { level: 0, faithPoints: 0, notes: "", ...system } });
const defSystem = (key) => {
  const def = SKILL_BY_KEY.get(key);
  return { category: def.category, esotericKind: def.esotericKind ?? "", attribute1: def.attributes[0], attribute2: def.attributes[1], attribute3: def.attributes[2], sunsignBonuses: def.sunsignBonuses.map(([sunsign, bonus]) => ({ sunsign, bonus })) };
};

test("skill list: unique keys made from the English name, known categories, kinds, attributes and sunsigns, an icon that exists and an English name in en.json", () => {
  assert.strictEqual(SKILL_BY_KEY.size, SKILLS.length, "no key twice");
  for (const skill of SKILLS) {
    assert.strictEqual(skill.key, slug(skill.name), skill.key);
    assert.ok(SKILL_CATEGORIES.includes(skill.category), skill.key);
    assert.strictEqual(skill.category === "esoterics", ESOTERIC_KINDS.includes(skill.esotericKind), `${skill.key}: a kind exactly for esoterics`);
    assert.strictEqual(skill.attributes.length, 1, skill.key);   // one attribute per skill since 1.5.6
    for (const key of skill.attributes) assert.ok(ATTRIBUTES[key], `${skill.key}: ${key}`);
    for (const [sunsign, bonus] of skill.sunsignBonuses) assert.ok(SUNSIGNS[sunsign] && Number.isInteger(bonus) && bonus > 0, `${skill.key}: ${sunsign}`);
    assert.ok(existsSync(join(ROOT, "icons", skill.img)), `${skill.key}: icons/${skill.img}`);
    assert.strictEqual(en[`SCARMARK.SkillName.${skill.key}`], skill.name, `${skill.key}: the English shown name is the rules name`);
  }
  for (const [gone, keys] of Object.entries(REPLACED_SKILLS)) {
    assert.ok(!SKILL_BY_KEY.has(gone), gone);
    for (const key of keys) assert.ok(SKILL_BY_KEY.has(key), key);
  }
});

test("skillRecords: one record per stored or fixed skill of the list, in list order, shaped like the old skill item; a key the list does not know is skipped", () => {
  const stored = { stealth: { level: 20, faithPoints: 0, notes: "quiet" }, vitality: { level: 35 }, "no-such-skill": { level: 99 } };
  const records = skillRecords(stored, attrs(), key => `name of ${key}`);
  assert.deepStrictEqual(records.filter(r => stored[r.key]).map(r => r.key), ["vitality", "stealth"]);
  assert.ok(!records.some(r => r.key === "no-such-skill"));
  const stealth = records.find(r => r.key === "stealth");
  assert.strictEqual(stealth.id, "stealth");
  assert.strictEqual(stealth.type, "skill");
  assert.strictEqual(stealth.listed, true);
  assert.strictEqual(stealth.name, "name of stealth");
  assert.deepStrictEqual({ ...stealth.system, sb: undefined, cap: undefined, overCap: undefined, esl: undefined }, { ...defSystem("stealth"), level: 20, faithPoints: 0, notes: "quiet", sb: undefined, cap: undefined, overCap: undefined, esl: undefined });
  assert.strictEqual(stealth.system.sb, skillBase(attrs(), ["agl"]));
  assert.strictEqual(stealth.system.cap, stealth.system.sb * 5);
  assert.strictEqual(stealth.system.overCap, 20 > stealth.system.cap);
  assert.strictEqual(stealth.system.esl, 20, "standalone ESL = SL; the actor's derived chain finishes it");
  assert.deepStrictEqual(records[0].system.notes, "", "missing fields are the defaults");
  assert.strictEqual(keyOf(stealth), "stealth");
  for (const reference of ["stealth", "Stealth", "name of stealth"]) assert.ok(refersTo(stealth, reference), reference);
  assert.ok(!refersTo(stealth, "Dodge"));
  // Every skill but the languages and the religions is there without being stored, at level 0 (Vitality is computed), in the order of the list.
  const bare = skillRecords(undefined, attrs(), key => key);
  assert.deepStrictEqual(bare.map(r => r.key), SKILLS.filter(def => def.fixed).map(def => def.key));
  assert.deepStrictEqual(SKILLS.filter(def => !def.fixed && def.esotericKind !== "religion").map(def => def.key), ["language-other"]);
  assert.ok(bare.every(r => r.fixed && (r.derived || r.system.level === 0)));
  assert.strictEqual(skillRecords({ "arcane-entropy": { level: 40 } }, attrs(), key => key).find(r => r.key === "arcane-entropy").system.level, 40);
});

test("skillsFromItems: an item of the list by its key flag, its English original or its own name becomes a stored skill with its level, Faith Points and notes", () => {
  const items = [
    skillItem("Úhyb", { level: 40, notes: "Fixed SB3 / SB4", ...defSystem("dodge") }, { flags: { world: { smCsOriginal: [{ path: "name", text: "Dodge" }] } } }),
    skillItem("My stealth", { level: 25, ...defSystem("stealth") }, { flags: { scarmark: { key: "stealth" } } }),
    skillItem("Erminfried", { level: 30, faithPoints: 7, ...defSystem("erminfried") }),
    { _id: "sword", type: "weapon", name: "Sword", system: {} }
  ];
  const { skills, moved, unknown } = skillsFromItems(items);
  assert.deepStrictEqual(skills, {
    dodge: { level: 40, faithPoints: 0, notes: "Fixed SB3 / SB4" },
    stealth: { level: 25, faithPoints: 0, notes: "" },
    erminfried: { level: 30, faithPoints: 7, notes: "" }
  });
  assert.deepStrictEqual(moved.map(m => [m.id, m.keys, m.differs]), [["Úhyb", ["dodge"], false], ["My stealth", ["stealth"], false], ["Erminfried", ["erminfried"], false]]);
  assert.deepStrictEqual(unknown, []);
});

test("skillsFromItems: an item without its English original is found by a localized name of the list", () => {
  const { skills, moved } = skillsFromItems([skillItem("Zápas zbraní", { level: 33 })], {}, new Map([[slug("Zápas zbraní"), "close-combat"]]));
  assert.deepStrictEqual(skills, { "close-combat": ownSkillOf({ level: 33 }) });
  assert.strictEqual(moved.length, 1);
});

test("skillsFromItems: the old Arcane gives its level to every Arcane school the actor has no item of", () => {
  const arcane = skillItem("Arcane", { level: 65 });
  const { skills, moved } = skillsFromItems([arcane]);
  assert.deepStrictEqual(Object.keys(skills), REPLACED_SKILLS.arcane);
  for (const key of REPLACED_SKILLS.arcane) assert.strictEqual(skills[key].level, 65);
  assert.deepStrictEqual(moved.map(m => [m.id, m.keys.length, m.differs]), [["Arcane", 7, false]]);

  // An Arcane school of its own keeps its own level, even a lower one, in either order.
  for (const items of [[arcane, skillItem("Arcane: Entropy", { level: 10 })], [skillItem("Arcane: Entropy", { level: 10 }), arcane]]) {
    const result = skillsFromItems(items).skills;
    assert.strictEqual(result["arcane-entropy"].level, 10);
    assert.strictEqual(result["arcane-warding"].level, 65);
  }
});

test("skillsFromItems: two items of one skill keep the higher level; what the actor stores already wins; an unknown skill stays", () => {
  const items = [skillItem("Dodge", { level: 20, notes: "first" }), skillItem("dodge", { level: 45 }, { _id: "second" }), skillItem("Swimming", { level: 30 }), skillItem("Stealth", { level: 50 })];
  const { skills, moved, unknown } = skillsFromItems(items, { stealth: { level: 5, faithPoints: 0, notes: "" } });
  assert.deepStrictEqual(skills.dodge, { level: 45, faithPoints: 0, notes: "first" }, "the higher level; the notes of the other one when it has none");
  assert.deepStrictEqual(skills.stealth, { level: 5, faithPoints: 0, notes: "" }, "the stored skill is kept, the item is still moved (deleted)");
  assert.deepStrictEqual(moved.map(m => m.id), ["Dodge", "second", "Stealth"]);
  assert.deepStrictEqual(unknown.map(u => [u.id, u.name]), [["Swimming", "Swimming"]]);
});

test("skillsFromItems: an item whose attributes, sunsign bonuses or category say something else than the list is reported (the list wins); a pre-1.0.51 category is the same as its new one", () => {
  const same = skillItem("Stealth", { ...defSystem("stealth"), category: "physical" });
  const otherAttributes = skillItem("Dodge", { ...defSystem("dodge"), attribute3: "str" });
  const otherBonuses = skillItem("Initiative", { ...defSystem("initiative"), sunsignBonuses: [] });
  const reordered = skillItem("Vitality", { ...defSystem("vitality"), sunsignBonuses: [...defSystem("vitality").sunsignBonuses].reverse() });
  const { moved } = skillsFromItems([same, otherAttributes, otherBonuses, reordered]);
  assert.deepStrictEqual(moved.map(m => [m.id, m.differs]), [["Stealth", false], ["Dodge", true], ["Initiative", true], ["Vitality", false]]);
});

test("skillsFromItems: a skill item with Active Effects of its own stays (deleting it would take them away)", () => {
  const withEffect = { ...skillItem("Dodge", { level: 40 }), effects: [{ _id: "e1", name: "Blessing" }] };
  const { skills, moved, unknown } = skillsFromItems([withEffect]);
  assert.deepStrictEqual([skills, moved, unknown.map(u => u.id)], [{}, [], ["Dodge"]]);
});

test("skillsFromItems: no items, no skill items or no stored skills", () => {
  assert.deepStrictEqual(skillsFromItems([]), { skills: {}, moved: [], unknown: [] });
  assert.deepStrictEqual(skillsFromItems([{ type: "gear", name: "Rope", system: {} }], null), { skills: {}, moved: [], unknown: [] });
});

test("listedAndOld: a fixed skill the actor stores nothing for gives way to an old item of the same skill", () => {
  const old = skillItem("Dodge", { level: 40 });
  const keys = (stored) => listedAndOld(skillRecords(stored, attrs(), key => key), [old], stored).filter(skill => keyOf(skill) === "dodge");
  assert.deepStrictEqual(keys({}), [old]);
  assert.strictEqual(keys({ dodge: { level: 5 } }).length, 2, "a stored one stays beside the item");
  assert.ok(listedAndOld(skillRecords({}, attrs(), key => key), [old], {}).some(skill => skill.key === "riding"), "the other fixed skills stay");
});

test("Vitality is computed from the Skill Base, whatever level was stored; the header shows it against that full value", () => {
  const [vitality] = skillRecords({ vitality: { level: 3 } }, attrs(), key => key);
  assert.deepStrictEqual([vitality.key, vitality.derived, vitality.system.level], ["vitality", true, vitality.system.sb * 5]);
  vitality.system.esl = vitality.system.level - 15;
  const line = headerSkill([vitality]);
  assert.deepStrictEqual([line.esl, line.level, line.pct], [vitality.system.esl, vitality.system.level, Math.round(line.esl / line.level * 100)]);
  assert.ok(!skillGroups([{ key: "skill" }], [vitality])[0].skills.length, "not in the lists");
});

test("languages: any number of them, each with its own name and level, in a block after the general skills; all answer to Language - Other", () => {
  const stored = { "language-aB3": { level: 36, label: "Fey" }, "language-other": { level: 20 } };
  const records = skillRecords(stored, attrs(), key => key);
  const languages = records.filter(r => r.language);
  assert.deepStrictEqual(languages.map(r => [r.id, r.name, r.system.level]), [["language-aB3", "Fey", 36], ["language-other", "language-other", 20]]);
  for (const language of languages) assert.ok(refersTo(language, "Language - Other"));
  assert.deepStrictEqual(languages.filter(language => refersTo(language, "language-aB3")).map(r => r.id), ["language-aB3"], "an effect on one picked language changes only that one");
  const [general, tongues] = languageSplit(skillGroups([{ key: "skill", noAdd: true }], records));
  const literacy = general.skills.find(skill => skill.key === "literacy");
  assert.ok(literacy.fixed);
  assert.strictEqual(literacy.system.level, 0);
  assert.strictEqual(literacy.system.sb, 15, "Literacy uses INT 15 alone (one attribute since 1.5.6)");
  assert.strictEqual(literacy.system.cap, 75, "its cap is the stored INT x 5");
  assert.ok(general.skills.every(skill => !skill.language) && general.noAdd);
  assert.deepStrictEqual([tongues.skills.length, tongues.noAdd, tongues.addAction], [2, false, "addLanguage"]);
});

test("listedAndOld: the computed Vitality stays before an old Vitality item", () => {
  const old = skillItem("Vitality", { level: 40 });
  const found = listedAndOld(skillRecords({}, attrs(), key => key), [old], {}).filter(skill => keyOf(skill) === "vitality");
  assert.deepStrictEqual([found.length, found[0].derived], [2, true]);
});
