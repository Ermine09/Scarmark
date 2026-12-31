// The pure pieces of the derived actor stats (rules/derived.mjs) that applyDerivedCombat calls; the whole chain stays pinned by the golden actor-derived fixture.
import { test } from "node:test";
import assert from "node:assert";
import { fatiguePenaltyOf, loadKgOf, loadToShed, loadState, woundLevelOf, worstVital, conditionOf, effectiveAttribute, skillEslOf, skillPenaltyOf, skillCapOf, attributeSkillShift, nerveOf } from "../module/rules/index.mjs";

test("fatigue penalty: 1 per FATIGUE_STEP (2), a negative or missing fatigue is 0", () => {
  assert.deepStrictEqual([undefined, -3, 0, 1, 2, 3, 4, 9].map(fatiguePenaltyOf), [0, 0, 0, 0, 1, 1, 2, 4]);
});

test("load kg: stored units to kg, rounded to a gram", () => {
  assert.strictEqual(loadKgOf(10, 2), 5);
  assert.strictEqual(loadKgOf(1, 3), 0.333);
});

test("wound level: sum of the injuries plus the Injury mod, never below 0", () => {
  assert.strictEqual(woundLevelOf([1, 2, undefined], 0), 3);
  assert.strictEqual(woundLevelOf([1], 2), 3);
  assert.strictEqual(woundLevelOf([1], -5), 0);
  assert.strictEqual(woundLevelOf([]), 0);
});

test("worst vital: dying beats out beats none; unknown values count as none", () => {
  assert.strictEqual(worstVital([]), "");
  assert.strictEqual(worstVital(["", "out"]), "out");
  assert.strictEqual(worstVital(["out", "dying", "out"]), "dying");
  assert.strictEqual(worstVital([undefined, "bogus"]), "");
});

test("condition: 0 with a vital wound, else endurance minus WL, never below 0", () => {
  assert.deepStrictEqual([conditionOf(10, 3, ""), conditionOf(10, 30, ""), conditionOf(10, 0, "out")], [7, 0, 0]);
});

test("effective attribute: fatigue hits all, load steps AGL, the wound penalty DEX and AGL", () => {
  const p = { fatiguePenalty: 1, loadSteps: 2, woundPenalty: 3 };
  assert.deepStrictEqual(["str", "dex", "agl"].map(k => effectiveAttribute(k, 10, p)), [9, 6, 4]);
  assert.strictEqual(effectiveAttribute("agl", 2, p), 0, "never below 0");
});

test("skill ESL: the sum, never below 0, and an Override replaces it", () => {
  const base = { level: 10, sunsignBonus: 5, categoryMod: -2, skillMod: 1, penalty: 3 };
  assert.strictEqual(skillEslOf(base), 11, "the fixed skill penalty is subtracted");
  assert.strictEqual(skillEslOf({ ...base, level: -50 }), 0);
  assert.strictEqual(skillEslOf({ ...base, override: 40 }), 40);
  assert.strictEqual(skillEslOf({ ...base, override: 0 }), 0, "an Override of 0 still replaces the sum");
});

test("skill penalty: 5 ESL per point of fatigue steps + wound band points, the same for every skill; load never counts", () => {
  assert.strictEqual(skillPenaltyOf({ fatiguePenalty: 0, woundPenalty: 0 }), 0);
  assert.strictEqual(skillPenaltyOf({ fatiguePenalty: 2, woundPenalty: 1 }), 15, "Fatigue 4 and Condition at 46 % = -10 -5");
  assert.strictEqual(skillPenaltyOf({ fatiguePenalty: 1, loadSteps: 5, woundPenalty: 2 }), 15, "the load steps do not lower skills");
});

test("loadToShed: the kg to put down for the burden to drop one level, rounded up to 0.1 kg", () => {
  assert.strictEqual(loadToShed(20, 30), 0, "under the capacity: no burden");
  assert.strictEqual(loadToShed(30, 30), 0, "at the capacity: no burden");
  assert.strictEqual(loadToShed(31, 30), 1, "the first level ends at the capacity");
  assert.strictEqual(loadToShed(40, 30), 4, "36 kg is where level 2 begins");
  assert.strictEqual(loadToShed(36.05, 30), 0.1, "rounded up, so that putting down what is shown is enough");
  assert.strictEqual(loadToShed(70, 30), 4, "level 7 drops to level 6 at 66 kg");
  assert.strictEqual(loadToShed(2, 0), 2, "no capacity: everything");
  for (const kg of [31, 36.05, 40, 47.3, 70]) assert.strictEqual(loadState(kg - loadToShed(kg, 30), 30).steps, loadState(kg, 30).steps - 1, `${kg} kg`);
});

test("skill cap: the stored Skill Base x 5", () => {
  assert.strictEqual(skillCapOf(12), 60);
  assert.strictEqual(skillCapOf(20), 100);
});

test("attribute skill shift: effective minus stored x 5, averaged and rounded; a stored change moves nothing", () => {
  const attributes = { dex: { base: 12, stored: 12, effective: 13 }, agl: { base: 10, stored: 10, effective: 8 }, int: { base: 15, stored: 15, effective: 15 } };
  assert.strictEqual(attributeSkillShift(attributes, ["dex"]), 5);
  assert.strictEqual(attributeSkillShift(attributes, ["agl"]), -10);
  assert.strictEqual(attributeSkillShift(attributes, ["int"]), 0);
  assert.strictEqual(attributeSkillShift(attributes, ["dex", "agl"]), 0);
  assert.strictEqual(attributeSkillShift(attributes, ["xyz"]), 0);
  assert.strictEqual(attributeSkillShift({ str: { base: 14 } }, ["str"]), 0);
});

test("nerve: stored WIL minus stress, never below 0", () => {
  assert.deepStrictEqual(nerveOf(12, 3), { value: 9, max: 12, stress: 3, pct: 75 });
  assert.deepStrictEqual(nerveOf(10, 15), { value: 0, max: 10, stress: 15, pct: 0 });
  assert.deepStrictEqual(nerveOf(undefined, undefined), { value: 0, max: 0, stress: 0, pct: 0 });
});
