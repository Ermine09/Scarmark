// The pieces applyDerivedCombat's skill step is made of (data/base-actor-schema.mjs skillModOf, eslOf); the whole chain stays pinned by the golden actor-derived fixture and tests/effect-targets.test.mjs.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { skillModOf, eslOf } from "../module/data/base-actor-schema.mjs";

const skill = (name, level = 5) => ({ name, system: { level, key: "" }, type: "skill" });

test("skill mod: the accumulator of a plain add is the mods.skill sum for the skill that is named", () => {
  const { skillMod, scaling } = skillModOf(skill("Sword"), { skill: { Sword: 3, Axe: 9, Bad: NaN } }, []);
  assert.strictEqual(skillMod, 3);
  assert.deepStrictEqual(scaling, []);
});

test("skill mod: a multiply on the key makes the adds come from the changes and the multiply scale the ESL", () => {
  const changes = [["Sword", [{ type: "add", value: 2 }, { type: "multiply", value: 2 }]], ["Axe", [{ type: "add", value: 50 }]]];
  const { skillMod, scaling } = skillModOf(skill("Sword"), { skill: { Sword: 99 } }, changes);
  assert.strictEqual(skillMod, 2);
  assert.deepStrictEqual(scaling, [{ type: "multiply", value: 2 }]);
});

test("ESL: an override replaces the result and scaling changes apply on top of the plain value, never below 0", () => {
  const base = { sunsignBonus: 0, skillMod: 0, scaling: [], penalty: 0, categoryMod: 0 };
  const plain = eslOf(skill("Sword", 10), { ...base });
  assert.strictEqual(plain, 10);
  assert.strictEqual(eslOf(skill("Sword", 10), { ...base, override: 40 }), 40);
  assert.strictEqual(eslOf(skill("Sword", 10), { ...base, scaling: [{ type: "multiply", value: 2 }] }), 20);
  assert.ok(eslOf(skill("Sword", 10), { ...base, scaling: [{ type: "multiply", value: -1 }] }) >= 0);
});
