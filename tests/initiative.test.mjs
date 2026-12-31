// The turn order and the per-combatant fatigue count of rules/initiative.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withUser } from "./support/combat-card-fakes.mjs";
import { isOut, skipOutTurn, placeNewcomer, rollRoundInitiative } from "../module/helpers/combat/initiative.mjs";
import { compareInitiative, isFatigueRound } from "../module/rules/initiative.mjs";

const c = (id, initiative, tie = 0) => ({ id, initiative, tie });

test("higher initiative first, then agility; unrolled last", () => {
  const order = [c("a", null, 9), c("b", 50, 1), c("c", 91, 0), c("d", 50, 3)].sort(compareInitiative);
  assert.deepEqual(order.map(x => x.id), ["c", "d", "b", "a"]);
});

test("fatigue comes in every 5th round fought", () => {
  const rounds = (joined) => Array.from({ length: 15 }, (_, i) => i + 1).filter(r => isFatigueRound(r, joined, 5));
  assert.deepEqual(rounds(1), [5, 10, 15]);
  assert.deepEqual(rounds(4), [8, 13]);
});

test("the dead and the unconscious are out of the order", () => {
  const withStatus = (...ids) => ({ actor: { statuses: new Set(ids) } });
  assert.equal(isOut({ isDefeated: true }), true);
  assert.equal(isOut(withStatus("unconscious")), true);
  assert.equal(isOut(withStatus("prone")), false);
});

test("the turn of someone out is passed over, either way, unless everyone is out", async () => {
  const calls = [];
  const out = { isDefeated: true };
  const combat = (combatants) => ({ combatant: out, combatants, nextTurn: () => calls.push("next"), previousTurn: () => calls.push("previous") });
  await withUser({ isGM: true, activeGM: true }, async () => {
    await skipOutTurn(combat([out, { isDefeated: false }]), { turn: 1 }, { direction: 1 });
    await skipOutTurn(combat([out, { isDefeated: false }]), { turn: 0 }, { direction: -1 });
    await skipOutTurn(combat([out]), { turn: 0 }, {});
  });
  assert.deepEqual(calls, ["next", "previous"]);
});

test("someone joining a running fight gets initiative 0, without a roll", async () => {
  const updates = [];
  const flags = [];
  const combat = { started: true, round: 3, updateEmbeddedDocuments: (type, data) => updates.push(...data), setFlag: (scope, key, value) => flags.push(value) };
  await withUser({ isGM: true, activeGM: true }, () => placeNewcomer({ id: "n", initiative: null, parent: combat }));
  assert.deepEqual(updates, [{ _id: "n", initiative: 0 }]);
  assert.deepEqual(flags, [{ 3: { n: 0 } }]);
});

test("stepping back into a rolled round keeps its last turn", async () => {
  const turns = [];
  const combat = { round: 1, turn: 2, combatants: [], getFlag: () => ({ 1: {} }), update: (data) => turns.push(data.turn) };
  await withUser({ isGM: true, activeGM: true }, () => rollRoundInitiative(combat, { round: 1, turn: 2 }));
  assert.deepEqual(turns, []);
});
