/**
 * The Foundry-side writers of patrols that the director and list tests only touch in passing: the path flag (add, remove, move, options, copy), the alert level and the copy of a section of a style, the token's own style.
 */
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { pathOf, addPathPoint, removePathPoint, movePathPoint, setPathOptions, copyPath } from "../module/helpers/patrol-path.mjs";
import { patrolSettings, patrolAwarenessOf, setPatrolAwareness, copyStyleSection, ownPatrolSettings, setOwnPatrolSettings, clearOwnPatrolSettings } from "../module/helpers/patrol-settings.mjs";
import { patrolSettingsOf } from "../module/rules/patrol-settings.mjs";

const utils = globalThis.foundry.utils;
const saved = { deepClone: utils.deepClone };

beforeEach(() => { utils.deepClone ??= structuredClone; });
afterEach(() => { if (saved.deepClone === undefined) delete utils.deepClone; });

/** A token document that keeps its flags and records the updates; `actor` is an npc with the given stored style. */
function token(id, { flag = {}, actorStyle } = {}) {
  const flags = { patrol: flag };
  const actor = { type: "npc", system: { patrol: actorStyle }, _source: { system: { patrol: actorStyle } }, updates: [], update: async function (changes) { this.updates.push(changes); } };
  return {
    id, name: id, actor, flags, updates: [],
    getFlag: (scope, key) => flags[key],
    setFlag: async (scope, key, value) => { flags[key] = value; },
    update: async function (changes, options) {
      this.updates.push({ changes, options });
      for (const [path, value] of Object.entries(changes)) {
        const key = path.replace("flags.scarmark.", "");
        if (key.includes("-=")) delete flags.patrol[key.split("-=")[1]];
        else utils.setProperty(flags, key, value);
      }
    }
  };
}

const at = (x, y) => ({ x, y });

test("addPathPoint puts a rounded location at the end and keeps the rest of the flag", async () => {
  const t = token("t", { flag: { active: true, home: at(1, 2) } });
  await addPathPoint(t, at(10.4, 20.6));
  await addPathPoint(t, at(30, 40));
  assert.deepEqual(pathOf(t).points, [at(10, 21), at(30, 40)]);
  assert.equal(t.flags.patrol.active, true);
  assert.deepEqual(t.flags.patrol.home, at(1, 2));
});

test("removePathPoint takes one location out; a place that is not there changes nothing", async () => {
  const t = token("t", { flag: { path: { points: [at(1, 1), at(2, 2), at(3, 3)] } } });
  await removePathPoint(t, 1);
  assert.deepEqual(pathOf(t).points, [at(1, 1), at(3, 3)]);
  await removePathPoint(t, 5);
  await removePathPoint(t, -1);
  assert.equal(pathOf(t).points.length, 2);
});

test("movePathPoint moves one location (rounded); a place that is not there changes nothing", async () => {
  const t = token("t", { flag: { path: { points: [at(1, 1), at(2, 2)] } } });
  await movePathPoint(t, 1, at(7.5, 8.2));
  assert.deepEqual(pathOf(t).points, [at(1, 1), at(8, 8)]);
  await movePathPoint(t, 2, at(9, 9));
  assert.equal(pathOf(t).points.length, 2);
});

test("setPathOptions changes the loop, the diameter and random one by one; a bad value falls back to the default", async () => {
  const t = token("t", { flag: { path: { points: [at(1, 1)] } } });
  await setPathOptions(t, { loop: "circle" });
  await setPathOptions(t, { diameter: 9 });
  assert.deepEqual([pathOf(t).loop, pathOf(t).diameter, pathOf(t).random], ["circle", 9, false]);
  await setPathOptions(t, { random: true });
  assert.equal(pathOf(t).random, true);
  assert.deepEqual(pathOf(t).points, [at(1, 1)], "the locations stay while the token wanders");
  await setPathOptions(t, { random: false });
  assert.equal(pathOf(t).random, false);
  await setPathOptions(t, { loop: "random" });
  assert.equal(pathOf(t).loop, "random");
  await setPathOptions(t, { loop: "zigzag", diameter: -3 });
  assert.deepEqual([pathOf(t).loop, pathOf(t).diameter], ["backForth", 6]);
});

test("copyPath replaces the whole path of the other token, random included, and keeps the rest of its flag", async () => {
  const from = token("a", { flag: { path: { points: [at(1, 1), at(2, 2)], loop: "random", diameter: 4, random: true } } });
  const to = token("b", { flag: { active: true, path: { points: [at(9, 9)] } } });
  await copyPath(from, to);
  assert.deepEqual({ ...pathOf(to), color: null }, pathOf(from), "the same locations and ways");
  assert.notEqual(pathOf(to).color, null, "the copy is a route of its own, with a colour of its own");
  assert.equal(to.flags.patrol.active, true);
});

test("the alert level is read from the token's style and written where that style lives", async () => {
  const actorStyle = { ...patrolSettingsOf(undefined, null), awareness: "lazy" };
  const plain = token("p", { actorStyle });
  assert.equal(patrolAwarenessOf(plain), "lazy");
  await setPatrolAwareness(plain, "zealous");
  assert.deepEqual(plain.actor.updates, [{ "system.patrol.awareness": "zealous" }], "the actor's style, so every token of it");
  const own = token("o", { actorStyle, flag: { settings: { awareness: "diligent" } } });
  assert.equal(patrolAwarenessOf(own), "diligent", "the token's own style wins");
  await setPatrolAwareness(own, "zealous");
  assert.deepEqual(own.updates[0].changes, { "flags.scarmark.patrol.settings.awareness": "zealous" });
  assert.deepEqual(own.actor.updates, [], "the actor is not touched");
  assert.equal(patrolAwarenessOf(own), "zealous");
  const none = token("n");
  assert.equal(patrolAwarenessOf(none), "diligent", "the default");
  await setPatrolAwareness(none, "lazy");
  assert.equal(none.actor.updates[0]["system.patrol"].awareness, "lazy", "a complete style is stored");
  assert.ok(none.actor.updates[0]["system.patrol"].profiles);
});

test("a token without an actor cannot be put on an alert level (nothing is written)", async () => {
  const t = token("t");
  t.actor = null;
  await setPatrolAwareness(t, "lazy");
  assert.deepEqual(t.updates, []);
});

test("copyStyleSection movement: the target keeps its own alert settings and gets the speed, the random speed and the doors of the source", async () => {
  const source = patrolSettingsOf({ movement: { speed: 0.35, speedRandom: true, speedMin: 0.05, speedMax: 0.2, opensDoors: false } }, null);
  const target = token("t", { actorStyle: { awareness: "zealous" } });
  await copyStyleSection(source, target, "movement");
  const style = ownPatrolSettings(target);
  assert.deepEqual([style.movement.speed, style.movement.speedRandom, style.movement.opensDoors], [0.35, true, false]);
  assert.equal(style.awareness, "zealous", "its own level stays");
  assert.equal(patrolSettings(target).movement.speedMax, 0.2);
});

test("copyStyleSection alert: the target gets the level, all three levels, the stops and the gaze; its movement stays", async () => {
  const source = patrolSettingsOf({ awareness: "lazy", stops: { minSec: 3 }, gaze: { mode: "turns" }, profiles: { lazy: { active: { angle: 33, range: 5 }, stops: { enabled: false } } } }, null);
  const target = token("t", { actorStyle: { movement: { speed: 0.31 } } });
  await copyStyleSection(source, target, "alert");
  const style = patrolSettings(target);
  assert.equal(style.awareness, "lazy");
  assert.deepEqual(style.profiles.lazy.active, { angle: 33, range: 5 });
  assert.equal(style.profiles.lazy.stops.enabled, false);
  assert.deepEqual([style.stops.minSec, style.gaze.mode], [3, "turns"]);
  assert.equal(style.movement.speed, 0.31, "its own movement stays");
  source.profiles.lazy.active.angle = 1;
  assert.equal(patrolSettings(target).profiles.lazy.active.angle, 33, "a copy, not the source's own object");
});

test("a token's own style is written whole, replaces the one before and is taken away again", async () => {
  const t = token("t");
  assert.equal(ownPatrolSettings(t), null);
  await setOwnPatrolSettings(t, { awareness: "lazy" });
  assert.deepEqual(t.updates[0].options, { diff: false });
  assert.equal(ownPatrolSettings(t).awareness, "lazy");
  await clearOwnPatrolSettings(t);
  assert.equal(ownPatrolSettings(t), null);
  const before = t.updates.length;
  await clearOwnPatrolSettings(t);
  assert.equal(t.updates.length, before, "nothing to take away: no update");
});
