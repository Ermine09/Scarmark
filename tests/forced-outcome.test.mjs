// Forced outcomes: an effect makes a roll always succeed or always fail (rules/roll-mods.mjs forcedOutcome, forceLevel); the roll says so on its card, and the effect sheet offers it.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ROLL_OUTCOME_KEY_PREFIX, ROLL_OUTCOMES } from "../module/config/index.mjs";
import { forcedOutcome, forceLevel, buildRollMods, attributeRoll, skillRoll } from "../module/rules/index.mjs";
import { rollActionTest } from "../module/helpers/actions/rolls.mjs";
import { buildEffectTypes, effectKeyLabel } from "../module/view/effects-view.mjs";
import { buildEffectSheet } from "../module/view/effect-sheet-view.mjs";
import { changeValueText } from "../module/view/item-tooltip.mjs";
import { offeredRef } from "../module/view/skill-refs.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const lang = (file) => JSON.parse(readFileSync(join(ROOT, "lang", file), "utf8")).SCARMARK;

beforeEach(() => resetStubState());

const always = (outcome, scope, value = 1) => ({ key: `${ROLL_OUTCOME_KEY_PREFIX}${outcome}.${scope}`, type: "add", value });
const effect = (name, ...changes) => ({ name, system: { changes } });

test("forcedOutcome: the effects that force a roll of these scopes, by name", () => {
  const blessing = effect("Blessing", always("success", "allSkills"));
  assert.deepStrictEqual(forcedOutcome([blessing], skillRoll("Stealth")), { outcome: "success", by: ["Blessing"] });
  assert.deepStrictEqual(forcedOutcome([blessing], attributeRoll("dex")), { outcome: null, by: [] }, "an attribute test is not a skill test");
  assert.deepStrictEqual(forcedOutcome([effect("Doom", always("failure", "all"))], ["attack"]), { outcome: "failure", by: ["Doom"] }, "all is every roll");
  assert.deepStrictEqual(forcedOutcome([effect("Clumsy", always("failure", "attribute.dex"))], attributeRoll("dex")).outcome, "failure");
  assert.deepStrictEqual(forcedOutcome([effect("Sneak", always("success", "skill.stealth"))], skillRoll("Stealth")).outcome, "success", "a skill is compared as a slug");
  assert.deepStrictEqual(forcedOutcome([effect("Sneak", always("success", "skill.stealth"))], skillRoll("Climbing")).outcome, null);
  assert.deepStrictEqual(forcedOutcome([effect("Guard", always("success", "dodge"))], ["defense", "block"]).outcome, null, "one defense is not another");
});

test("forcedOutcome: both kinds cancel out; switched off, disabled and other changes do nothing; several effects are all named once", () => {
  assert.deepStrictEqual(forcedOutcome([effect("Blessing", always("success", "allSkills")), effect("Curse", always("failure", "skill.stealth"))], skillRoll("Stealth")), { outcome: null, by: [] });
  assert.strictEqual(forcedOutcome([effect("Off", always("success", "all", 0))], ["attack"]).outcome, null, "a value of 0 switches it off");
  assert.strictEqual(forcedOutcome([effect("Blank", always("success", "all", ""))], ["attack"]).outcome, "success", "a row saved before its value counts");
  assert.strictEqual(forcedOutcome([{ ...effect("Disabled", always("success", "all")), disabled: true }], ["attack"]).outcome, null);
  assert.strictEqual(forcedOutcome([effect("Bonus", { key: "system.rollMods.attack", value: 10 })], ["attack"]).outcome, null, "a roll modifier forces nothing");
  assert.strictEqual(forcedOutcome([effect("Odd", { key: `${ROLL_OUTCOME_KEY_PREFIX}maybe.all`, value: 1 })], ["attack"]).outcome, null, "an unknown outcome");
  const two = forcedOutcome([effect("Luck", always("success", "attack"), always("success", "all")), effect("Fate", always("success", "attack"))], ["attack"]);
  assert.deepStrictEqual(two, { outcome: "success", by: ["Luck", "Fate"] });
  assert.deepStrictEqual(forcedOutcome(undefined, ["attack"]), { outcome: null, by: [] });
  assert.deepStrictEqual(forcedOutcome([{ name: "Old", changes: [always("failure", "all")] }], ["mend"]).outcome, "failure", "changes outside system are read too");
});

test("forceLevel: a turned roll is an ordinary result, a critical of the forced side stays", () => {
  assert.deepStrictEqual(["cs", "ms", "mf", "cf"].map(level => forceLevel(level, "success")), ["cs", "ms", "ms", "ms"]);
  assert.deepStrictEqual(["cs", "ms", "mf", "cf"].map(level => forceLevel(level, "failure")), ["mf", "mf", "mf", "cf"]);
  assert.deepStrictEqual(["cs", "ms", "mf", "cf"].map(level => forceLevel(level, null)), ["cs", "ms", "mf", "cf"]);
});

test("buildRollMods: a forced outcome has a zeroed accumulator per outcome to add into", () => {
  const mods = buildRollMods();
  for (const outcome of ROLL_OUTCOMES) assert.deepStrictEqual([mods.always[outcome].all, mods.always[outcome].attribute, mods.always[outcome].skill], [0, {}, {}]);
});

const actorWith = (effects, esl = 40) => ({ id: "a", name: "Mara <b>", appliedEffects: effects, items: [{ type: "skill", name: "Stealth", system: { esl } }], system: { attributes: {}, rollMods: buildRollMods() } });

test("a skill test that an effect turns: the card shows the dice, the forced outcome and why", async () => {
  stubState.rolls.push(98);
  const result = await rollActionTest(actorWith([effect("Blessing", always("success", "allSkills"))]), "skill:Stealth");
  assert.strictEqual(result.level, "ms");
  const card = stubState.chat[0].content;
  assert.match(card, /outcome-ms/);
  assert.match(card, /forced-outcome/);
  assert.match(card, /SCARMARK\.ForcedOutcome\.success/);
  assert.match(card, /"roll":"98"/);
  assert.match(card, /Blessing/);
  assert.match(card, /Mara &lt;b&gt;/, "the name is escaped");
});

test("a forced failure, and a roll the effect did not turn has no line", async () => {
  stubState.rolls.push(10);
  assert.strictEqual((await rollActionTest(actorWith([effect("Curse", always("failure", "skill.stealth"))]), "skill:Stealth")).level, "mf");
  assert.match(stubState.chat[0].content, /SCARMARK\.ForcedOutcome\.failure/);
  stubState.rolls.push(12);
  assert.strictEqual((await rollActionTest(actorWith([effect("Blessing", always("success", "allSkills"))]), "skill:Stealth")).level, "ms");
  assert.doesNotMatch(stubState.chat[1].content, /forced-outcome/, "already a success");
  stubState.rolls.push(98);
  assert.strictEqual((await rollActionTest(actorWith([]), "skill:Stealth")).level, "mf");
  assert.doesNotMatch(stubState.chat[2].content, /forced-outcome/);
});

const picker = () => buildEffectTypes({ parent: null, transfer: false }, { skillNames: ["Stealth"], localize: key => key });

test("the effect picker offers a group per forced outcome: every roll scope, every attribute test, every skill test", () => {
  const groups = picker().types.find(entry => entry.type === "character").groups;
  for (const outcome of ROLL_OUTCOMES) {
    const group = groups.find(entry => entry.label === `SCARMARK.EffectPicker.groupAlways.${outcome}`);
    assert.ok(group, outcome);
    const keys = group.options.map(([key]) => key);
    for (const scope of ["all", "allSkills", "attack", "dodge", "spell", "attribute.dex", "skill.Stealth"]) assert.ok(keys.includes(`${ROLL_OUTCOME_KEY_PREFIX}${outcome}.${scope}`), `${outcome} ${scope}`);
    assert.match(group.options[0][1], new RegExp(`^SCARMARK\\.EffectShort\\.always\\.${outcome}: `), "the label says what it does");
  }
});

test("the Changes column names a forced outcome in words; the tooltip shows no number; a stored skill name finds its key", () => {
  const t = key => ({ "SCARMARK.EffectShort.always.success": "Always succeeds", "SCARMARK.EffectShort.always.failure": "Always fails", "SCARMARK.Attribute.dex": "Dexterity", "SCARMARK.Test": "Test", "SCARMARK.EffectPicker.roll.attack": "Attack rolls" })[key] ?? key;
  assert.strictEqual(effectKeyLabel(`${ROLL_OUTCOME_KEY_PREFIX}success.attribute.dex`, t), "Always succeeds: Dexterity Test");
  assert.strictEqual(effectKeyLabel(`${ROLL_OUTCOME_KEY_PREFIX}failure.skill.Stealth`, t), "Always fails: Stealth Test");
  assert.strictEqual(effectKeyLabel(`${ROLL_OUTCOME_KEY_PREFIX}success.attack`, t), "Always succeeds: Attack rolls");
  assert.strictEqual(effectKeyLabel(`${ROLL_OUTCOME_KEY_PREFIX}success.mystery`, t), `${ROLL_OUTCOME_KEY_PREFIX}success.mystery`, "an unknown scope stays the key");
  assert.strictEqual(changeValueText(always("success", "attack"), key => key), "");
  assert.strictEqual(changeValueText({ key: "system.rollMods.attack", type: "add", value: 5 }, key => key), "+5");
  assert.strictEqual(offeredRef(`${ROLL_OUTCOME_KEY_PREFIX}success.skill.STEALTH`, [`${ROLL_OUTCOME_KEY_PREFIX}success.skill.stealth`]), `${ROLL_OUTCOME_KEY_PREFIX}success.skill.stealth`);
});

test("the effect sheet row of a forced outcome: only add, and no value to type", () => {
  const rows = buildEffectSheet({ system: { changes: [always("success", "attack"), { key: "system.rollMods.attack", value: 5 }] } }, { picker: picker(), localize: key => key, onItem: false }).rows;
  assert.deepStrictEqual(rows[0].typeOptions.map(option => option.value), ["add"]);
  assert.deepStrictEqual(rows.map(row => row.fixedValue), [true, false]);
});

test("the texts of forced outcomes are in both lang files, with the same placeholders", () => {
  for (const file of ["en.json", "cs.json"]) {
    const text = lang(file);
    for (const outcome of ROLL_OUTCOMES) {
      assert.ok(text.EffectPicker.groupAlways[outcome] && text.EffectShort.always[outcome], `${file} ${outcome}`);
      for (const placeholder of ["{roll}", "{actor}", "{reasons}"]) assert.ok(text.ForcedOutcome[outcome].includes(placeholder), `${file} ${outcome} ${placeholder}`);
    }
  }
});

test("the Fumble and Stumble buttons of the sheet roll the real tests: DEX or AGL x 5, with the forced outcome of their own scope", async () => {
  const { COMBAT_ACTIONS } = await import("../module/sheets/actions/combat.mjs");
  const make = (...effects) => ({ id: "a", name: "Mara", appliedEffects: effects, items: [], toggleStatusEffect: async () => {}, system: { attributes: { dex: { effective: 12 }, agl: { effective: 10 } }, rollMods: buildRollMods() } });
  const press = async (name, actor) => { await COMBAT_ACTIONS[name].call({ document: actor }); await new Promise(resolve => setTimeout(resolve, 0)); };
  stubState.rolls.push(98);
  await press("rollFumble", make(effect("Firm grip", always("success", "fumble"))));
  assert.match(stubState.chat[0].content, /forced-outcome/, "the fumble effect turns the fumble test");
  assert.match(stubState.chat[0].content, /\b60\b/, "DEX 12 x 5");
  stubState.rolls.push(98);
  await press("rollStumble", make(effect("Firm grip", always("success", "fumble"))));
  assert.doesNotMatch(stubState.chat[1].content, /forced-outcome/, "a fumble effect is not a stumble effect");
  assert.match(stubState.chat[1].content, /\b50\b/, "AGL 10 x 5");
});
