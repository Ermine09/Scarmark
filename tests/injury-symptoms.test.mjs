// A disease keeps its symptoms in their own field (Příznaky) since 2026-12-12; an old disease had them in the notes, and data/item-injury.mjs migrateData moves them.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import ScarmarkInjuryData from "../module/data/item-injury.mjs";

test("migrateData: the notes of an old disease become its symptoms and the notes are left empty", () => {
  const source = ScarmarkInjuryData.migrateData({ aspect: "disease", notes: "Fever and a rash", contagion: "touch" });
  assert.strictEqual(source.symptoms, "Fever and a rash");
  assert.strictEqual(source.notes, "");
  assert.strictEqual(source.contagion, "touch");
});

test("migrateData: a disease that has the field, any other kind and an empty note are left as they are", () => {
  assert.deepStrictEqual(ScarmarkInjuryData.migrateData({ aspect: "disease", notes: "own note", symptoms: "" }), { aspect: "disease", notes: "own note", symptoms: "" });
  assert.deepStrictEqual(ScarmarkInjuryData.migrateData({ aspect: "disease", notes: "own note", symptoms: "Fever" }), { aspect: "disease", notes: "own note", symptoms: "Fever" });
  assert.deepStrictEqual(ScarmarkInjuryData.migrateData({ aspect: "poison", notes: "Bitter" }), { aspect: "poison", notes: "Bitter" });
  assert.deepStrictEqual(ScarmarkInjuryData.migrateData({ aspect: "disease", notes: "" }), { aspect: "disease", notes: "" });
});

test("migrateData: an old disease note with markup loses the tags first, then moves", () => {
  const source = ScarmarkInjuryData.migrateData({ aspect: "disease", notes: "<p>Cough</p>" });
  assert.strictEqual(source.symptoms, "Cough");
  assert.strictEqual(source.notes, "");
});

test("schema: an injury has a symptoms text field", () => {
  assert.ok(ScarmarkInjuryData.defineSchema().symptoms);
});
