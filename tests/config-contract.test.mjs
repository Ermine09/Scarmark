// Config values kept for macros or old data stay consistent with the tables they are derived from (config/vocab.mjs, attributes.mjs, locations.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { WEAPON_SKILLS, COMBAT_SKILLS, CHARACTER_ONLY_ATTRIBUTES, ATTRIBUTES, LEGACY_SIDED_KEYS, SIDED_TYPES, LOCATION_SIDES } from "../module/config/index.mjs";

test("WEAPON_SKILLS is a subset of COMBAT_SKILLS, with the same labels", () => {
  for (const [key, label] of Object.entries(WEAPON_SKILLS)) assert.strictEqual(COMBAT_SKILLS[key], label, key);
});

test("CHARACTER_ONLY_ATTRIBUTES is a subset of ATTRIBUTES", () => {
  for (const key of CHARACTER_ONLY_ATTRIBUTES) assert.ok(key in ATTRIBUTES, key);
});

test("LEGACY_SIDED_KEYS equals the table derived from SIDED_TYPES x LOCATION_SIDES", () => {
  const cap = (text) => text[0].toUpperCase() + text.slice(1);
  const derived = {};
  for (const type of SIDED_TYPES) {
    for (const side of LOCATION_SIDES) {
      const key = type.startsWith("creature") ? `creature${cap(side)}${type.slice("creature".length)}` : `${side}${cap(type)}`;
      derived[key] = { type, side };
    }
  }
  assert.deepStrictEqual(LEGACY_SIDED_KEYS, derived);
});
