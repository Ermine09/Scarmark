// scarmarkEffectExpired decides which timed effects the sweep deletes: a Consume stamp, or the raw start plus duration.
import { test } from "node:test";
import assert from "node:assert";
import { scarmarkEffectExpired, alreadyCounting, startsOnArrival } from "../module/foundry/effect-expiry.mjs";

const effect = (source, stamp) => ({ flags: stamp === undefined ? {} : { "scarmark": { expireWorldTime: stamp } }, _source: source });

test("effect expiry: a Consume stamp expires at or after that world time", () => {
  assert.deepStrictEqual([99, 100, 101].map(t => scarmarkEffectExpired(effect({}, 100), t)), [false, true, true]);
});

test("effect expiry: without a stamp it is start + duration", () => {
  const e = effect({ start: { time: 1000 }, duration: { value: 2, units: "hours" } });
  assert.deepStrictEqual([1000 + 7199, 1000 + 7200].map(t => scarmarkEffectExpired(e, t)), [false, true]);
});

test("effect expiry: permanent effects and combat (rounds) durations are left to Foundry", () => {
  assert.strictEqual(scarmarkEffectExpired(effect({ start: { time: 0 }, duration: {} }), 1e9), false);
  assert.strictEqual(scarmarkEffectExpired(effect({ start: { time: 0 }, duration: { value: 3, units: "rounds" } }), 1e9), false);
  assert.strictEqual(scarmarkEffectExpired(effect({ duration: { value: 1, units: "hours" } }), 1e9), false, "no start, no expiry");
});

const onCarriedItem = (flags) => ({ flags: { scarmark: flags }, parent: { documentName: "Item", parent: { documentName: "Actor" } } });

test("effect expiry: an effect that already counts down is not started again", () => {
  assert.strictEqual(alreadyCounting({ flags: {}, _source: { start: { time: 5000 } } }), true);
  assert.strictEqual(alreadyCounting({ flags: { scarmark: { expireWorldTime: 9000 } }, _source: { start: null } }), true);
  assert.strictEqual(alreadyCounting({ flags: {}, _source: { start: null } }), false);
  assert.strictEqual(alreadyCounting({ flags: {}, _source: {} }), false);
});

test("effect expiry: what starts counting when an item comes to a character", () => {
  const fresh = onCarriedItem({ follower: { name: "Smradlavá" } });
  assert.strictEqual(startsOnArrival({ ...fresh, disabled: false, _source: { start: null } }), true, "a fish effect that has not started");
  assert.strictEqual(startsOnArrival({ ...fresh, disabled: false, _source: { start: { time: 100 } } }), false, "one that already counts keeps its time");
  assert.strictEqual(startsOnArrival({ ...fresh, disabled: true, _source: { start: null } }), false, "a staged line still waits");
  assert.strictEqual(startsOnArrival({ ...onCarriedItem({ removeItemOnExpiry: true }), disabled: false, _source: { start: { time: 100 } } }), true, "an item-ending effect is as before");
});
