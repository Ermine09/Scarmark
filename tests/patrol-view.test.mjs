/**
 * Tests for the patrol UI view models: selected level, reaction choices,
 * defaults with missing/old data.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { patrolTabContext, patrolListContext } from "../module/view/patrol-view.mjs";

test("patrolTabContext returns null when patrol is null", () => {
  const result = patrolTabContext(null, "ft");
  assert.equal(result, null);
});

test("patrolTabContext returns null when patrol is undefined", () => {
  const result = patrolTabContext(undefined, "m");
  assert.equal(result, null);
});

test("patrolTabContext builds view model with defaults", () => {
  const patrol = {
    awareness: "diligent",
    movement: { speed: 0.3, opensDoors: true, intangible: false, leash: { enabled: false, radius: 20 } },
    gaze: { mode: "follows", sweep: "random", sweepDegrees: 45, turnSpeed: 30 },
    stops: { minSec: 2, maxSec: 5, lookAround: true },
    profiles: {
      diligent: {
        active: { angle: 90, range: 6 },
        passive: { angle: 180, range: 12 },
        stopChance: 20,
        reactions: {
          active: [{ id: "pauseGame", params: {} }],
          passive: [{ id: "investigate", params: { delaySec: 3 } }]
        }
      }
    }
  };

  const result = patrolTabContext(patrol, "m");

  assert.equal(result.unitLabel, "m");
  assert.equal(result.awareness.selected, "diligent");
  assert.equal(result.awareness.levels.length, 3);
  assert.ok(result.awareness.levels.find(l => l.id === "lazy" && !l.selected));
  assert.ok(result.awareness.levels.find(l => l.id === "diligent" && l.selected));
  assert.ok(result.awareness.levels.find(l => l.id === "zealous" && !l.selected));

  assert.equal(result.movement.speed, 0.3, "the stored value");
  assert.deepEqual(result.speedSlider, { min: 0.01, max: 0.4, step: 0.01 });
  assert.equal(result.movement.speedBasis, "foundry", "a field the stored data lacks falls back on the default");
  assert.equal(result.movement.opensDoors, true);
  assert.equal(result.movement.intangible, false);

  assert.equal(result.gaze.mode, "follows");
  assert.equal(result.gaze.sweep, "random");

  assert.equal(result.stops.minSec, 2);
  assert.equal(result.stops.maxSec, 5);
  assert.equal(result.stops.lookAround, true);

  assert.equal(result.profile.active.angle, 90);
  assert.equal(result.profile.active.range, 6);
  assert.equal(result.profile.passive.angle, 180);
  assert.equal(result.profile.passive.range, 12);
  assert.equal(result.profile.stopChance, 20);

  assert.equal(result.profile.reactions.active.length, 1);
  assert.equal(result.profile.reactions.active[0].id, "pauseGame");
  assert.equal(result.profile.reactions.passive.length, 1);
  assert.equal(result.profile.reactions.passive[0].id, "investigate");
  assert.deepEqual(result.profile.reactions.passive[0].params, [{ key: "delaySec", label: "SCARMARK.Patrol.Reaction.delaySec", value: 3 }]);
  assert.deepEqual(result.profile.reactions.active[0].params, []);
});

test("patrolTabContext selects lazy profile", () => {
  const patrol = {
    awareness: "lazy",
    profiles: {
      lazy: {
        active: { angle: 60, range: 4 },
        passive: { angle: 120, range: 8 },
        stopChance: 30,
        reactions: {
          active: [{ id: "pauseGame", params: {} }],
          passive: [{ id: "investigate", params: { delaySec: 3 } }]
        }
      }
    }
  };

  const result = patrolTabContext(patrol, "ft");

  assert.equal(result.awareness.selected, "lazy");
  assert.ok(result.awareness.levels.find(l => l.id === "lazy" && l.selected));
  assert.equal(result.profile.active.angle, 60);
  assert.equal(result.profile.active.range, 4);
  assert.equal(result.profile.stopChance, 30);
});

test("patrolTabContext selects zealous profile", () => {
  const patrol = {
    awareness: "zealous",
    profiles: {
      zealous: {
        active: { angle: 120, range: 8 },
        passive: { angle: 240, range: 16 },
        stopChance: 10,
        reactions: {
          active: [{ id: "pauseGame", params: {} }],
          passive: [{ id: "investigate", params: { delaySec: 3 } }]
        }
      }
    }
  };

  const result = patrolTabContext(patrol, "m");

  assert.equal(result.awareness.selected, "zealous");
  assert.ok(result.awareness.levels.find(l => l.id === "zealous" && l.selected));
  assert.equal(result.profile.active.angle, 120);
  assert.equal(result.profile.active.range, 8);
  assert.equal(result.profile.stopChance, 10);
});

test("patrolTabContext handles missing profile gracefully", () => {
  const patrol = {
    awareness: "diligent",
    profiles: {}
  };

  const result = patrolTabContext(patrol, "m");

  assert.equal(result.awareness.selected, "diligent");
  assert.deepEqual(result.profile.active, { angle: 90, range: 6 }, "the selected level's defaults");
  assert.equal(result.profile.stopChance, 20);
  assert.equal(result.profile.reactions.passive.length, 0);
});

test("patrolTabContext: an unknown awareness level falls back on the default level", () => {
  const result = patrolTabContext({ awareness: "paranoid" }, "m");
  assert.equal(result.awareness.selected, "diligent");
});

test("patrolTabContext handles missing movement data", () => {
  const patrol = {
    awareness: "diligent",
    profiles: {
      diligent: {
        active: { angle: 90, range: 6 },
        passive: { angle: 180, range: 12 },
        stopChance: 20,
        reactions: { active: [], passive: [] }
      }
    }
  };

  const result = patrolTabContext(patrol, "m");

  assert.equal(result.movement.speed, 0.2, "the default");
  assert.equal(result.movement.opensDoors, true);
  assert.equal(result.movement.leash.enabled, false);
});

test("patrolTabContext filters reactions by cone", () => {
  const patrol = {
    awareness: "diligent",
    profiles: {
      diligent: {
        active: { angle: 90, range: 6 },
        passive: { angle: 180, range: 12 },
        stopChance: 20,
        reactions: {
          active: [
            { id: "pauseGame", params: {} },
            { id: "investigate", params: { delaySec: 3 } }  // wrong cone
          ],
          passive: [
            { id: "investigate", params: { delaySec: 5 } },
            { id: "pauseGame", params: {} }  // wrong cone
          ]
        }
      }
    }
  };

  const result = patrolTabContext(patrol, "m");

  // pauseGame is active-only, investigate is passive-only
  assert.equal(result.profile.reactions.active.length, 1);
  assert.equal(result.profile.reactions.active[0].id, "pauseGame");
  assert.equal(result.profile.reactions.passive.length, 1);
  assert.equal(result.profile.reactions.passive[0].id, "investigate");
  assert.equal(result.profile.reactions.passive[0].params[0].value, 5);
  assert.equal(result.profile.reactions.passive[0].index, 0, "the index in the stored list");
  assert.equal(result.profile.reactions.active[0].index, 0);
});

test("patrolTabContext: a reaction keeps its stored index when one before it is unknown, and a missing parameter shows the catalogue default (0 stays 0)", () => {
  const result = patrolTabContext({ awareness: "lazy", profiles: { lazy: { reactions: { active: [], passive: [{ id: "gone", params: {} }, { id: "investigate", params: {} }, { id: "investigate", params: { delaySec: 0 } }] } } } }, "m");
  assert.deepEqual(result.profile.reactions.passive.map(r => [r.index, r.params[0].value]), [[1, 3], [2, 0]]);
});

test("patrolListContext sorts the rows by name, falls back to the default picture and reads only a true active", () => {
  const result = patrolListContext([
    { id: "b", name: "Zombie guard", img: "icons/zombie.png", active: false, speed: 0.25 },
    { id: "a", name: "Guard dog", img: "icons/dog.png", active: true, speed: 7 },
    { id: "c", name: "Sleeping guard", img: "", active: undefined }
  ]);
  assert.deepEqual(result.map(r => r.name), ["Guard dog", "Sleeping guard", "Zombie guard"]);
  assert.deepEqual(result.map(r => r.active), [true, false, false]);
  assert.equal(result[1].img, "icons/svg/mystery-man.svg");
  assert.equal(result[0].id, "a");
  assert.deepEqual(result.map(r => r.speed), [0.4, 0.2, 0.25], "the slider value stays between 0.01 and 0.4; none counts as the default");
  assert.deepEqual(result.map(r => r.speedText), ["0.40\u00d7", "0.20\u00d7", "0.25\u00d7"]);
  assert.deepEqual(result.map(r => r.stopped), [false, true, true]);
});

test("patrolListContext handles empty token list", () => {
  const result = patrolListContext([]);
  assert.equal(result.length, 0);
});

test("sliderText: the number beside each kind of slider", async () => {
  const { sliderText } = await import("../module/view/patrol-view.mjs");
  assert.equal(sliderText("speed", 0.2), "0.20×");
  assert.equal(sliderText("degrees", "90.4"), "90°");
  assert.equal(sliderText("percent", 35), "35 %");
  assert.equal(sliderText("other", 7), "7");
});

test("wedgePath: a wedge opening upward, empty for no angle, a circle for a full turn", async () => {
  const { wedgePath } = await import("../module/view/patrol-view.mjs");
  assert.equal(wedgePath(0), "");
  assert.equal(wedgePath(90), "M 0 0 L -11.31 -11.31 A 16 16 0 0 1 11.31 -11.31 Z");
  assert.match(wedgePath(270), / 0 1 1 /, "over half a turn takes the large arc");
  assert.match(wedgePath(360), /^M -16 0 A 16 16 0 1 1 16 0 A/);
  assert.equal(wedgePath(999), wedgePath(360));
});
