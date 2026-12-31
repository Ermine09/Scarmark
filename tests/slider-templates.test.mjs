// The patrol tab's sliders and the Gear tab's in-use rows, rendered from the real templates (the sheets themselves need Foundry, docs/SMOKE_TEST.md).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRenderer } from "./support/render.mjs";
import { patrolTabContext } from "../module/view/patrol-view.mjs";
import { patrolSettingsOf } from "../module/rules/patrol-settings.mjs";

const renderer = createRenderer();

test("the patrol tab: speed, both cone angles, the sweep and the stop chance are sliders with a number, the angles with a wedge", () => {
  const html = renderer.render("systems/scarmark/templates/actor/parts/patrol.hbs", { tab: {}, patrolTab: patrolTabContext(patrolSettingsOf(undefined, null), "m") });
  const names = [...html.matchAll(/<input type="range"[^>]*name="([^"]+)"[^>]*data-patrol-slider="(\w+)"/g)].map(match => `${match[1]}:${match[2]}`);
  assert.deepEqual(names.map(name => name.replace(/profiles\.\w+\./, "profiles.LEVEL.")), [
    "system.patrol.movement.speed:speed",
    "system.patrol.profiles.LEVEL.active.angle:degrees",
    "system.patrol.profiles.LEVEL.passive.angle:degrees",
    "system.patrol.profiles.LEVEL.gaze.sweepDegrees:degrees",
    "system.patrol.profiles.LEVEL.stopChance:percent"
  ]);
  assert.equal(names.length, 5);
  assert.equal((html.match(/<output><\/output>/g) ?? []).length, 5, "a number beside every slider");
  assert.equal((html.match(/data-patrol-wedge/g) ?? []).length, 3, "a wedge for the two cones and the sweep");
  assert.match(html, /data-wedge-factor="2"/);
  assert.doesNotMatch(html, /type="number"[^>]*name="system\.patrol\.(gaze\.sweepDegrees|profiles\.\w+\.(active|passive)\.angle|profiles\.\w+\.stopChance)"/);
});

const section = (context) => renderer.render("systems/scarmark/templates/actor/partials/gear-section.hbs", { isOwner: true, ...context, items: context.items, id: "weapons", title: "T", add: "addWeapon", equip: true, equipIcon: "fa-sword", wear: false });

test("the Gear tab: a weapon in use has the plain icon (red by css) that unequips and no mark on its row, one that is not has the plain equip icon", () => {
  const items = [{ id: "a", name: "A", img: "", system: { carried: true } }, { id: "b", name: "B", img: "", system: { carried: true } }];
  const html = section({ items, inUse: { a: true } });
  const rows = html.split('<li class="gear-entry').slice(1);
  assert.doesNotMatch(rows[0], /gear-entry--in-use/);
  assert.match(rows[0], /data-action="unequipWeapon"[^>]*><i class="fa-solid fa-sword"/);
  assert.doesNotMatch(rows[0], /gear-in-use|fa-circle-check/);
  assert.doesNotMatch(rows[0], /data-action="equipWeapon"/);
  assert.doesNotMatch(rows[1], /gear-entry--in-use|unequipWeapon/);
  assert.match(rows[1], /data-action="equipWeapon"[^>]*><i class="fa-solid fa-sword"/);
});
