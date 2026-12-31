/**
 * The alert level, the route mode and the random speed (docs/PATROLS.md "Alert levels", "Path"): what a level sets over the movement-wide stops and gaze, the next level, the random speed, the route mode, and the rows and boxes the list and the tab show.
 */
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { patrolSettingsOf, effectiveSettings, walkMultiplier, nextAwareness } from "../module/rules/index.mjs";
import { pathKind, routeMode, normalizePath } from "../module/rules/patrol-path.mjs";
import { patrolTabContext, patrolListContext } from "../module/view/patrol-view.mjs";
import { patrolPathContext } from "../module/view/patrol-path-view.mjs";
import { createRenderer } from "./support/render.mjs";

const renderer = createRenderer();

test("the stops and the gaze of a token are those of its alert level over the movement-wide ones", () => {
  const actor = { awareness: "lazy", stops: { minSec: 2, maxSec: 5 }, profiles: { lazy: { stops: { minSec: 10, maxSec: 20, enabled: true }, gaze: { mode: "turns" } } } };
  const lazy = effectiveSettings(patrolSettingsOf(actor, null));
  assert.deepEqual([lazy.stops.minSec, lazy.stops.maxSec, lazy.gaze.mode], [10, 20, "turns"]);
  const diligent = effectiveSettings(patrolSettingsOf({ ...actor, awareness: "diligent" }, null));
  assert.deepEqual([diligent.stops.minSec, diligent.stops.maxSec, diligent.gaze.mode], [2, 5, "follows"], "a level that sets nothing follows the movement-wide ones");
});

test("a stop length with a blank end is a fixed one, and a level can switch the stops off", () => {
  const fixed = effectiveSettings(patrolSettingsOf({ profiles: { diligent: { stops: { minSec: 7, maxSec: null } } } }, null));
  assert.deepEqual([fixed.stops.minSec, fixed.stops.maxSec], [7, 7]);
  assert.equal(effectiveSettings(patrolSettingsOf({ profiles: { diligent: { stops: { enabled: false } } } }, null)).stops.enabled, false);
  assert.equal(effectiveSettings(patrolSettingsOf(undefined, null)).stops.enabled, true, "on by default, as before");
});

test("nextAwareness goes round the three levels", () => {
  assert.deepEqual(["lazy", "diligent", "zealous", "zealous"].map(nextAwareness), ["diligent", "zealous", "lazy", "lazy"]);
  assert.equal(nextAwareness("nonsense"), "lazy", "an unknown level goes to the first");
});

test("walkMultiplier: the one speed, or a random one between the two ends", () => {
  assert.equal(walkMultiplier({ speed: 0 }, () => 0), 0, "0 is standing still, not the slowest walk");
  assert.equal(walkMultiplier({ speedRandom: true, speedMin: 0, speedMax: 0 }, () => 0.5), 0);
  assert.equal(walkMultiplier({ speed: 0.25 }, () => { throw new Error("no random needed"); }), 0.25);
  const movement = { speedRandom: true, speedMin: 0.1, speedMax: 0.3 };
  assert.ok(Math.abs(walkMultiplier(movement, () => 0) - 0.1) < 1e-9);
  assert.ok(Math.abs(walkMultiplier(movement, () => 0.5) - 0.2) < 1e-9);
  assert.ok(Math.abs(walkMultiplier({ ...movement, speedMin: 0.3, speedMax: 0.1 }, () => 0) - 0.1) < 1e-9, "the ends in either order");
  assert.ok(walkMultiplier({ speedRandom: true, speedMin: 5, speedMax: 9 }, () => 0.9) <= 0.4, "never above the fastest");
});

test("a path switched to random keeps its locations but the guard wanders freely", () => {
  const points = [{ x: 1, y: 1 }, { x: 5, y: 5 }];
  assert.equal(pathKind({ points }), "route");
  assert.equal(pathKind({ points, random: true }), "none");
  assert.equal(routeMode({ points }), "path");
  assert.equal(routeMode({ points, random: true }), "random");
  assert.equal(routeMode({ points: [] }), "random");
  assert.equal(normalizePath({ points, random: true }).points.length, 2);
  assert.equal(normalizePath({ points, random: "yes" }).random, false);
});

test("the list rows: the route mode, whether there is a route to switch to, and the alert level with the next one", () => {
  const [path, none, alert] = patrolListContext([
    { id: "a", name: "A", path: { points: [{ x: 1, y: 1 }] }, awareness: "lazy" },
    { id: "b", name: "B", path: { points: [] } },
    { id: "c", name: "C", path: { points: [{ x: 1, y: 1 }], random: true }, awareness: "zealous" }
  ]);
  assert.equal(path.speedRandom, false);
  assert.deepEqual([path.mode, path.canRoute, path.alert.level, path.alert.nextLabel], ["path", true, "lazy", "SCARMARK.Patrol.Awareness.diligent"]);
  assert.deepEqual([none.mode, none.canRoute, none.alert.level], ["random", false, "diligent"]);
  assert.deepEqual([alert.mode, alert.canRoute, alert.alert.icon, alert.alert.nextLabel], ["random", true, "fa-triangle-exclamation", "SCARMARK.Patrol.Awareness.lazy"]);
});

test("the tab shows an empty second stop number while the length is fixed", () => {
  assert.equal(patrolTabContext(patrolSettingsOf({ profiles: { diligent: { stops: { minSec: 4, maxSec: null } } } }, null), "m").stops.maxSec, null);
  assert.equal(patrolTabContext(patrolSettingsOf({ profiles: { diligent: { stops: { minSec: 4, maxSec: 9 } } } }, null), "m").stops.maxSec, 9);
});

const render = (settings, path) => renderer.render("systems/scarmark/templates/actor/parts/patrol.hbs", { tab: {}, patrolTab: patrolTabContext(patrolSettingsOf(settings, null), "m"), patrolPath: patrolPathContext({ name: "T" }, normalizePath(path), "m") });

test("the tab: the route is a Random / Path switch, the locations show only on Path, the loop only with three or more, the diameter only with one", () => {
  const random = render(undefined, { points: [{ x: 1, y: 1 }], random: true });
  assert.match(random, /data-path-mode value="random" aria-pressed="true"/);
  assert.doesNotMatch(random, /data-path-add|data-path-diameter|data-path-loop/);
  const one = render(undefined, { points: [{ x: 1, y: 1 }] });
  assert.match(one, /data-path-add/);
  assert.match(one, /data-path-diameter/);
  assert.doesNotMatch(one, /data-path-loop/);
  const three = render(undefined, { points: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }] });
  assert.equal((three.match(/data-path-loop/g) ?? []).length, 3, "back and forth, circle, random");
  assert.doesNotMatch(three, /data-path-diameter/);
  assert.equal((three.match(/data-path-remove/g) ?? []).length, 3);
});

test("the tab: three copy links (path, movement, alert), no leash, the cones side by side with a reach stepper, stops only when ticked", () => {
  const html = render(undefined, { points: [{ x: 1, y: 1 }] });
  assert.match(html, /data-path-copy/);
  assert.match(html, /data-copy-section="movement"/);
  assert.match(html, /data-copy-section="alert"/);
  assert.doesNotMatch(html, /leash/);
  assert.match(html, /class="patrol-cones"/);
  assert.match(html, /data-step-for="system\.patrol\.profiles\.diligent\.active\.range"/);
  assert.match(html, /name="system\.patrol\.profiles\.diligent\.stops\.minSec"/);
  const off = render({ profiles: { diligent: { stops: { enabled: false } } } }, { points: [] });
  assert.doesNotMatch(off, /stops\.minSec/);
  assert.match(off, /name="system\.patrol\.profiles\.diligent\.stops\.enabled"/);
});

test("the tab: a random speed shows the two ends instead of the slider", () => {
  const html = render({ movement: { speedRandom: true } }, { points: [] });
  assert.match(html, /name="system\.patrol\.movement\.speedMin"/);
  assert.doesNotMatch(html, /name="system\.patrol\.movement\.speed"/);
  assert.match(render(undefined, { points: [] }), /name="system\.patrol\.movement\.speed"/);
});

test("the tab: descriptions are (i) tooltips on hover, not lines of text", () => {
  const html = render(undefined, { points: [{ x: 1, y: 1 }] });
  assert.match(html, /class="fa-solid fa-circle-info patrol-info" data-tooltip="[^"]*Patrol\.Path\.hint\.area/, "the path description");
  assert.match(html, /data-tooltip="\{SCARMARK\.Patrol\.Stops\.durationHint\}"/, "the stop length description");
  assert.doesNotMatch(html, /<p class="hint/);
});

test("effectiveSettings leaves the stored settings whole, so a style that is stored and merged again keeps every level's own fallbacks", () => {
  const stored = patrolSettingsOf({ awareness: "lazy", profiles: { lazy: { stops: { minSec: 10, maxSec: 20 }, gaze: { mode: "turns" } } } }, null);
  const frozen = structuredClone(stored);
  const walking = effectiveSettings(stored);
  assert.deepEqual(stored, frozen, "the input is not changed");
  assert.equal(walking.stops.minSec, 10);
  // What the token editor does: store the settings, switch the level, work out what the guard walks with.
  const again = patrolSettingsOf(stored, { awareness: "zealous" });
  assert.deepEqual([effectiveSettings(again).stops.minSec, effectiveSettings(again).gaze.mode], [2, "follows"], "the zealous level follows the movement-wide ones, not the lazy level's");
});

test("the list row of a token with a random speed shows its range from - to instead of a slider", () => {
  const html = renderer.render("systems/scarmark/templates/dialogs/patrol-list.hbs", { rows: patrolListContext([{ id: "a", name: "A", speedRandom: true, speedMin: 0.05, speedMax: 0.25 }, { id: "b", name: "B" }]), speedSlider: { min: 0.01, max: 0.4, step: 0.01 }, conesShown: false });
  const sliders = html.match(/<input type="range"[^>]*>/g);
  assert.equal(sliders.length, 1, "only the token with a fixed speed has a slider");
  assert.doesNotMatch(sliders[0], /disabled/);
  assert.match(html, /data-patrol-speed-min value="0.05"/);
  assert.match(html, /data-patrol-speed-max value="0.25"/);
  assert.deepEqual(patrolListContext([{ id: "c", name: "C", speedRandom: true }]).map(row => [row.speedMin, row.speedMax]), [[0.1, 0.3]], "the defaults when a row does not say");
});

test("the tab: the level being edited can differ from the one in use, the buttons say which is which, the reaction fields know their level", () => {
  const settings = patrolSettingsOf({ awareness: "lazy" }, null);
  const context = patrolTabContext(settings, "m", "zealous");
  assert.deepEqual(context.awareness.levels.map(l => [l.id, l.selected, l.current]), [["lazy", false, true], ["diligent", false, false], ["zealous", true, false]]);
  assert.equal(patrolTabContext(settings, "m", "nonsense").awareness.selected, "lazy", "an unknown level counts as the one in use");
  const html = renderer.render("systems/scarmark/templates/actor/parts/patrol.hbs", { tab: {}, patrolScope: "SCOPE", patrolTab: context });
  assert.match(html, /data-patrol-level value="zealous" aria-pressed="true"/);
  assert.match(html, /data-patrol-level value="lazy" aria-pressed="false"[^>]*title="[^"]*inUse/);
  assert.match(html, /data-patrol-use-level="zealous"/, "a link to use the level being edited");
  assert.match(html, /name="system\.patrol\.profiles\.zealous\.active\.angle"/, "the fields write the level being edited");
  assert.match(html, /data-patrol-level="zealous" data-patrol-cone="passive"/, "a reaction parameter names its level");
  assert.match(html, /data-tooltip="\{SCOPE\}"/, "the scope of the style is explained on hover");
  assert.doesNotMatch(renderer.render("systems/scarmark/templates/actor/parts/patrol.hbs", { tab: {}, patrolTab: patrolTabContext(settings, "m") }), /data-patrol-use-level/, "nothing to use while the level in use is edited");
});

test("a row of the list marks a token with a style of its own", () => {
  const [own, plain] = patrolListContext([{ id: "a", name: "A", own: true }, { id: "b", name: "B" }]);
  assert.deepEqual([own.own, plain.own], [true, false]);
  const html = renderer.render("systems/scarmark/templates/dialogs/patrol-list.hbs", { rows: [own, plain], speedSlider: { min: 0.01, max: 0.4, step: 0.01 }, conesShown: false });
  assert.equal((html.match(/pl-own/g) ?? []).length, 1);
  assert.ok((html.match(/aria-label=/g) ?? []).length >= 8, "the icon-only controls have a name for a screen reader");
});

test("a row of the list carries the colour of its route, a dot after the name only with locations", () => {
  const html = renderer.render("systems/scarmark/templates/dialogs/patrol-list.hbs", { rows: patrolListContext([{ id: "a", name: "A", path: { points: [{ x: 1, y: 1 }] } }, { id: "b", name: "B" }]), speedSlider: { min: 0.01, max: 0.4, step: 0.01 }, conesShown: false });
  assert.equal((html.match(/pl-dot/g) ?? []).length, 1, "only the token with a route has the dot");
  assert.ok(html.includes("--pl-route: #"), "the row has its colour");
});

test("the list window lists every creature of the scene in a roster with a tick each, the ticked one checked", () => {
  const html = renderer.render("systems/scarmark/templates/dialogs/patrol-list.hbs", { rows: [], roster: [{ id: "a", name: "Aa", img: "a.png", enabled: true }, { id: "b", name: "Bb", img: "b.png", enabled: false }], speedSlider: { min: 0.01, max: 0.4, step: 0.01 }, conesShown: false });
  const boxes = html.match(/<input type="checkbox" data-patrol-enable[^>]*>/g);
  assert.equal(boxes.length, 2);
  assert.match(boxes[0], /checked/);
  assert.doesNotMatch(boxes[1], /checked/);
  assert.match(html, /data-token-id="a"/);
});
