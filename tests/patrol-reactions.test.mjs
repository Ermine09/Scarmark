import { test } from "node:test";
import assert from "node:assert/strict";
import { pauseGame, investigate, reactionById } from "../module/rules/patrol-reactions.mjs";

test("pauseGame: halts guard and pauses game", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  const result = pauseGame(state, { x: 10, y: 10 }, {}, 1000);
  assert.equal(result.state.state, "halted");
  assert.equal(result.state.stoppedUntil, null);
  assert.equal(result.state.lastSeen, null);
  assert.ok(result.effects.pause);
  assert.ok(result.effects.halt);
});

test("investigate: goes suspicious with delay", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  const result = investigate(state, { x: 10, y: 10 }, { delaySec: 3 }, 1000);
  assert.equal(result.state.state, "suspicious");
  assert.equal(result.state.stoppedUntil, 1000 + 3000);
  assert.deepEqual(result.state.lastSeen, { x: 10, y: 10 });
  assert.deepEqual(result.effects, {});
});

test("investigate: uses default delay when not specified", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  const result = investigate(state, { x: 10, y: 10 }, {}, 1000);
  assert.equal(result.state.stoppedUntil, 1000 + 3000);
});

test("investigate: custom delay", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  const result = investigate(state, { x: 10, y: 10 }, { delaySec: 5 }, 1000);
  assert.equal(result.state.stoppedUntil, 1000 + 5000);
});

test("reaction by id: returns function or null", () => {
  assert.equal(typeof reactionById("pauseGame"), "function");
  assert.equal(typeof reactionById("investigate"), "function");
  assert.equal(reactionById("unknown"), null);
});

test("reactions: preserve intruder position", () => {
  const intruderPos = { x: 123.45, y: 678.90 };
  const result = investigate({ state: "walking", stoppedUntil: null, lastSeen: null }, intruderPos, {}, 0);
  assert.deepEqual(result.state.lastSeen, intruderPos);
  assert.ok(result.state.lastSeen !== intruderPos);
});

test("pauseGame: works from any state", () => {
  const states = ["walking", "stopped", "suspicious", "looking", "investigating"];
  for (const stateName of states) {
    const state = { state: stateName, stoppedUntil: null, lastSeen: null };
    const result = pauseGame(state, { x: 0, y: 0 }, {}, 0);
    assert.equal(result.state.state, "halted");
  }
});
