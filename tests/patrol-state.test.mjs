import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, isSpotting, latchStep, afterStop, afterArrival, afterSuspiciousDelay, afterLooking, patrolHold } from "../module/rules/patrol-state.mjs";

test("initial state: walking", () => {
  const state = initialState();
  assert.equal(state.state, "walking");
  assert.equal(state.stoppedUntil, null);
  assert.equal(state.lastSeen, null);
});

test("is spotting: walking and stopped", () => {
  assert.ok(isSpotting("walking"));
  assert.ok(isSpotting("stopped"));
  assert.ok(!isSpotting("suspicious"));
  assert.ok(!isSpotting("looking"));
  assert.ok(!isSpotting("investigating"));
  assert.ok(!isSpotting("arrived"));
});

test("latch: fires once per entry into the cone, again only after leaving it", () => {
  let fired = false;
  const seen = [true, true, false, true, false, false, true].map(inCone => {
    const step = latchStep(fired, inCone);
    fired = step.fired;
    return step.fire;
  });
  assert.deepEqual(seen, [true, false, false, true, false, false, true]);
});

test("after stop: returns to walking when time reached", () => {
  const state = { state: "stopped", stoppedUntil: 1000, lastSeen: null };
  assert.equal(afterStop(state, 500), null);
  const next = afterStop(state, 1000);
  assert.ok(next !== null);
  assert.equal(next.state, "walking");
  assert.equal(next.stoppedUntil, null);
});

test("after stop: does nothing in other states", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  assert.equal(afterStop(state, 1000), null);
});

test("after arrival: transitions when close enough", () => {
  const state = { state: "investigating", stoppedUntil: null, lastSeen: { x: 10, y: 10 } };
  const guardPos = { x: 10.5, y: 10.5 };
  const next = afterArrival(state, guardPos, 1);
  assert.ok(next !== null);
  assert.equal(next.state, "arrived");
  assert.equal(next.lastSeen, null);
});

test("after arrival: waits until close enough", () => {
  const state = { state: "investigating", stoppedUntil: null, lastSeen: { x: 10, y: 10 } };
  const guardPos = { x: 15, y: 15 };
  assert.equal(afterArrival(state, guardPos, 1), null);
});

test("after arrival: does nothing in other states", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  assert.equal(afterArrival(state, { x: 0, y: 0 }, 1), null);
});

test("after suspicious delay: transitions to looking", () => {
  const state = { state: "suspicious", stoppedUntil: 1000, lastSeen: { x: 10, y: 10 } };
  assert.equal(afterSuspiciousDelay(state, 500), null);
  const next = afterSuspiciousDelay(state, 1000);
  assert.ok(next !== null);
  assert.equal(next.state, "looking");
  assert.deepEqual(next.lastSeen, { x: 10, y: 10 });
});

test("after looking: transitions to investigating", () => {
  const state = { state: "looking", stoppedUntil: null, lastSeen: { x: 10, y: 10 } };
  const next = afterLooking(state);
  assert.equal(next.state, "investigating");
  assert.deepEqual(next.lastSeen, { x: 10, y: 10 });
});

test("after looking: does nothing in other states", () => {
  const state = { state: "walking", stoppedUntil: null, lastSeen: null };
  const next = afterLooking(state);
  assert.deepEqual(next, state);
});

test("state transitions: empty data", () => {
  const emptyState = { state: "walking", stoppedUntil: null, lastSeen: null };
  assert.equal(afterStop(emptyState, 1000), null);
  assert.equal(afterArrival(emptyState, { x: 0, y: 0 }, 1), null);
  assert.equal(afterSuspiciousDelay(emptyState, 1000), null);
  const oldState = { state: "investigating", stoppedUntil: null, lastSeen: null };
  assert.equal(afterArrival(oldState, { x: 0, y: 0 }, 1), null);
});

test("patrolHold: asleep, unconscious or dead ends the patrol, prone waits until it stands up, anything else patrols; the worse state wins", () => {
  for (const status of ["sleeping", "unconscious", "dead"]) assert.equal(patrolHold(new Set([status])), "end", status);
  assert.equal(patrolHold(new Set(["prone"])), "wait");
  assert.equal(patrolHold(["prone", "unconscious"]), "end", "lying and out: out wins");
  assert.equal(patrolHold(new Set(["stun", "grappled"])), "");
  assert.equal(patrolHold(new Set()), "");
  assert.equal(patrolHold(undefined), "", "an actor with no statuses patrols");
});
