// What the injury sheet shows for each kind of injury, and how the time a wound was made is written.
import { test } from "node:test";
import assert from "node:assert";
import { woundFields, clockDateText } from "../module/rules/index.mjs";
import { INJURY_CAUSES } from "../module/config/index.mjs";

test("woundFields: a blow, a cut, a stab and fire have the place, fatal wound and treatment; poison, disease and no kind have none", () => {
  for (const aspect of ["blunt", "edged", "piercing", "fire"]) assert.strictEqual(woundFields(aspect).physical, true, aspect);
  for (const aspect of ["poison", "disease", ""]) assert.deepStrictEqual({ ...woundFields(aspect), contagion: undefined, symptoms: undefined }, { physical: false, bleeding: false, arrowhead: false, contagion: undefined, symptoms: undefined }, aspect || "none");
});

test("woundFields: bleeding for a cut and a stab, the arrowhead for a stab only", () => {
  assert.deepStrictEqual(woundFields("blunt"), { physical: true, bleeding: false, arrowhead: false, contagion: false, symptoms: false });
  assert.deepStrictEqual(woundFields("fire"), { physical: true, bleeding: false, arrowhead: false, contagion: false, symptoms: false });
  assert.deepStrictEqual(woundFields("edged"), { physical: true, bleeding: true, arrowhead: false, contagion: false, symptoms: false });
  assert.deepStrictEqual(woundFields("piercing"), { physical: true, bleeding: true, arrowhead: true, contagion: false, symptoms: false });
});

test("woundFields: a tick that is set stays visible whatever the kind, so nothing is left active and hidden", () => {
  assert.deepStrictEqual(woundFields("blunt", { heavyBleeding: true, arrowhead: true }), { physical: true, bleeding: true, arrowhead: true, contagion: false, symptoms: false });
  assert.deepStrictEqual(woundFields("", { heavyBleeding: true }), { physical: false, bleeding: true, arrowhead: false, contagion: false, symptoms: false });
  for (const aspect of Object.keys(INJURY_CAUSES)) assert.deepStrictEqual(Object.keys(woundFields(aspect)), ["physical", "bleeding", "arrowhead", "contagion", "symptoms"], aspect);
});

test("clockDateText: hh:mm dd.mm.yyyy, every part padded, a year before the era with a minus sign", () => {
  assert.strictEqual(clockDateText({ year: 1423, month: 3, day: 5, hour: 9, minute: 7 }), "09:07 05.03.1423");
  assert.strictEqual(clockDateText({ year: 12, month: 12, day: 31, hour: 23, minute: 59 }), "23:59 31.12.0012");
  assert.strictEqual(clockDateText({ year: -5, month: 1, day: 1, hour: 0, minute: 0 }), "00:00 01.01.-0005");
});

test("woundFields: the Contagion text (Nákaza) is for a disease, and stays visible when it is filled in on another kind", () => {
  assert.strictEqual(woundFields("disease").contagion, true);
  for (const aspect of ["poison", "blunt", "edged", ""]) assert.strictEqual(woundFields(aspect).contagion, false, aspect || "none");
  assert.strictEqual(woundFields("poison", { contagion: "Spread by cough" }).contagion, true);
  assert.strictEqual(woundFields("poison", { contagion: "   " }).contagion, false, "only spaces is empty");
});

test("woundFields: the Symptoms text (Příznaky) is for a disease, and stays visible when it is filled in on another kind", () => {
  assert.strictEqual(woundFields("disease").symptoms, true);
  for (const aspect of ["poison", "blunt", "piercing", ""]) assert.strictEqual(woundFields(aspect).symptoms, false, aspect || "none");
  assert.strictEqual(woundFields("poison", { symptoms: "Fever" }).symptoms, true);
  assert.strictEqual(woundFields("blunt", { symptoms: "  " }).symptoms, false, "only spaces is empty");
});
