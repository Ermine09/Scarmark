// How long an effect lasts, told in the largest unit that fits.
import { test } from "node:test";
import assert from "node:assert";
import { effectEndTime, wholeLength, shownDuration } from "../module/rules/index.mjs";
import { lengthLabel } from "../module/view/time-view.mjs";
import { FLAGS } from "../module/constants.mjs";

test("lengthLabel: 2 hours is 2 h, not 120 min; days, minutes and seconds the same way", () => {
  assert.deepStrictEqual(lengthLabel(7200), { key: "SCARMARK.Time.step.hours", amount: "2" });
  assert.deepStrictEqual(lengthLabel(86400 * 3), { key: "SCARMARK.Time.step.days", amount: "3" });
  assert.deepStrictEqual(lengthLabel(1800), { key: "SCARMARK.Time.step.minutes", amount: "30" });
  assert.deepStrictEqual(lengthLabel(45), { key: "SCARMARK.Time.step.seconds", amount: "45" });
});

test("lengthLabel: the largest whole unit, rounded to the minute: 90 minutes stay 90, a day and 2 hours is 26 hours; nothing, nonsense and a negative length are 0 s", () => {
  assert.deepStrictEqual(lengthLabel(5400), { key: "SCARMARK.Time.step.minutes", amount: "90" });
  assert.deepStrictEqual(lengthLabel(93600), { key: "SCARMARK.Time.step.hours", amount: "26" });
  assert.deepStrictEqual(lengthLabel(10793), { key: "SCARMARK.Time.step.hours", amount: "3" });
  assert.deepStrictEqual(lengthLabel(7199), { key: "SCARMARK.Time.step.hours", amount: "2" });
  assert.deepStrictEqual(lengthLabel(0), { key: "SCARMARK.Time.step.seconds", amount: "0" });
  assert.deepStrictEqual(lengthLabel(-50), { key: "SCARMARK.Time.step.seconds", amount: "0" });
  assert.deepStrictEqual(lengthLabel(undefined), { key: "SCARMARK.Time.step.seconds", amount: "0" });
});

test("effectEndTime: the end stamp wins, else start plus duration; none for permanent, combat time or no start", () => {
  assert.strictEqual(effectEndTime({ start: { time: 100 }, duration: { value: 1, units: "hours" } }), 3700);
  assert.strictEqual(effectEndTime({ flags: { scarmark: { [FLAGS.expireWorldTime]: 999 } }, start: { time: 100 }, duration: { value: 1, units: "hours" } }), 999);
  assert.strictEqual(effectEndTime({ start: { time: 0 }, duration: {} }), null);
  assert.strictEqual(effectEndTime({ start: { time: 0 }, duration: { value: 3, units: "rounds" } }), null);
  assert.strictEqual(effectEndTime({ duration: { value: 1, units: "hours" } }), null);
  assert.strictEqual(effectEndTime(undefined), null);
});

test("shownDuration: a world-time duration in its largest whole unit, the same length; combat time and none as they are", () => {
  assert.deepStrictEqual(shownDuration({ value: 10800, units: "seconds" }), { value: 3, units: "hours" });
  assert.deepStrictEqual(shownDuration({ value: 93600, units: "seconds" }), { value: 26, units: "hours" });
  assert.deepStrictEqual(shownDuration({ value: 2, units: "days" }), { value: 2, units: "days" });
  assert.deepStrictEqual(shownDuration({ value: 14, units: "days" }), { value: 14, units: "days" });
  assert.deepStrictEqual(shownDuration({ value: 1, units: "weeks" }), { value: 7, units: "days" });
  assert.deepStrictEqual(shownDuration({ value: 90, units: "seconds" }), { value: 90, units: "seconds" });
  assert.deepStrictEqual(shownDuration({ value: 3, units: "rounds" }), { value: 3, units: "rounds" });
  assert.deepStrictEqual(shownDuration({}), { value: null, units: "seconds" });
  assert.deepStrictEqual(shownDuration(undefined), { value: null, units: "seconds" });
});

test("wholeLength: a stored length is never rounded; only what is left of a running effect is, to the minute", () => {
  assert.deepStrictEqual(wholeLength(150), { value: 150, units: "seconds" });
  assert.deepStrictEqual(wholeLength(150, { toMinute: true }), { value: 3, units: "minutes" });
  assert.deepStrictEqual(wholeLength(30, { toMinute: true }), { value: 30, units: "seconds" });
});
