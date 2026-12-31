import { test } from "node:test";
import assert from "node:assert/strict";
import { followMoves } from "../module/rules/group.mjs";

const members = [{ id: "a", x: 100, y: 100 }, { id: "b", x: 200, y: 100 }, { id: "c", x: 100, y: 300 }];

test("a chained group: the others take the same step as the mover", () => {
  assert.deepEqual(followMoves(members, "a", { x: 100, y: 100 }, { x: 150, y: 70 }, false), [{ _id: "b", x: 250, y: 70 }, { _id: "c", x: 150, y: 270 }]);
});

test("a merged group: the others go to the place of the leader", () => {
  assert.deepEqual(followMoves(members, "a", { x: 100, y: 100 }, { x: 500, y: 600 }, true), [{ _id: "b", x: 500, y: 600 }, { _id: "c", x: 500, y: 600 }]);
});

test("a group of one has nobody to move", () => {
  assert.deepEqual(followMoves([members[0]], "a", { x: 0, y: 0 }, { x: 5, y: 5 }, false), []);
});
