// What a view setting means for a sheet (rules/view-mode.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { viewKind, stageOf } from "../module/rules/view-mode.mjs";

test("viewKind: mobile is all small, computer none, auto measures", () => {
  assert.strictEqual(viewKind("mobile"), "all");
  assert.strictEqual(viewKind("computer"), "none");
  assert.strictEqual(viewKind("auto"), "measure");
  assert.strictEqual(viewKind(undefined), "measure");
});

test("stageOf: the first stage at which the part fits, the last when none does", () => {
  assert.strictEqual(stageOf(2, () => true), 0);
  assert.strictEqual(stageOf(2, stage => stage >= 1), 1);
  assert.strictEqual(stageOf(2, () => false), 2);
  assert.strictEqual(stageOf(0, () => false), 0);
});
