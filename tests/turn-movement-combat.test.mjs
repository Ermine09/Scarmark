// Which combat holds a token still (foundry/turn-movement.mjs combatOf).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { combatOf } from "../module/foundry/turn-movement.mjs";

test("the combat is found by its combatant, without a scene link and past another combat", () => {
  const token = { id: "t", parent: { id: "s" } };
  const other = { started: true, scene: { id: "s" }, combatants: [{ tokenId: "x", sceneId: "s" }] };
  const own = { started: true, scene: null, combatants: [{ tokenId: "t", sceneId: "s" }] };
  const before = globalThis.game.combats;
  globalThis.game.combats = [other, own];
  assert.equal(combatOf(token), own);
  assert.equal(combatOf({ id: "t", parent: { id: "elsewhere" } }), null);
  globalThis.game.combats = before;
});
