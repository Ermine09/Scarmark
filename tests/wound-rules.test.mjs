// Wound rules of a character's effects (system.mods.wound.<cause>.<stat>) and the heal mode of an injury.
import { test } from "node:test";
import assert from "node:assert";
import { woundRuleMods, mergeMods, injuryEffective, itemModsOf, healingRuns, healingStep } from "../module/rules/index.mjs";

const effect = (...changes) => ({ system: { changes } });
const bleed = (cause) => ({ key: `system.mods.wound.${cause}.heavyBleeding`, type: "add", value: 1 });

test("woundRuleMods: the rules of the wound's cause and of any wound count, the others do not", () => {
  const effects = [effect(bleed("edged"), bleed("piercing"), { key: "system.mods.wound.any.woundLevel", type: "add", value: 1 })];
  assert.deepStrictEqual(Object.keys(woundRuleMods(effects, "edged")).sort(), ["heavyBleeding", "woundLevel"]);
  assert.deepStrictEqual(Object.keys(woundRuleMods(effects, "blunt")), ["woundLevel"]);
  assert.deepStrictEqual(Object.keys(woundRuleMods(effects, "")), ["woundLevel"]);
});

test("woundRuleMods: a disabled effect, an unknown stat and a change without a number count for nothing", () => {
  assert.deepStrictEqual(woundRuleMods([{ disabled: true, system: { changes: [bleed("edged")] } }], "edged"), {});
  assert.deepStrictEqual(woundRuleMods([effect({ key: "system.mods.wound.edged.colour", type: "add", value: 1 }, { key: "system.mods.wound.edged.woundLevel", value: "" })], "edged"), {});
});

test("a wound rule starts heavy bleeding and raises the Wound Level on top of the effects on the wound itself", () => {
  const wound = { woundLevel: 2, heavyBleeding: false };
  const mods = mergeMods(itemModsOf([]), woundRuleMods([effect(bleed("edged"), { key: "system.mods.wound.edged.woundLevel", type: "add", value: 1 })], "edged"));
  assert.deepStrictEqual(injuryEffective(wound, mods), { woundLevel: 3, heavyBleeding: true });
  assert.deepStrictEqual(injuryEffective(wound, mergeMods({}, woundRuleMods([effect(bleed("edged"))], "blunt"))), { woundLevel: 2, heavyBleeding: false });
});

test("healing: only the days mode counts days; an effect or a condition leaves the wound as it is", () => {
  assert.strictEqual(healingRuns({ heavyBleeding: false, vital: "" }), true);
  assert.strictEqual(healingRuns({ heavyBleeding: false, vital: "", healMode: "effect" }), false);
  assert.strictEqual(healingRuns({ heavyBleeding: false, vital: "", healMode: "special" }), false);
  const wound = { woundLevel: 3, healDays: 10, healStamp: 0, healMode: "special" };
  assert.deepStrictEqual(healingStep(wound, 86400 * 5, healingRuns(wound)), { healStamp: 86400 * 5 });
});
