// The lines of the activity log (rules/activity-log.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { shortValue, changeLines, plainText, isSkippedKey } from "../module/rules/activity-log.mjs";

test("shortValue: strings are quoted, objects are JSON, long values are cut, undefined is a dash", () => {
  assert.strictEqual(shortValue("a"), "\"a\"");
  assert.strictEqual(shortValue({ a: 1 }), "{\"a\":1}");
  assert.strictEqual(shortValue(3), "3");
  assert.strictEqual(shortValue(undefined), "-");
  assert.ok(shortValue("x".repeat(500)).length <= 80);
});

test("changeLines: old and new values, bookkeeping left out, long lists counted", () => {
  assert.deepStrictEqual(changeLines({ "system.quantity": 2, "_stats.modifiedTime": 5 }, { "system.quantity": 3 }), ["system.quantity: 3 -> 2"]);
  assert.deepStrictEqual(changeLines({ name: "B" }), ["name -> \"B\""]);
  assert.deepStrictEqual(changeLines({ sort: 5 }), []);
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i]));
  const lines = changeLines(many);
  assert.strictEqual(lines.length, 15);
  assert.strictEqual(lines.at(-1), "... +6");
  assert.ok(isSkippedKey("_stats.x") && !isSkippedKey("system.sort"));
});

test("plainText: tags and entities removed, one line, cut", () => {
  assert.strictEqual(plainText("<div class=\"a\">Hit&nbsp;for <b>5</b> &amp; more</div>\n<p>x</p>"), "Hit for 5 & more x");
  assert.ok(plainText("y".repeat(1000)).length <= 240);
});
