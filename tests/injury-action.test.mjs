// The "apply injury" action (helpers/actions/injury.mjs): it puts an Injury item with the configured Wound Level on the target through the same creation as the combat Add Wound button, says who suffers what in the card of the run, checks the Condition aftermath after that card, and respects ownership. Fake actors and items only.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ACTION_TRIGGERS, ACTION_KIND_INJURY, ACTION_DEFAULTS } from "../module/config/index.mjs";
import { injuryDataOf, splitActionPlace, resolveInjurySide, randomPlace, injuryPlaces, asksTarget, isInjuryAction, unfinishedActions } from "../module/rules/index.mjs";
import { injuryDetails, woundLine, severityWord } from "../module/view/action-card.mjs";
import { runActions } from "../module/helpers/actions/run.mjs";
import { createInjury } from "../module/helpers/combat/wounds.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";

const warnings = [];
const savedCanvas = globalThis.canvas;
const afterTest = [];
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { isGM: false };
});
afterEach(() => { globalThis.canvas = savedCanvas; for (const restore of afterTest.splice(0)) restore(); });

/** An actor that records the items created on it. */
const actorNamed = (name, { owner = true, condition = { value: 20, pct: 100 } } = {}) => {
  const created = [];
  return { documentName: "Actor", id: name, uuid: `Actor.${name}`, name, type: "character", isOwner: owner, system: { condition }, statuses: new Set(), created, toggleStatusEffect: async () => {}, createEmbeddedDocuments: async (type, data) => { created.push(...data); return data; } };
};
const mara = () => actorNamed("Mara");
const itemWith = (actions, parent) => ({ name: "Caltrops", uuid: "Item.c", parent, system: { actions }, effects: { get: () => undefined }, getFlag: () => undefined, setFlag: async () => {} });
const action = (fields = {}) => ({ ...ACTION_DEFAULTS, id: "a1", kind: ACTION_KIND_INJURY, when: "used", injuryName: "Broken left arm", woundLevel: 3, ...fields });

test("injuryDataOf: the injury of an action as the Injury item's data; the level is a whole number kept between 1 and 6, the vital state is one of the vital states", () => {
  assert.deepStrictEqual(injuryDataOf(action({ heavyBleeding: true, vital: "out", injuryNotes: " from a trap " })), { name: "Broken left arm", woundLevel: 3, heavyBleeding: true, vital: "out", aspect: "", notes: "from a trap", bodyPart: "", side: "" });
  assert.strictEqual(injuryDataOf(action({ woundLevel: 9 })).woundLevel, 6);
  assert.strictEqual(injuryDataOf(action({ injuryCause: "poison" })).aspect, "poison", "the kind of injury goes on the wound, so a potion for poisoned wounds fits it");
  assert.strictEqual(injuryDataOf(action({ injuryCause: "lava" })).aspect, "", "an unknown kind is none");
  assert.strictEqual(injuryDataOf(action({ woundLevel: 0 })).woundLevel, 1);
  assert.strictEqual(injuryDataOf(action({ woundLevel: "2.6" })).woundLevel, 3);
  assert.strictEqual(injuryDataOf(action({ woundLevel: "x" })).woundLevel, 1);
  assert.strictEqual(injuryDataOf(action({ vital: "banana" })).vital, "");
  assert.strictEqual(injuryDataOf(action({ heavyBleeding: "yes" })).heavyBleeding, false, "only a ticked box counts");
});

test("an injury action with no name is unfinished and does nothing", async () => {
  const blank = action({ injuryName: "  " });
  assert.strictEqual(unfinishedActions([blank], "used").length, 1);
  const actor = mara();
  assert.strictEqual(await runActions(itemWith([blank], actor), "used"), 0);
  assert.deepStrictEqual(actor.created, []);
});

test("the action puts the injury on the character who uses the item, a wound of no particular kind", async () => {
  const actor = mara();
  assert.strictEqual(await runActions(itemWith([action({ heavyBleeding: true, vital: "out", injuryNotes: "Failed DEX test." })], actor), "used"), 1);
  assert.strictEqual(actor.created.length, 1);
  assert.deepStrictEqual(actor.created[0], { name: "Broken left arm", type: "injury", system: { woundLevel: 3, heavyBleeding: true, vital: "out", notes: "SCARMARK.InjuryNote.causedBy{\"name\":\"Mara\"} - Failed DEX test.", aspect: "", bodyPart: "", side: "", severed: false } });
});

test("the card says who suffers what: Wound Level, severity, Heavy Bleeding and the vital state, in the card of the run", async () => {
  const actor = mara();
  await runActions(itemWith([action({ heavyBleeding: true, vital: "dying" })], actor), "used");
  assert.strictEqual(stubState.chat.length, 1, "one card, no extra message per injury");
  assert.match(stubState.chat[0].content, /resultInjured/);
  const t = (key) => key;
  assert.deepStrictEqual(injuryDetails({ woundLevel: 3, heavyBleeding: true, vital: "dying" }, t), { level: 3, severity: "SCARMARK.Injury.severityModerate", extras: ", SCARMARK.Injury.heavyBleeding, SCARMARK.Injury.vitalDying" });
  assert.deepStrictEqual(injuryDetails({ woundLevel: 1 }, t), { level: 1, severity: "SCARMARK.Injury.severitySuperficial", extras: "" });
});

test("a character left at Condition 0 gets its aftermath card AFTER the card of the run", async () => {
  const actor = actorNamed("Mara", { condition: { value: 0, pct: 0 } });
  await runActions(itemWith([action()], actor), "used");
  assert.strictEqual(stubState.chat.length, 2);
  assert.match(stubState.chat[0].content, /resultInjured/, "the card of the run first");
  assert.match(stubState.chat[1].content, /conditionOutPc/, "then what the Condition means");
});

test("a target the user does not own, picked next to the one who acts, is reported and left alone", async () => {
  const owner = mara();
  const stranger = actorNamed("Brom", { owner: false });
  const token = (actor, square) => ({ actor, name: actor.name, w: 100, h: 100, visible: true, controlled: false, document: { x: square * 100, y: 0, hidden: false, texture: { src: "" } } });
  globalThis.canvas = { tokens: { placeables: [token(owner, 0), token(stranger, 1)], controlled: [] }, grid: { size: 100 } };
  // The picker (helpers/creature-pick.mjs): its second row, the stranger next to Mara.
  const { DialogV2 } = globalThis.foundry.applications.api;
  const savedWait = DialogV2.wait;
  DialogV2.wait = async ({ render }) => {
    render(null, { element: { querySelector: () => ({ addEventListener: (_, handler) => handler({ target: { closest: () => ({ dataset: { pick: "1" } }) } }) }) }, close: () => {} });
    return null;
  };
  const gear = { ...itemWith([action({ on: "selectedToken" })], owner), system: { usable: true, actions: [action({ on: "selectedToken" })] } };
  try {
    assert.strictEqual(await runActions(gear, "used"), 0);
  } finally {
    DialogV2.wait = savedWait;
  }
  assert.deepStrictEqual(stranger.created, []);
  assert.match(warnings.join(" "), /noPermissionInjury/);
});

test("used asks who is injured, so the action can injure a selected token; consumed, inspected and the region always injure the one who acts", () => {
  assert.strictEqual(asksTarget("used", action()), true);
  for (const trigger of ["consumed", "inspected", "region"]) assert.strictEqual(asksTarget(trigger, action()), false, trigger);
  assert.strictEqual(isInjuryAction(action()), true);
});

test("the injury action is offered by used, consumed, inspected, taken, the region and a behavior of a trap actor, and not by owned, placed or a weapon's hit", () => {
  const offering = Object.entries(ACTION_TRIGGERS).filter(([, trigger]) => !trigger.chained && !trigger.retired).filter(([, trigger]) => !trigger.kinds || trigger.kinds.includes(ACTION_KIND_INJURY)).map(([name]) => name);
  assert.deepStrictEqual(offering.sort(), ["avoidCf", "avoidCs", "avoidMf", "avoidMs", "consumed", "destroyed", "disarmCf", "disarmCs", "disarmMf", "disarmMs", "inspected", "region", "spotCf", "spotCs", "spotMf", "spotMs", "taken", "used"]);
});

test("createInjury makes the Injury item, the same for the Add Wound button and the action", async () => {
  const actor = mara();
  const injury = await createInjury(actor, { name: "Light Cut", woundLevel: 1 });
  assert.deepStrictEqual(injury, { name: "Light Cut", type: "injury", system: { woundLevel: 1, heavyBleeding: false, vital: "", notes: "", aspect: "", bodyPart: "", side: "", severed: false } });
});

test("the Actions panel gives an injury row its fields: the level with its severity, Heavy Bleeding, the vital state and the notes", () => {
  const row = prepareActionsPanel({ documentName: "Item", type: "gear", _source: { system: { usable: true, actions: [action({ heavyBleeding: true, vital: "out", injuryNotes: "n" })] } } }).rows[0];
  assert.strictEqual(row.isInjury, true);
  assert.strictEqual(row.isEffect, false);
  assert.deepStrictEqual(row.injury.woundLevel.options.map(option => [option.value, option.selected]), [["1", false], ["2", false], ["3", true], ["4", false], ["5", false], ["6", false]]);
  assert.deepStrictEqual(row.injury.vital.options.map(option => [option.value, option.selected]), [["", false], ["out", true], ["dying", false], ["dead", false]]);
  assert.deepStrictEqual([row.injury.name.value, row.injury.heavyBleeding.checked, row.injury.notes.value, row.showOn], ["Broken left arm", true, "n", true]);
});

test("woundLine: the severity is in brackets unless the name already says it", () => {
  const t = key => key.replace("SCARMARK.Injury.severity", "").replace("SCARMARK.Combat.wl", "WL");
  assert.strictEqual(severityWord(4, t), "Severe");
  assert.strictEqual(woundLine({ name: "Modřina: Pravá paže", woundLevel: 1 }, t), "<b>Modřina: Pravá paže</b> (superficial) &middot; WL 1");
  assert.strictEqual(woundLine({ name: "Těžká sečná rána: Hlava", woundLevel: 4, heavyBleeding: true }, t, { severityInName: true }), "<b>Těžká sečná rána: Hlava</b> &middot; WL 4 &middot; 🩸");
});

test("splitActionPlace: the place of an action is a location type and the side asked for; an unknown place is none, a side on a type without sides is dropped", () => {
  assert.deepStrictEqual(splitActionPlace("shin:right"), { bodyPart: "shin", side: "right" });
  assert.deepStrictEqual(splitActionPlace("shin:random"), { bodyPart: "shin", side: "random" });
  assert.deepStrictEqual(splitActionPlace("hand:same"), { bodyPart: "hand", side: "same" });
  assert.deepStrictEqual(splitActionPlace("shin:"), { bodyPart: "shin", side: "" });
  assert.deepStrictEqual(splitActionPlace("shin"), { bodyPart: "shin", side: "" });
  assert.deepStrictEqual(splitActionPlace("head:random"), { bodyPart: "head", side: "" }, "a head has no sides");
  assert.deepStrictEqual(splitActionPlace("foot:left"), { bodyPart: "shin", side: "left" }, "an old key is mapped");
  assert.deepStrictEqual(splitActionPlace("tail-of-a-dragon:left"), { bodyPart: "", side: "" });
  assert.deepStrictEqual(splitActionPlace(""), { bodyPart: "", side: "" });
  assert.deepStrictEqual(splitActionPlace(undefined), { bodyPart: "", side: "" });
  assert.deepStrictEqual(splitActionPlace("shin:up"), { bodyPart: "shin", side: "" }, "a side that is not one is none");
});

test("injuryDataOf: the place of the action goes on the wound as its location and side", () => {
  const wound = injuryDataOf(action({ injuryPlace: "shin:random", injuryCause: "piercing" }));
  assert.strictEqual(wound.bodyPart, "shin");
  assert.strictEqual(wound.side, "random");
  assert.strictEqual(injuryDataOf(action({})).bodyPart, "", "an action without a place makes a wound without one (old actions)");
});

test("resolveInjurySide: a real side stays, random is drawn, same follows the last injury of the run, nothing is no side", () => {
  assert.strictEqual(resolveInjurySide("left", 0.9), "left");
  assert.strictEqual(resolveInjurySide("right", 0.1), "right");
  assert.strictEqual(resolveInjurySide("random", 0.1), "left");
  assert.strictEqual(resolveInjurySide("random", 0.7), "right");
  assert.strictEqual(resolveInjurySide("same", 0.1, "right"), "right", "the side of the last injury wins over the draw");
  assert.strictEqual(resolveInjurySide("same", 0.1), "left", "with nothing before it, same is drawn");
  assert.strictEqual(resolveInjurySide("same", 0.9, ""), "right");
  assert.strictEqual(resolveInjurySide("", 0.1, "right"), "");
  assert.strictEqual(resolveInjurySide("up", 0.1), "");
});

test("the action puts the wound where it says: the kind and the location on the Injury item, a fixed side as it is", async () => {
  const actor = mara();
  await runActions(itemWith([action({ injuryName: "Nail through the foot", injuryCause: "piercing", injuryPlace: "shin:left" })], actor), "used");
  assert.deepStrictEqual([actor.created[0].system.aspect, actor.created[0].system.bodyPart, actor.created[0].system.side], ["piercing", "shin", "left"]);
});

test("a random side is drawn when the wound is made, and the same side follows the last wound of the run on the same character", async () => {
  const actor = mara();
  const draws = [0.9, 0.1];
  const savedRandom = Math.random;
  Math.random = () => draws.shift() ?? 0.5;
  try {
    await runActions(itemWith([action({ injuryName: "Crushed leg", injuryPlace: "shin:random" }), action({ id: "a2", injuryName: "Crushed joint", injuryPlace: "shin:same" })], actor), "used");
  } finally { Math.random = savedRandom; }
  assert.deepStrictEqual(actor.created.map(item => [item.name, item.system.bodyPart, item.system.side]), [["Crushed leg", "shin", "right"], ["Crushed joint", "shin", "right"]], "the second wound is on the side the first drew, not on its own draw");
});

test("a place on a part without sides makes a wound with no side, and an action with no place makes one with no location", async () => {
  const actor = mara();
  await runActions(itemWith([action({ injuryName: "Blow to the head", injuryPlace: "head:random" }), action({ id: "a2", injuryName: "Plain wound" })], actor), "used");
  assert.deepStrictEqual(actor.created.map(item => [item.system.bodyPart, item.system.side]), [["head", ""], ["", ""]]);
});

test("the Actions panel offers the places of the body to an injury row, with a random side and the same side for every limb, and keeps the one that is stored", () => {
  const options = (place) => prepareActionsPanel({ documentName: "Item", type: "gear", _source: { system: { usable: true, actions: [action({ injuryPlace: place })] } } }).rows[0].injury.place.groups.flatMap(group => group.options);
  const values = options("").map(option => option.value);
  assert.strictEqual(values[0], "", "none comes first");
  for (const value of ["head:", "shin:left", "shin:right", "shin:random", "shin:same", "hand:random"]) assert.ok(values.includes(value), value);
  assert.ok(!values.includes("head:random"), "a head has no sides to draw");
  assert.deepStrictEqual(options("shin:random").filter(option => option.selected).map(option => option.value), ["shin:random"]);
  assert.deepStrictEqual(options("").filter(option => option.selected).map(option => option.value), [""]);
  assert.ok(options("tail-of-a-dragon:left").some(option => option.value === "tail-of-a-dragon:left" && option.selected), "a stored place the list does not hold stays");
});

test("splitActionPlace: \"random\" alone is any place of the body", () => {
  assert.deepStrictEqual(splitActionPlace("random"), { bodyPart: "random", side: "" });
  assert.strictEqual(injuryDataOf(action({ injuryPlace: "random" })).bodyPart, "random");
});

test("randomPlace: one of the hit locations of the body with equal chances, its own side; with none, any place a wound can be on", () => {
  const locations = [{ name: "Head", system: { locationType: "head", side: "" } }, { name: "Left shin", system: { locationType: "shin", side: "left" } }, { name: "Right hand", system: { locationType: "hand", side: "right" } }];
  assert.deepStrictEqual(randomPlace(locations, 0), { bodyPart: "head", side: "" });
  assert.deepStrictEqual(randomPlace(locations, 0.5), { bodyPart: "shin", side: "left" });
  assert.deepStrictEqual(randomPlace(locations, 0.99), { bodyPart: "hand", side: "right" });
  assert.deepStrictEqual(randomPlace(locations, 1), { bodyPart: "hand", side: "right" }, "a draw of exactly 1 stays inside the list");
  const none = randomPlace([], 0.5);
  assert.ok(none.bodyPart, "a body with no hit locations still gets a place");
  assert.deepStrictEqual(randomPlace(undefined, 0), randomPlace([], 0));
});

test("an action that hurts any place of the body puts the wound on one of the hit locations of the one hurt", async () => {
  const actor = mara();
  actor.items = [{ type: "armorLocation", name: "Head", system: { locationType: "head", side: "" } }, { type: "armorLocation", name: "Right arm", system: { locationType: "arm", side: "right" } }, { type: "gear", name: "Rope", system: {} }];
  const savedRandom = Math.random;
  Math.random = () => 0.9;
  try { await runActions(itemWith([action({ injuryName: "Impaled", injuryCause: "piercing", injuryPlace: "random" })], actor), "used"); } finally { Math.random = savedRandom; }
  assert.deepStrictEqual([actor.created[0].system.bodyPart, actor.created[0].system.side], ["arm", "right"], "the gear item is not a place of the body");
});

test("the Actions panel offers any place of the body, right after none", () => {
  const options = prepareActionsPanel({ documentName: "Item", type: "gear", _source: { system: { usable: true, actions: [action({ injuryPlace: "random" })] } } }).rows[0].injury.place.groups.flatMap(group => group.options);
  assert.deepStrictEqual(options.slice(0, 2).map(option => [option.value, option.selected]), [["", false], ["random", true]]);
});

test("injuryPlaces: both sides are two places, a zone and the torso are drawn by the weights of a combat hit", () => {
  const from = (value, random = () => 0, items = [], previous) => injuryPlaces(splitActionPlace(value), items, random, previous);
  assert.deepStrictEqual(from("shoulder:both"), [{ bodyPart: "shoulder", side: "left" }, { bodyPart: "shoulder", side: "right" }]);
  assert.deepStrictEqual(from("torso:"), [{ bodyPart: "chest", side: "" }]);
  assert.deepStrictEqual(from("torso:", () => 0.99), [{ bodyPart: "belly", side: "" }]);
  assert.strictEqual(from("zone:high")[0].bodyPart, "head");
  assert.strictEqual(from("zone:low", () => 0.999)[0].bodyPart, "shin");
  assert.ok(!["head", "neck", "shoulder", "arm", "hand"].includes(from("zone:low")[0].bodyPart), "the low zone never hits an upper location");
  const chestOnly = [{ system: { locationType: "chest", aim: { high: 1, medium: 1, low: 1 } } }];
  assert.deepStrictEqual(from("zone:low", () => 0.5, chestOnly), [{ bodyPart: "chest", side: "" }], "the hit locations of the one hurt are what can be hit");
  assert.deepStrictEqual(from("zone:sideways"), [{ bodyPart: "", side: "" }]);
  assert.deepStrictEqual(from("shin:same", () => 0, [], "right"), [{ bodyPart: "shin", side: "right" }]);
});

test("a poison or disease has no place and may be Wound Level 0; the other fields of an injury are carried when they fit its kind", () => {
  const poison = injuryDataOf(action({ injuryCause: "poison", injuryPlace: "arm:both", woundLevel: 0, healMode: "special", healCondition: "antidote", arrowhead: true }));
  assert.deepStrictEqual([poison.bodyPart, poison.side, poison.woundLevel, poison.healMode, poison.healCondition, poison.arrowhead], ["", "", 0, "special", "antidote", undefined]);
  const disease = injuryDataOf(action({ injuryCause: "disease", symptoms: " cough ", contagion: "air", healDays: "12" }));
  assert.deepStrictEqual([disease.symptoms, disease.contagion, disease.healDays], ["cough", "air", 12]);
  assert.strictEqual(injuryDataOf(action({ healDays: "soon" })).healDays, undefined);
});

test("an injury on both shoulders makes two injuries, named after their sides", async () => {
  const actor = mara();
  const has = globalThis.game.i18n.has;
  globalThis.game.i18n.has = () => true;
  afterTest.push(() => { globalThis.game.i18n.has = has; });
  await runActions(itemWith([action({ injuryName: "Cut", injuryCause: "edged", injuryPlace: "shoulder:both", healDays: "3" })], actor), "used");
  assert.deepStrictEqual(actor.created.map(item => [item.system.bodyPart, item.system.side, item.system.healDays]), [["shoulder", "left", 3], ["shoulder", "right", 3]]);
  assert.notStrictEqual(actor.created[0].name, actor.created[1].name);
});

test("the torso of a creature is its own chest or belly; no heal days and a healing by effect mean the days of the level", () => {
  const horse = [{ system: { locationType: "creatureBelly", aim: { high: 1, medium: 1, low: 1 } } }, { system: { locationType: "creatureHead", aim: { high: 1, medium: 1, low: 1 } } }];
  assert.deepStrictEqual(injuryPlaces(splitActionPlace("torso:"), horse, () => 0.9), [{ bodyPart: "creatureBelly", side: "" }]);
  const wound = injuryDataOf(action({ healDays: "0", healMode: "effect" }));
  assert.deepStrictEqual([wound.healDays, wound.healMode], [undefined, undefined]);
});
