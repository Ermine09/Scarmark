import test from "node:test";
import assert from "node:assert/strict";
import { startCounts, coinsOfTile, valueOfTile } from "../module/helpers/stake-math.mjs";

const VALUES = [1, 10, 100];

test("startCounts puts a fixed bet in the biggest coins first", () => {
  assert.deepEqual(startCounts(0, VALUES), [0, 0, 0]);
  assert.deepEqual(startCounts(7, VALUES), [7, 0, 0]);
  assert.deepEqual(startCounts(256, VALUES), [6, 5, 2]);
});

test("coinsOfTile and valueOfTile add coins and items", () => {
  const tile = { counts: [2, 1, 3], items: [{ value: 40 }, { value: 5 }] };
  assert.equal(coinsOfTile(tile, VALUES), 312);
  assert.equal(valueOfTile(tile, VALUES), 357);
  assert.equal(valueOfTile({ counts: [0, 0, 0], items: [] }, VALUES), 0);
});
