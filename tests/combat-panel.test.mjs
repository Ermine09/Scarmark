// What the combat panel lists (view/combat-panel-view.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { combatPanelView, bleedingNames, shortName } from "../module/view/combat-panel-view.mjs";

const fighters = [{ id: "a", name: "Ann", own: true, joinedRound: 4, hidden: false }, { id: "b", name: "Bob", own: false, joinedRound: 1, hidden: true }];

test("a player sees no hidden fighter and counts their own rounds", () => {
  const view = combatPanelView(fighters, { isGM: false, actingId: "b", round: 5 });
  assert.deepEqual(view.entries.map(f => f.id), ["a"]);
  assert.equal(view.acting, null);
  assert.deepEqual(view.own, [{ name: "Ann", current: false, round: 2 }]);
});

test("the GM sees everyone and who is acting", () => {
  const view = combatPanelView(fighters, { isGM: true, actingId: "b", round: 5 });
  assert.equal(view.entries.length, 2);
  assert.equal(view.acting.id, "b");
  assert.deepEqual(view.own, []);
});

test("only a player is told about their own bleeding characters", () => {
  const actor = (name, isOwner, bleeds) => ({ name, isOwner, hasPlayerOwner: true, items: [{ bleeds }] });
  const actors = [actor("Ann", true, true), actor("Bob", false, true), actor("Cid", true, false)];
  assert.deepEqual(bleedingNames(actors, false, item => item.bleeds), ["Ann"]);
  assert.deepEqual(bleedingNames(actors, true, item => item.bleeds), []);
});

test("the player's acting character is marked, also in a surprise round", () => {
  const view = combatPanelView(fighters, { isGM: false, actingId: "a", round: 0 });
  assert.deepEqual(view.own, [{ name: "Ann", current: true, round: 0 }]);
});

test("a long name keeps the first word and the initials, a long single word is cut", () => {
  assert.equal(shortName("Boris", 13), "Boris");
  assert.equal(shortName("Name Other Name", 13), "Name O. N.");
  assert.equal(shortName("Namitynamitynamenamenamename", 13), "Namitynamityn.");
  assert.equal(shortName("Namitynamitynamename Druhy", 13), "Namitynami. D.");
});
