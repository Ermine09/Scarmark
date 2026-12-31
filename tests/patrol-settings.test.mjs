import { test } from "node:test";
import assert from "node:assert/strict";
import { patrolSettingsOf, withReactionParam, clampSpeed } from "../module/rules/index.mjs";
import { PATROL_MOVEMENT_DEFAULTS, PATROL_PROFILES } from "../module/config/index.mjs";

test("patrolSettingsOf: no data at all gives every default", () => {
  const settings = patrolSettingsOf(undefined, undefined);
  assert.equal(settings.movement.speedBasis, "foundry");
  assert.deepEqual(settings.movement, PATROL_MOVEMENT_DEFAULTS);
  assert.deepEqual(settings.profiles, PATROL_PROFILES);
  assert.equal(settings.awareness, "diligent");
});

test("patrolSettingsOf: the actor's style over the defaults, the token's own over the actor's, key by key", () => {
  const actor = { awareness: "zealous", movement: { speed: 2, leash: { enabled: true, radius: 5 } } };
  const own = { movement: { speed: 0.5, leash: { radius: 9 } }, gaze: { mode: "turns" } };
  const settings = patrolSettingsOf(actor, own);
  assert.equal(settings.awareness, "zealous");
  assert.equal(settings.movement.speed, 0.5);
  assert.deepEqual(settings.movement.leash, { enabled: true, radius: 9 });
  assert.equal(settings.movement.opensDoors, true, "a default nobody changed");
  assert.equal(settings.gaze.mode, "turns");
  assert.equal(settings.gaze.turnSpeed, 30);
});

test("patrolSettingsOf: lists are replaced, not mixed, and nothing it was given is changed", () => {
  const own = { profiles: { diligent: { reactions: { active: [{ id: "pauseGame", params: { x: 1 } }] } } } };
  const frozen = structuredClone(own);
  const settings = patrolSettingsOf({ awareness: "lazy" }, own);
  assert.deepEqual(settings.profiles.diligent.reactions.active, [{ id: "pauseGame", params: { x: 1 } }]);
  assert.deepEqual(own, frozen);
  settings.profiles.lazy.active.range = 99;
  assert.notEqual(PATROL_PROFILES.lazy.active.range, 99, "the defaults are copies");
});

test("withReactionParam: changes one parameter in a new list; unknown index null; negative or junk is 0", () => {
  const list = [{ id: "a", params: { delaySec: 3, other: 1 } }, { id: "b", params: {} }];
  const next = withReactionParam(list, 0, "delaySec", "5");
  assert.deepEqual(next[0].params, { delaySec: 5, other: 1 });
  assert.equal(next[1], list[1]);
  assert.equal(list[0].params.delaySec, 3);
  assert.equal(withReactionParam(list, 7, "delaySec", 1), null);
  assert.equal(withReactionParam(list, 0, "delaySec", -4)[0].params.delaySec, 0);
  assert.equal(withReactionParam(list, 0, "delaySec", "abc")[0].params.delaySec, 0);
});

test("clampSpeed: between 0.01 and 0.4, anything that is not a number is the default", () => {
  assert.deepEqual([0.3, 0.01, 0.4, 2, 0, -1, "0.25"].map(clampSpeed), [0.3, 0.01, 0.4, 0.4, 0.01, 0.01, 0.25]);
  assert.deepEqual(["x", undefined, NaN, Infinity].map(clampSpeed), [0.2, 0.2, 0.2, 0.2]);
});
