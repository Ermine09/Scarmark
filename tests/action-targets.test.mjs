// Who an action acts on (self, a creature picked next to the one who acts, the tokens in range, every token on the scene), what a consumed item may do, and the words of a message.
import "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_TRIGGER_CONSUMED, ACTION_TRIGGER_USED, ACTION_DEFAULTS } from "../module/config/index.mjs";
import { withinTiles, fillMessage, actionsFor } from "../module/rules/index.mjs";
import { actionTargets, newRun } from "../module/helpers/actions/shared.mjs";
import { messageAction } from "../module/helpers/actions/messages.mjs";

const SQUARE = 100;   // pixels per grid square
const UNITS = 5;      // scene units per square
const token = (actor, squares) => ({ actor, center: { x: squares * SQUARE, y: 0 } });
const person = (name) => ({ name, getActiveTokens: () => [] });

let hero, ana, bo;
beforeEach(() => {
  hero = person("Hero");
  ana = person("Ana");
  bo = person("Bo");
  const placeables = [token(hero, 0), token(ana, 2), token(bo, 6), token(ana, 7)];
  hero.getActiveTokens = () => [placeables[0]];
  globalThis.canvas = {
    tokens: { placeables, controlled: [placeables[1]] },
    scene: { grid: { distance: UNITS } },
    grid: { measurePath: ([from, to]) => ({ distance: (Math.abs(from.x - to.x) / SQUARE) * UNITS }) }
  };
});

const used = (extra) => ({ ...ACTION_DEFAULTS, kind: "effect", when: ACTION_TRIGGER_USED, ...extra });
const namesOf = (answer) => answer.targets.map(actor => actor.name).sort();

test("withinTiles: a distance in scene units against a number of squares", () => {
  assert.strictEqual(withinTiles(10, 5, 2), true, "exactly two squares is in range");
  assert.strictEqual(withinTiles(10.1, 5, 2), false);
  assert.strictEqual(withinTiles(0, 5, 1), true);
  assert.strictEqual(withinTiles(5, 0, 1), false, "a scene with no square size measures nothing");
});

test("targets: self is the one who acts", async () => {
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "self" }), ACTION_TRIGGER_USED, hero)), ["Hero"]);
});

/** A picker dialog (helpers/potion-dialog.mjs pickForItem): remember its rows, then click the next queued row (null closes it). */
const clicks = [];
const shown = [];
globalThis.foundry.applications.api.DialogV2.wait = async ({ content, render }) => {
  shown.push([...content.matchAll(/sm-pick-name">([^<]*)</g)].map(m => m[1]));
  let onClick;
  render(null, { element: { querySelector: () => ({ addEventListener: (_, handler) => { onClick = handler; } }) }, close: () => {} });
  const pick = clicks.shift();
  if (pick !== null && pick !== undefined) onClick({ target: { closest: () => ({ dataset: { pick: String(pick) } }) } });
  return null;
};

/** A scene for the picker: tokens with a place and a size in squares (helpers/creature-pick.mjs reads them as rules/potions.mjs nearbyCreatures does). */
function pickerScene(entries) {
  globalThis.game.user = { isGM: false };
  const placeables = entries.map(([actor, square, extra = {}]) => ({ actor, name: actor.name, w: SQUARE, h: SQUARE, visible: true, controlled: false, document: { x: square * SQUARE, y: 0, hidden: false, texture: { src: "" } }, ...extra }));
  globalThis.canvas = { tokens: { placeables, controlled: [] }, grid: { size: SQUARE } };
}
const comb = { name: "Comb", img: "comb.webp", type: "gear", system: {} };

test("targets: the picked creature is chosen from the one who acts and the creatures next to its token, not from the selected tokens", async () => {
  clicks.length = 0;
  shown.length = 0;
  [hero, ana, bo].forEach(actor => { actor.uuid = `Actor.${actor.name}`; });
  pickerScene([[hero, 0], [ana, 1], [bo, 5]]);
  clicks.push(1);
  const run = newRun(hero);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "selectedToken" }), ACTION_TRIGGER_USED, hero, { item: comb, run })), ["Ana"], "a token somebody else owns can be picked; nothing has to be selected");
  assert.deepStrictEqual(shown[0], ["Hero", "Ana"], "oneself first, then who stands next to the token; Bo is too far");
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "selectedToken" }), ACTION_TRIGGER_USED, hero, { item: comb, run })), ["Ana"], "a second action of the same run acts on the same one");
  assert.strictEqual(shown.length, 1, "and does not ask again");
});

test("targets: the picker offers oneself, and closing it acts on nobody without a warning", async () => {
  clicks.length = 0;
  shown.length = 0;
  hero.uuid = "Actor.Hero";
  pickerScene([]);
  const warnings = [];
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  clicks.push(0);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "selectedToken" }), ACTION_TRIGGER_USED, hero, { item: comb })), ["Hero"], "no token on the scene: oneself is still offered");
  clicks.push(null);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "selectedToken" }), ACTION_TRIGGER_USED, hero, { item: comb })), []);
  assert.deepStrictEqual(warnings, []);
});

test("targets: in range is every token within the number of tiles of the token of the one who acts, that one included", async () => {
  const trigger = ACTION_TRIGGER_USED;
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "range", range: 1 }), trigger, hero)), ["Hero"]);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "range", range: 3 }), trigger, hero)), ["Ana", "Hero"]);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "range", range: 6 }), trigger, hero)), ["Ana", "Bo", "Hero"]);
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "range", range: 3 }), trigger, ana)), [], "somebody with no token on the scene has no range");
});

test("targets: the scene is every token on it, each actor once", async () => {
  const answer = await actionTargets(used({ on: "scene" }), ACTION_TRIGGER_USED, hero);
  assert.strictEqual(answer.on, "scene");
  assert.deepStrictEqual(namesOf(answer), ["Ana", "Bo", "Hero"]);
});

test("targets: a consumed item always acts on its carrier, whatever the action says", async () => {
  assert.deepStrictEqual(namesOf(await actionTargets(used({ on: "scene", when: ACTION_TRIGGER_CONSUMED }), ACTION_TRIGGER_CONSUMED, hero)), ["Hero"]);
});

test("consumed: no alter action runs, the other kinds do", () => {
  const named = { effect: { effect: "e" }, remove: { effect: "e" }, test: { test: "skill:Vitality" }, message: { message: "Hi." }, injury: { injuryName: "Cut" }, table: { rollTable: "t" }, macro: { macro: "m" }, alter: { alteration: "a", targetItem: "weapon" } };
  const actions = Object.entries(named).map(([kind, fields], index) => ({ ...ACTION_DEFAULTS, id: `a${index}`, kind, when: ACTION_TRIGGER_CONSUMED, ...fields }));
  assert.deepStrictEqual(actionsFor(actions, ACTION_TRIGGER_CONSUMED).map(action => action.kind), ["effect", "remove", "test", "message", "injury", "table", "macro"]);
  assert.deepStrictEqual(actionsFor(actions.map(action => ({ ...action, when: ACTION_TRIGGER_USED })), ACTION_TRIGGER_USED).length, 8, "used still offers every kind");
});

test("fillMessage: {character} and {item} are filled in once each", () => {
  assert.strictEqual(fillMessage("  Watch out, {character}! {item} is old.  ", { character: "Mara", item: "Rusty key" }), "Watch out, Mara! Rusty key is old.");
  assert.strictEqual(fillMessage("{character} {character}", { character: "Mara" }), "Mara Mara");
  assert.strictEqual(fillMessage("{item}", { character: "{item}", item: "Sword" }), "Sword", "a name that looks like a word is not filled in again");
  assert.strictEqual(fillMessage("{character}", { character: "{item}", item: "Sword" }), "{item}");
  assert.strictEqual(fillMessage("No words.", {}), "No words.");
  assert.strictEqual(fillMessage(undefined, {}), "");
});

test("a message action names the item or container actor that has it", () => {
  const run = newRun(hero);
  const done = messageAction({ trigger: ACTION_TRIGGER_USED, run, item: { name: "Old chest" } }, { ...ACTION_DEFAULTS, kind: "message", message: "{character} opens {item}." }, hero);
  assert.strictEqual(done, "done");
  assert.deepStrictEqual(run.trace.find(entry => entry.type === "line").data, { message: "Hero opens Old chest." });
});
