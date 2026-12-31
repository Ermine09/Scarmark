// The "apply injury" action (helpers/actions/injury.mjs): it puts an Injury item with the configured Wound Level on the target through the same creation as the combat Add Wound button, says who suffers what in the card of the run, checks the Condition aftermath after that card, and respects ownership. Fake actors and items only.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ACTION_TRIGGERS, ACTION_KIND_INJURY, ACTION_DEFAULTS } from "../module/config/index.mjs";
import { injuryDataOf, asksTarget, isInjuryAction, unfinishedActions } from "../module/rules/index.mjs";
import { injuryDetails } from "../module/view/action-card.mjs";
import { runActions } from "../module/helpers/actions/run.mjs";
import { createInjury } from "../module/helpers/combat/wounds.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";

const warnings = [];
const savedCanvas = globalThis.canvas;
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { isGM: false };
});
afterEach(() => { globalThis.canvas = savedCanvas; });

/** An actor that records the items created on it. */
const actorNamed = (name, { owner = true, condition = { value: 20, pct: 100 } } = {}) => {
  const created = [];
  return { documentName: "Actor", id: name, uuid: `Actor.${name}`, name, type: "character", isOwner: owner, system: { condition }, statuses: new Set(), created, toggleStatusEffect: async () => {}, createEmbeddedDocuments: async (type, data) => { created.push(...data); return data; } };
};
const mara = () => actorNamed("Mara");
const itemWith = (actions, parent) => ({ name: "Caltrops", uuid: "Item.c", parent, system: { actions }, effects: { get: () => undefined }, getFlag: () => undefined, setFlag: async () => {} });
const action = (fields = {}) => ({ ...ACTION_DEFAULTS, id: "a1", kind: ACTION_KIND_INJURY, when: "used", injuryName: "Broken left arm", woundLevel: 3, ...fields });

test("injuryDataOf: the injury of an action as the Injury item's data; the level is a whole number kept between 1 and 5, the vital state is none, out or dying", () => {
  assert.deepStrictEqual(injuryDataOf(action({ heavyBleeding: true, vital: "out", injuryNotes: " from a trap " })), { name: "Broken left arm", woundLevel: 3, heavyBleeding: true, vital: "out", notes: "from a trap" });
  assert.strictEqual(injuryDataOf(action({ woundLevel: 9 })).woundLevel, 5);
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

test("the action puts the injury on the character who uses the item, with Mend Rate left at 0", async () => {
  const actor = mara();
  assert.strictEqual(await runActions(itemWith([action({ heavyBleeding: true, vital: "out", injuryNotes: "Failed DEX test." })], actor), "used"), 1);
  assert.strictEqual(actor.created.length, 1);
  assert.deepStrictEqual(actor.created[0], { name: "Broken left arm", type: "injury", system: { woundLevel: 3, heavyBleeding: true, vital: "out", notes: "Failed DEX test." } });
  assert.ok(!("mend" in actor.created[0].system), "the Mend Rate is the model's 0 (MRN)");
});

test("the card says who suffers what: Wound Level, severity, Heavy Bleeding and the vital state, in the card of the run", async () => {
  const actor = mara();
  await runActions(itemWith([action({ heavyBleeding: true, vital: "dying" })], actor), "used");
  assert.strictEqual(stubState.chat.length, 1, "one card, no extra message per injury");
  assert.match(stubState.chat[0].content, /resultInjured/);
  const t = (key) => key;
  assert.deepStrictEqual(injuryDetails({ woundLevel: 3, heavyBleeding: true, vital: "dying" }, t), { level: 3, severity: "SCARMARK.Injury.severitySevere", extras: ", SCARMARK.Injury.heavyBleeding, SCARMARK.Injury.vitalDying" });
  assert.deepStrictEqual(injuryDetails({ woundLevel: 1 }, t), { level: 1, severity: "SCARMARK.Injury.severityLight", extras: "" });
});

test("a character left at Condition 0 gets its aftermath card AFTER the card of the run", async () => {
  const actor = actorNamed("Mara", { condition: { value: 0, pct: 0 } });
  await runActions(itemWith([action()], actor), "used");
  assert.strictEqual(stubState.chat.length, 2);
  assert.match(stubState.chat[0].content, /resultInjured/, "the card of the run first");
  assert.match(stubState.chat[1].content, /conditionOutPc/, "then what the Condition means");
});

test("a target the user does not own is reported and left alone", async () => {
  const stranger = actorNamed("Brom", { owner: false });
  globalThis.canvas = { tokens: { controlled: [{ actor: stranger }] } };
  const gear = { ...itemWith([action({ on: "selectedToken" })], mara()), system: { usable: true, actions: [action({ on: "selectedToken" })] } };
  assert.strictEqual(await runActions(gear, "used"), 0);
  assert.deepStrictEqual(stranger.created, []);
  assert.match(warnings.join(" "), /noPermissionInjury/);
});

test("used asks who is injured, so the action can injure a selected token; consumed, inspected and the region always injure the one who acts", () => {
  assert.strictEqual(asksTarget("used", action()), true);
  for (const trigger of ["consumed", "inspected", "region"]) assert.strictEqual(asksTarget(trigger, action()), false, trigger);
  assert.strictEqual(isInjuryAction(action()), true);
});

test("the injury action is offered by used, consumed, inspected and the region, and not by owned or a weapon's hit", () => {
  const offering = Object.entries(ACTION_TRIGGERS).filter(([, trigger]) => !trigger.chained).filter(([, trigger]) => !trigger.kinds || trigger.kinds.includes(ACTION_KIND_INJURY)).map(([name]) => name);
  assert.deepStrictEqual(offering.sort(), ["consumed", "inspected", "region", "used"]);
});

test("createInjury makes the Injury item, the same for the Add Wound button and the action", async () => {
  const actor = mara();
  const injury = await createInjury(actor, { name: "Light Cut", woundLevel: 1 });
  assert.deepStrictEqual(injury, { name: "Light Cut", type: "injury", system: { woundLevel: 1, heavyBleeding: false, vital: "", notes: "" } });
});

test("the Actions panel gives an injury row its fields: the level with its severity, Heavy Bleeding, the vital state and the notes", () => {
  const row = prepareActionsPanel({ documentName: "Item", type: "gear", _source: { system: { usable: true, actions: [action({ heavyBleeding: true, vital: "out", injuryNotes: "n" })] } } }).rows[0];
  assert.strictEqual(row.isInjury, true);
  assert.strictEqual(row.isEffect, false);
  assert.deepStrictEqual(row.injury.woundLevel.options.map(option => [option.value, option.selected]), [["1", false], ["2", false], ["3", true], ["4", false], ["5", false]]);
  assert.deepStrictEqual(row.injury.vital.options.map(option => [option.value, option.selected]), [["", false], ["out", true], ["dying", false]]);
  assert.deepStrictEqual([row.injury.name.value, row.injury.heavyBleeding.checked, row.injury.notes.value, row.showOn], ["Broken left arm", true, "n", true]);
});
