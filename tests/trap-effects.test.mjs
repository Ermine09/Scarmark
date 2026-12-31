// The effects of a trap (sheets/actions/trap-effects.mjs, rules/trap-actors.mjs isTrapEffect): real effects on the trap, named by its add-effect actions, that wait there for the one caught.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { addTrapEffect, openTrapEffect, deleteTrapAction } from "../module/sheets/actions/trap-effects.mjs";
import { pickedUpItemData, isTrapEffect, planItemRefresh } from "../module/rules/index.mjs";
import { stampEffectData } from "../module/helpers/effect-library.mjs";
import { startsOnArrival } from "../module/foundry/effect-expiry.mjs";
import { FLAGS } from "../module/constants.mjs";

const PATH = "system.trap.behaviors.main.actions";
const UUID = "Compendium.scarmark.character-effects.ActiveEffect.x";
const names = (...ids) => ({ behaviors: { main: { actions: ids.map(effect => ({ kind: "effect", when: "spotMf", effect })) } } });

function trapItem(actions = []) {
  const made = [];
  let next = 0;
  const item = {
    documentName: "Item", type: "gear",
    _source: { system: { isTrap: true, trap: { behaviors: { main: { actions } } } } },
    effects: { find: (test) => made.find(test), get: (id) => made.find(effect => effect.id === id), get size() { return made.length; } },
    createEmbeddedDocuments: async (type, [data]) => { const effect = { ...data, id: `e${++next}`, sheet: { render: () => effect.id } }; made.push(effect); return [effect]; },
    deleteEmbeddedDocuments: async (type, ids) => ids.forEach(id => made.splice(made.findIndex(effect => effect.id === id), 1)),
    update: async (changes) => { item._source.system.trap.behaviors.main.actions = structuredClone(changes[PATH]); }
  };
  return item;
}
const stored = (item) => item._source.system.trap.behaviors.main.actions;
const library = () => { globalThis.fromUuid = async () => ({ name: "Glue", toObject: () => ({ _id: "lib", name: "Glue", flags: { [FLAGS.scope]: { [FLAGS.effectType]: "weapon" } } }) }); };

test("a blank effect is made on the trap for the one caught, with the action that names it", async () => {
  const item = trapItem();
  const effect = await addTrapEffect(item, PATH, "spotMf", { id: "a1" });
  assert.strictEqual(effect.transfer, false, "the carrier of the trap never gets it");
  assert.deepStrictEqual(stored(item), [{ id: "a1", kind: "effect", when: "spotMf", on: "self", effect: effect.id }]);
});

test("the same library effect on two results is one copy, about what the library says; a missing one adds nothing", async () => {
  library();
  const item = trapItem();
  const first = await addTrapEffect(item, PATH, "spotMf", { id: "a1" }, UUID);
  const second = await addTrapEffect(item, PATH, "avoidMf", { id: "a2" }, UUID);
  assert.strictEqual(first, second);
  assert.strictEqual(first.flags[FLAGS.scope][FLAGS.effectType], "weapon", "an effect about a weapon stays one");
  globalThis.fromUuid = async () => null;
  assert.strictEqual(await addTrapEffect(item, PATH, "spotCf", { id: "a3" }, "Compendium.gone"), null);
  assert.strictEqual(stored(item).length, 2);
});

test("opening an older library effect makes one copy that all its results share; deleting the last one deletes it", async () => {
  library();
  const actions = ["spotMf", "avoidMf"].map(when => ({ id: when, kind: "effect", when, effect: UUID }));
  const item = trapItem(actions);
  await openTrapEffect(item, PATH, actions[0], true);
  assert.deepStrictEqual(stored(item).map(action => action.effect), ["e1", "e1"]);
  await deleteTrapAction(item, PATH, 0);
  assert.strictEqual(item.effects.size, 1, "another result still uses it");
  await deleteTrapAction(item, PATH, 0);
  assert.strictEqual(item.effects.size, 0);
});

test("isTrapEffect: every effect of a trap actor, on an item or container only the ones its trap names", () => {
  assert.strictEqual(isTrapEffect({ id: "x", parent: { documentName: "Actor", type: "trap", system: {} } }), true);
  const sword = { documentName: "Item", type: "gear", system: { isTrap: true, trap: names("glue", UUID) } };
  assert.strictEqual(isTrapEffect({ id: "glue", parent: sword }), true);
  assert.strictEqual(isTrapEffect({ id: "sharp", parent: sword }), false);
  assert.strictEqual(isTrapEffect({ id: "x", parent: { documentName: "Actor", type: "character", system: {} } }), false);
  assert.strictEqual(isTrapEffect({ id: "x" }), false);
});

test("a trap item that comes to a character does not start the time of its trap's effect", () => {
  const parent = { documentName: "Item", type: "gear", system: { trap: names("p") }, parent: { documentName: "Actor" } };
  const flags = { [FLAGS.scope]: { [FLAGS.removeItemOnExpiry]: true } };
  assert.strictEqual(startsOnArrival({ id: "p", parent, flags }), false);
  assert.strictEqual(startsOnArrival({ id: "other", parent, flags }), true);
});

test("the copy on the one caught starts now, whatever the time of the trap's own effect", () => {
  const data = stampEffectData({ name: "Dazed", start: { time: 5, round: 3, combat: "old" }, duration: { value: 1, units: "rounds", expired: true } }, { now: 100 });
  assert.deepStrictEqual(data.start, { time: 100 });
  assert.strictEqual(data.duration.expired, false);
});

test("a picked up trap has its effects as they were on the map and keeps the item's own; a defused item loses the trap's", () => {
  const trap = names("glue", "older");
  const source = { name: "Chest", type: "gear", effects: [{ _id: "glue", v: 1 }, { _id: "older" }, { _id: "gone" }, { _id: "shine" }], system: { trap: names("glue", "older", "gone") } };
  const actor = { name: "Chest", system: { ...trap, source }, effects: [{ _id: "glue", v: 2 }] };
  assert.deepStrictEqual(pickedUpItemData(actor).effects, [{ _id: "shine" }, { _id: "glue", v: 2 }, { _id: "older" }]);
  assert.deepStrictEqual(pickedUpItemData(actor, { defused: true }).effects, [{ _id: "shine" }]);
});

test("a trap made the same as its library item names its own effects", () => {
  const parent = { type: "gear", name: "Net", system: { trap: names("lib1", "lib2") }, effects: [{ _id: "lib1", name: "Glue" }, { _id: "lib2", name: "Smoke" }] };
  const plan = planItemRefresh({ type: "gear", name: "Net", system: {} }, parent, [{ _id: "own", name: "Glue" }]);
  assert.deepStrictEqual(plan.update.system.trap.behaviors.main.actions.map(action => action.effect), ["own", "lib2"]);
  assert.deepStrictEqual(plan.effects.creates.map(effect => effect._id), ["lib2"]);
  assert.strictEqual(parent.system.trap.behaviors.main.actions[0].effect, "lib1", "the library item is not changed");
});
