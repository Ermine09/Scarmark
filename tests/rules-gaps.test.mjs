// Small pure rules that had no test of their own: region moves, aimed strikes, stances, missing locations, healing days, arrowheads, worn coverage, room under the capacity.
import { test } from "node:test";
import assert from "node:assert";
import { moveStopsInside, movePassesThrough, passedWaypoints, aimKey, aimPartKeys, aimPartKey, aimPenalty, stanceEffect, maneuverTextValues, missingLocations, healDaysLeft, fullHealDays, mayHoldArrowhead, unworn, loadRoom, loadToShed } from "../module/rules/index.mjs";
import { REGION_SEGMENTS, SUTURE_ASPECTS, ARROWHEAD_FROM, ARMOR_LOCATIONS } from "../module/config/index.mjs";
import { FLAGS, SYSTEM_ID } from "../module/constants.mjs";

const seg = (...types) => types.map(type => ({ type }));
const { enter, exit, move } = REGION_SEGMENTS;

test("moveStopsInside: goes in and does not come out; null without segments", () => {
  assert.strictEqual(moveStopsInside(seg(enter)), true);
  assert.strictEqual(moveStopsInside(seg(enter, move)), true);
  assert.strictEqual(moveStopsInside(seg(enter, exit)), false, "in and out again");
  assert.strictEqual(moveStopsInside(seg(exit)), false, "out only");
  assert.strictEqual(moveStopsInside(seg(move)), false, "never went in");
  assert.strictEqual(moveStopsInside([]), null);
  assert.strictEqual(moveStopsInside(undefined), null);
  assert.strictEqual(moveStopsInside("enter"), null);
});

test("movePassesThrough: goes in and ends outside; null without segments", () => {
  assert.strictEqual(movePassesThrough(seg(enter, exit)), true);
  assert.strictEqual(movePassesThrough(seg(enter)), false, "enter only");
  assert.strictEqual(movePassesThrough(seg(exit)), false, "exit only: it came from inside");
  assert.strictEqual(movePassesThrough(seg(enter, exit, enter)), false, "ends inside");
  assert.strictEqual(movePassesThrough([]), null);
  assert.strictEqual(movePassesThrough(null), null);
  assert.strictEqual(movePassesThrough({ length: 1 }), null);
});

test("aimKey: an unknown aim, and an inherited name, is the middle one", () => {
  assert.strictEqual(aimKey("high"), "high");
  assert.strictEqual(aimKey("nonsense"), "mid");
  assert.strictEqual(aimKey("constructor"), "mid");
  assert.strictEqual(aimKey(undefined), "mid");
});

test("aimPartKeys: the general part first unless the aim has only parts, then the parts the target has a location for", () => {
  assert.deepStrictEqual(aimPartKeys("high"), ["general", "head", "neck", "leftShoulder", "rightShoulder"]);
  assert.deepStrictEqual(aimPartKeys("high", [{ type: "head" }]), ["general", "head"]);
  assert.deepStrictEqual(aimPartKeys("disarm", [{ type: "hand", side: "left" }]), ["leftHand"], "Disarm has no general part, and a sided part needs its side");
  assert.deepStrictEqual(aimPartKeys("disarm", [{ type: "head" }]), []);
  assert.deepStrictEqual(aimPartKeys("nonsense"), aimPartKeys("mid"));
});

test("aimPartKey: a part the aim offers, else the first one offered, else an empty string", () => {
  assert.strictEqual(aimPartKey("high", "neck"), "neck");
  assert.strictEqual(aimPartKey("high", "torso"), "general");
  assert.strictEqual(aimPartKey("high", undefined), "general");
  assert.strictEqual(aimPartKey("disarm", "x", [{ type: "hand", side: "right" }]), "rightHand");
  assert.strictEqual(aimPartKey("disarm", "x", [{ type: "head" }]), "");
});

test("aimPenalty: the total penalty of a called part, else that of the aim", () => {
  assert.strictEqual(aimPenalty("mid"), 0);
  assert.strictEqual(aimPenalty("high"), -10);
  assert.strictEqual(aimPenalty("high", "general"), -10);
  assert.strictEqual(aimPenalty("high", "head"), aimPenalty("low", "leftShin"), "a called part has one penalty for every aim");
  assert.ok(aimPenalty("high", "head") < 0);
  assert.strictEqual(aimPenalty("nonsense", "nonsense"), 0);
});

test("stanceEffect: the first effect that is on and flagged as a stance", () => {
  const stance = (extra = {}) => ({ name: "Guard", flags: { [SYSTEM_ID]: { [FLAGS.stance]: true } }, ...extra });
  const on = stance();
  assert.strictEqual(stanceEffect([{ name: "x" }, stance({ disabled: true }), on]), on);
  assert.strictEqual(stanceEffect([stance({ disabled: true })]), null);
  assert.strictEqual(stanceEffect(new Set([on])), on, "any iterable");
  assert.strictEqual(stanceEffect(undefined), null);
});

test("maneuverTextValues: the numbers of the description of a maneuver that has some", () => {
  assert.deepStrictEqual(maneuverTextValues("grapple"), { skills: "-20" });
  assert.deepStrictEqual(maneuverTextValues("ram"), { str: 20 });
  assert.deepStrictEqual(maneuverTextValues("trip"), {});
});

test("missingLocations: every canonical location, a sided one as its two sides, minus those the actor has", () => {
  const all = missingLocations([]);
  assert.strictEqual(all.length, 28);
  assert.deepStrictEqual(all.slice(0, 2).map(entry => entry.type), Object.keys(ARMOR_LOCATIONS).slice(0, 2));
  assert.deepStrictEqual(missingLocations(undefined), all);
  const has = missingLocations([{ name: "Head", system: { locationType: "head" } }, { name: "Left Arm", system: { locationType: "arm", side: "left" } }, { name: "Skull", system: { locationType: "skull" } }]);
  assert.strictEqual(has.length, 26, "the head (by its old key too) and the left arm are not missing");
  assert.ok(!has.some(entry => entry.type === "head"));
  assert.ok(has.some(entry => entry.type === "arm" && entry.side === "right"));
  assert.ok(!has.some(entry => entry.type === "arm" && entry.side === "left"));
  const noSide = missingLocations([{ name: "Hand", system: { locationType: "hand" } }]);
  assert.ok(!noSide.some(entry => entry.type === "hand" && entry.side !== ""), "an item with no known side counts for both sides");
});

test("healDaysLeft: the days stored, else those of a fresh wound of its level", () => {
  assert.strictEqual(healDaysLeft({ healDays: 3, woundLevel: 5 }), 3);
  assert.strictEqual(healDaysLeft({ healDays: 0, woundLevel: 5 }), 0, "a stored 0 is healed");
  assert.strictEqual(healDaysLeft({ woundLevel: 2 }), fullHealDays(2));
  assert.strictEqual(healDaysLeft({ healDays: null, woundLevel: 0 }), 0);
});

test("mayHoldArrowhead: a stabbing or cutting aspect and a wound of a level from ARROWHEAD_FROM", () => {
  for (const aspect of SUTURE_ASPECTS) {
    assert.strictEqual(mayHoldArrowhead(aspect, ARROWHEAD_FROM), true, aspect);
    assert.strictEqual(mayHoldArrowhead(aspect, ARROWHEAD_FROM - 1), false, aspect);
  }
  assert.strictEqual(mayHoldArrowhead("blunt", ARROWHEAD_FROM + 2), false);
  assert.strictEqual(mayHoldArrowhead(undefined, 9), false);
});

test("unworn: no location worn, the rest of each entry kept; nothing gives nothing", () => {
  assert.deepStrictEqual(unworn([{ type: "head", side: "", wear: 3 }, { type: "arm", side: "left", wear: 1 }]), [{ type: "head", side: "", wear: 0 }, { type: "arm", side: "left", wear: 0 }]);
  assert.deepStrictEqual(unworn(undefined), []);
});

test("loadRoom: the kg that can still be carried, rounded down to 0.1 kg; 0 at or over the capacity", () => {
  assert.strictEqual(loadRoom(20, 30), 10);
  assert.strictEqual(loadRoom(20.05, 30), 9.9, "rounded down, so that taking what is shown stays safe");
  assert.strictEqual(loadRoom(30, 30), 0);
  assert.strictEqual(loadRoom(35, 30), 0);
  assert.strictEqual(loadRoom(0.1 + 0.2, 1), 0.7, "float noise does not cost a tenth");
  assert.strictEqual(loadToShed(31.0000001, 30), 1, "float noise does not cost a tenth when rounding up");
});

test("passedWaypoints: the waypoints a move event carries, or null (the segments of it are worked out from these)", () => {
  const waypoints = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  assert.deepStrictEqual(passedWaypoints({ movement: { passed: { waypoints } } }), waypoints);
  assert.strictEqual(passedWaypoints({ movement: { passed: { waypoints: [] } } }), null);
  assert.strictEqual(passedWaypoints({ movement: {} }), null);
  assert.strictEqual(passedWaypoints({}), null);
  assert.strictEqual(passedWaypoints(undefined), null);
});
