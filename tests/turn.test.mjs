// Surprise round, the attack mark and the held move after an attack (helpers/combat/turn.mjs, rules/turn-movement.mjs).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { actingCombatant, surpriseOf, hasAttacked } from "../module/helpers/combat/turn.mjs";
import { mayMoveNow } from "../module/rules/turn-movement.mjs";

const x = { id: "x" };
const combat = (started) => ({ id: "c", round: started ? 1 : 0, started, combatant: null, combatants: new Map([["x", x]]), getFlag: () => "x" });

test("the surprise attacker acts only before the start", () => {
  assert.equal(actingCombatant(combat(false)), x);
  assert.equal(surpriseOf(combat(true)), null);
});

test("an attack counts for its own turn only", () => {
  const token = { getFlag: () => "c:0:x" };
  assert.equal(hasAttacked(token, combat(false)), true);
  assert.equal(hasAttacked(token, combat(true)), false);
});

test("after attacking, the current token is held too", () => {
  const move = { enabled: true, isGM: false, started: true, inCombat: true, isCurrent: true };
  assert.equal(mayMoveNow(move), true);
  assert.equal(mayMoveNow({ ...move, attacked: true }), false);
});
