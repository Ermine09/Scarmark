// Effects and actions attached to the results of a roll table: the pure list rules, what a draw turns into, the "roll table" action running it for the one who rolls, and the header button.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_DEFAULTS, ACTION_TRIGGER_USED } from "../module/config/index.mjs";
import { attachedList, attachEntry, detachAt, attachedEffectAction, asUsedActions } from "../module/rules/index.mjs";
import { attachedOf, saveAttached, attachedRunActions, attachedDocument } from "../module/helpers/table-attachments.mjs";
import { tableAction } from "../module/helpers/actions/tables.mjs";
import { newRun } from "../module/helpers/actions/shared.mjs";
import { addAttachmentsControl } from "../module/foundry/table-hooks.mjs";

const warnings = [];
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { isGM: true };
});

const effect = (uuid = "Compendium.x.e.Glow", name = "Glow") => ({ kind: "effect", uuid, name });
const entry = (uuid = "Compendium.x.a.Hex", name = "Hex") => ({ kind: "action", uuid, name });

test("attachedList: only a list of entries with a known kind and a uuid counts; anything else is nothing attached", () => {
  assert.deepStrictEqual(attachedList(undefined), []);
  assert.deepStrictEqual(attachedList("damaged"), []);
  assert.deepStrictEqual(attachedList([effect(), { kind: "macro", uuid: "m" }, { kind: "effect" }, null, { kind: "action", uuid: "u", name: 5 }]), [effect(), { kind: "action", uuid: "u", name: "5" }]);
});

test("attachEntry and detachAt: as many as wanted, the same one only once, in the order they were attached", () => {
  let list = [];
  list = attachEntry(list, effect());
  list = attachEntry(list, entry());
  list = attachEntry(list, effect("Compendium.x.e.Other", "Other"));
  assert.deepStrictEqual(list.map(item => item.name), ["Glow", "Hex", "Other"]);
  assert.strictEqual(attachEntry(list, effect()), list, "the same effect again changes nothing");
  assert.strictEqual(attachEntry(list, { kind: "nonsense", uuid: "x" }), list, "an entry of an unknown kind is not attached");
  assert.deepStrictEqual(detachAt(list, 1).map(item => item.name), ["Glow", "Other"]);
  assert.deepStrictEqual(detachAt(list, 9), list);
});

test("attachedEffectAction: an attached effect is an add-effect action on self; asUsedActions fires an entry's actions as used and keeps the ones that wait for a test", () => {
  const action = attachedEffectAction("Compendium.x.e.Glow", "Glow", "id1");
  assert.deepStrictEqual([action.kind, action.effect, action.when, action.on, action.id], ["effect", "Compendium.x.e.Glow", "used", "self", "id1"]);
  assert.strictEqual(Object.keys(action).length, Object.keys(ACTION_DEFAULTS).length, "every stored field of an action is there");
  const fired = asUsedActions([{ ...ACTION_DEFAULTS, id: "a", when: "consumed", on: "scene" }, { ...ACTION_DEFAULTS, id: "b", when: "outcome", outcomeOf: "a", outcome: "success" }]);
  assert.deepStrictEqual(fired.map(item => [item.id, item.when, item.on]), [["a", "used", "scene"], ["b", "outcome", ""]]);
});

test("attachedOf and saveAttached: the list lives in a flag of the result; an empty list removes the flag", async () => {
  const calls = [];
  const result = { flags: { scarmark: { attached: [effect()] } }, getFlag: (scope, key) => result.flags[scope]?.[key], setFlag: async (...args) => calls.push(["set", ...args]), unsetFlag: async (...args) => calls.push(["unset", ...args]) };
  assert.deepStrictEqual(attachedOf(result), [effect()]);
  assert.deepStrictEqual(attachedOf({ getFlag: () => undefined }), []);
  await saveAttached(result, [entry()]);
  await saveAttached(result, []);
  assert.deepStrictEqual(calls, [["set", "scarmark", "attached", [entry()]], ["unset", "scarmark", "attached"]]);
});

const resultWith = (...list) => ({ getFlag: () => list });

test("attachedRunActions: effects become actions on self, an entry gives its own actions fired as used, a gone entry is skipped with a warning", async () => {
  let n = 0;
  globalThis.fromUuid = async (uuid) => (uuid === "Compendium.x.a.Hex"
    ? { type: "action", name: "Hex", uuid, _source: { system: { actions: [{ ...ACTION_DEFAULTS, id: "src", kind: "message", message: "Hex!", when: "consumed" }] } }, system: {} }
    : null);
  globalThis.foundry.utils.randomID = () => `id${++n}`;
  const actions = await attachedRunActions([resultWith(effect(), entry(), entry("Compendium.x.a.Gone", "Gone"))], () => `eff${++n}`);
  assert.deepStrictEqual(actions.map(action => [action.kind, action.when, action.kind === "effect" ? action.effect : action.message]), [["effect", "used", "Compendium.x.e.Glow"], ["message", "used", "Hex!"]]);
  assert.match(warnings.join(" "), /TableAttach\.missing/);
  assert.deepStrictEqual(await attachedRunActions([{ getFlag: () => undefined }, resultWith()]), [], "nothing attached is nothing to run");
});

const mara = { documentName: "Actor", id: "mara", uuid: "Actor.mara", name: "Mara" };
const item = { documentName: "Item", name: "Potion", uuid: "Item.p", parent: mara, effects: { get: () => undefined }, getFlag: () => undefined, setFlag: async () => {}, isOwner: true, system: { actions: [] } };
const rolled = (results) => ({ uuid: "Compendium.scarmark.tables.RollTable.t1", documentName: "RollTable", name: "Side effects", draw: async () => ({ results }) });

test("the roll table action runs what is attached to the drawn result, as one nested run on the item's own terms", async () => {
  const nested = [];
  globalThis.fromUuid = async () => rolled([{ name: "Your hair glows", ...resultWith(effect()) }]);
  const run = newRun(mara);
  const done = await tableAction({ item, run, runNested: async (document, trigger) => nested.push([document, trigger]) }, { ...ACTION_DEFAULTS, id: "t", kind: "table", rollTable: "Compendium.scarmark.tables.RollTable.t1" });
  assert.strictEqual(done, "done");
  assert.strictEqual(nested.length, 1);
  const [[document, trigger]] = nested;
  assert.strictEqual(trigger, ACTION_TRIGGER_USED);
  assert.deepStrictEqual([document.name, document.parent, document.uuid, document.system.actions.map(action => action.effect)], ["Side effects", mara, "Item.p", ["Compendium.x.e.Glow"]]);
  assert.ok(run.trace.some(line => line.type === "line" && line.data?.result === "Your hair glows"), "the drawn result is still in the card");
});

test("the roll table action with nothing attached, or run inside a nested run, starts no nested run", async () => {
  let started = 0;
  const runNested = async () => { started++; };
  globalThis.fromUuid = async () => rolled([{ name: "Plain", getFlag: () => undefined }]);
  await tableAction({ item, run: newRun(mara), runNested }, { ...ACTION_DEFAULTS, id: "t", kind: "table", rollTable: "Compendium.scarmark.tables.RollTable.t1" });
  globalThis.fromUuid = async () => rolled([{ name: "Attached", ...resultWith(effect()) }]);
  await tableAction({ item, run: newRun(mara), runNested: undefined }, { ...ACTION_DEFAULTS, id: "t", kind: "table", rollTable: "Compendium.scarmark.tables.RollTable.t1" });
  assert.strictEqual(started, 0);
});

test("attachedDocument: looks like the item to a run, with the attached actions as its own", () => {
  const document = attachedDocument({ ...item, getFlag: (...args) => args.join("/") }, "Side effects", [{ id: "x" }]);
  assert.deepStrictEqual([document.getFlag("scarmark", "entryNames"), document.effects, document.system.actions], ["scarmark/entryNames", item.effects, [{ id: "x" }]]);
});

test("the header button is added to the sheet of a roll table the user may edit, and to nothing else", () => {
  const controls = [];
  addAttachmentsControl({ document: { documentName: "RollTable", isOwner: true } }, controls);
  assert.deepStrictEqual([controls.length, controls[0].label, typeof controls[0].onClick], [1, "SCARMARK.TableAttach.open", "function"]);
  addAttachmentsControl({ document: { documentName: "RollTable", isOwner: false } }, controls);
  addAttachmentsControl({ document: { documentName: "Item", isOwner: true } }, controls);
  addAttachmentsControl({}, controls);
  assert.strictEqual(controls.length, 1);
});
