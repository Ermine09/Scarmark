// The status effects write -20 / -30 style penalties into system.mods.*; the numbers live in module/config/statuses.mjs.
import { test } from "node:test";
import assert from "node:assert";
import { SCARMARK_STATUSES } from "../module/helpers/statuses.mjs";

const SKILL_KEYS = ["combat", "esoterics", "psionic"].map(c => `system.mods.skills.${c}`);
const summarize = (id) => Object.fromEntries(SCARMARK_STATUSES.find(s => s.id === id).changes.map(c => [c.key, Number(c.value)]));
const skills = (n) => Object.fromEntries(SKILL_KEYS.map(k => [k, n]));

test("statuses: Pinned Down and Stunned write their penalties; Prone, Grappled and Entangled are body states with no changes", () => {
  assert.deepStrictEqual(SCARMARK_STATUSES.map(s => s.id), ["prone", "grappled", "pinnedDown", "entangled", "stun", "sleeping"]);
  for (const id of ["prone", "grappled", "entangled"]) assert.deepStrictEqual(summarize(id), {}, id);
  assert.deepStrictEqual(summarize("pinnedDown"), { ...skills(-30), "system.mods.incomingMelee": 30, "system.mods.incomingMissile": -30, "system.mods.move": 0 });
  assert.deepStrictEqual(summarize("stun"), { "system.mods.defense": -30 });
});

test("statuses: Asleep writes Move 0 and +30 to melee attacks against it, and nothing to the skills", () => {
  assert.deepStrictEqual(summarize("sleeping"), { "system.mods.incomingMelee": 30, "system.mods.move": 0 });
});
