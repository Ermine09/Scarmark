// Outcomes: actions that wait for the outcome of a test ("when: after a test"). The pure rules (rules/pipeline.mjs), a run with scripted dice (helpers/actions/pipeline.mjs through runActions), the one card of a run and the Actions panel. Fake items and actors only.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_TRIGGER_USED, ACTION_TRIGGER_REGION, ACTION_TRIGGER_OUTCOME, PIPELINE_MAX_DEPTH } from "../module/config/index.mjs";
import { outcomeMatches, waitingFor, chainOf, chainOrder, testsToWaitFor, actionsFromEntry } from "../module/rules/index.mjs";
import { planActionRefresh } from "../module/rules/library-sync.mjs";
import { runActions } from "../module/helpers/actions/run.mjs";
import { chainRows } from "../module/view/action-card.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";

const warnings = [];
beforeEach(() => {
  resetStubState();
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
});

// STR 10 x 5: the target of every test here is 50. 95 is a critical failure, 77 a failure, 23 a success, 20 a critical success.
const actor = { documentName: "Actor", id: "a1", name: "Mara", system: { attributes: { str: { effective: 10 } } } };
const itemWith = (actions) => ({ name: "Poppy draught", uuid: "Item.p", parent: actor, system: { actions }, effects: { get: () => undefined } });
const rollTest = (id, extra = {}) => ({ id, name: `Test ${id}`, kind: "test", test: "attribute:str", when: ACTION_TRIGGER_USED, ...extra });
const after = (id, outcomeOf, outcome, extra = {}) => ({ id, kind: "message", message: `${id} happens`, when: ACTION_TRIGGER_OUTCOME, outcomeOf, outcome, ...extra });
const card = () => {
  assert.strictEqual(stubState.chat.length, 1, "a run is one card");
  return stubState.chat[0].content;
};

test("outcomeMatches: the four levels, any success, any failure; an unknown outcome matches nothing", () => {
  assert.ok(outcomeMatches("cf", "cf"));
  assert.ok(!outcomeMatches("cf", "mf"));
  assert.ok(outcomeMatches("success", "cs") && outcomeMatches("success", "ms") && !outcomeMatches("success", "mf"));
  assert.ok(outcomeMatches("failure", "mf") && outcomeMatches("failure", "cf") && !outcomeMatches("failure", "ms"));
  assert.ok(!outcomeMatches("", "cs") && !outcomeMatches("nonsense", "cs"));
});

test("waitingFor: the switched-on actions that wait for that outcome of that test, in the order of the list", () => {
  const actions = [rollTest("t"), after("x", "t", "failure"), after("y", "t", "cf"), after("z", "t", "cs"), after("off", "t", "cf", { disabled: true }), after("w", "other", "cf")];
  assert.deepStrictEqual(waitingFor(actions, "t", "cf").map(action => action.id), ["x", "y"]);
  assert.deepStrictEqual(waitingFor(actions, "", "cf"), [], "a test without an id has nobody waiting");
});

test("chainOf: the root and depth of an action, or why it never runs (gone, not a test, a ring, too deep)", () => {
  const actions = [rollTest("t"), after("b", "t", "cf", { kind: "test", test: "attribute:str" }), after("c", "b", "ms"), after("gone", "nope", "cf"), { id: "m", kind: "message", message: "hi", when: ACTION_TRIGGER_USED }, after("nt", "m", "cf"), after("r1", "r2", "cf", { kind: "test" }), after("r2", "r1", "cf", { kind: "test" })];
  const of = (id) => chainOf(actions, actions.find(action => action.id === id));
  assert.deepStrictEqual([of("t").root.id, of("t").depth, of("t").problem], ["t", 0, ""]);
  assert.deepStrictEqual([of("c").root.id, of("c").depth, of("c").problem], ["t", 2, ""]);
  assert.strictEqual(of("gone").problem, "missing");
  assert.strictEqual(of("nt").problem, "notTest");
  assert.strictEqual(of("r1").problem, "loop");
  const deep = [rollTest("d0"), ...Array.from({ length: PIPELINE_MAX_DEPTH + 1 }, (_, i) => after(`d${i + 1}`, `d${i}`, "success", { kind: "test", test: "attribute:str" }))];
  assert.strictEqual(chainOf(deep, deep.at(-1)).problem, "deep");
  assert.strictEqual(chainOf(deep, deep.at(-2)).problem, "");
});

test("chainOrder: a test, then the actions that wait for it, indented; the ones that wait for nothing that is there come last", () => {
  const actions = [after("c", "b", "ms"), rollTest("t"), { id: "m", kind: "message", message: "hi", when: ACTION_TRIGGER_USED }, after("b", "t", "cf", { kind: "test" }), after("gone", "nope", "cf"), after("x", "t", "cs")];
  assert.deepStrictEqual(chainOrder(actions), [{ index: 1, depth: 0 }, { index: 3, depth: 1 }, { index: 0, depth: 2 }, { index: 5, depth: 1 }, { index: 2, depth: 0 }, { index: 4, depth: 0 }]);
});

test("testsToWaitFor: the tests of the list, never the action itself nor one that waits for it", () => {
  const actions = [rollTest("t"), after("b", "t", "cf", { kind: "test" }), after("c", "b", "ms", { kind: "test" }), rollTest("u"), { id: "", kind: "test" }];
  assert.deepStrictEqual(testsToWaitFor(actions, actions[1]).map(action => action.id), ["t", "u"]);
  assert.deepStrictEqual(testsToWaitFor(actions, actions[0]).map(action => action.id), ["u"]);
});

test("actionsFromEntry: a copied action that waits for a test of the entry waits for the copy of that test", () => {
  let n = 0;
  const copies = actionsFromEntry([rollTest("t"), after("x", "t", "cf"), after("y", "elsewhere", "cf")], "Poppy", () => `new${++n}`, "Compendium.x.actions.Item.e");
  assert.deepStrictEqual(copies.map(action => [action.id, action.outcomeOf ?? ""]), [["new1", ""], ["new2", "new1"], ["new3", "elsewhere"]]);
  assert.strictEqual(copies[1].sourceId, "x");
});

test("Update from library: a copy that waits for a test of its entry keeps waiting for this document's copy of that test", () => {
  const source = "Compendium.x.actions.Item.e";
  const entry = { name: "Poppy", actions: [rollTest("t"), after("x", "t", "failure")] };
  const actions = [{ ...rollTest("c1"), source, sourceId: "t" }, { ...after("c2", "c1", "cf"), source, sourceId: "x" }];
  const plan = planActionRefresh(actions, () => entry);
  assert.deepStrictEqual(plan[1].next && [plan[1].next.outcomeOf, plan[1].next.outcome], ["c1", "failure"]);
});

test("a run: the actions that wait for the outcome rolled are done right after the test, indented in the one card; the others are not", async () => {
  stubState.rolls.push(95);
  const done = await runActions(itemWith([rollTest("t"), after("cf", "t", "cf"), after("fail", "t", "failure"), after("cs", "t", "cs")]), ACTION_TRIGGER_USED);
  assert.strictEqual(done, 3);
  const content = card();
  assert.ok(content.indexOf("test-block") < content.indexOf("cf happens"), "the test comes first");
  assert.ok(content.indexOf("cf happens") < content.indexOf("fail happens"), "then the waiting actions, in the order of the list");
  assert.doesNotMatch(content, /cs happens/);
  assert.match(content, /class="sm-chained" style="--sm-depth: 1"><div class="card-line">SCARMARK\.Action\.resultMessage[^<]*cf happens/);
  assert.match(content, /data-sm-chain='/);
  assert.deepStrictEqual(warnings, []);
});

test("a chain: a test that waits for a test hands on its own outcome, one step deeper", async () => {
  stubState.rolls.push(95, 23);
  await runActions(itemWith([rollTest("t"), after("grit", "t", "cf", { kind: "test", test: "attribute:str", name: "Grit" }), after("wake", "grit", "ms"), after("sleep", "grit", "failure")]), ACTION_TRIGGER_USED);
  const content = card();
  assert.match(content, /--sm-depth: 2"><div class="card-line">[^<]*wake happens/);
  assert.doesNotMatch(content, /sleep happens/);
  const chain = JSON.parse(content.match(/data-sm-chain='([^']*)'/)[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
  assert.deepStrictEqual(chain.map(entry => [entry.name, entry.depth, entry.level ?? entry.status]), [["Test t", 0, "cf"], ["Grit", 1, "ms"], ["", 2, "done"]]);
});

test("an outcome nobody waits for only shows in the card: the roll is there, nothing else happens, and the tooltip lists the test", async () => {
  stubState.rolls.push(23);
  const done = await runActions(itemWith([rollTest("t"), after("cf", "t", "cf")]), ACTION_TRIGGER_USED);
  assert.strictEqual(done, 1);
  const content = card();
  assert.match(content, /test-block/);
  assert.doesNotMatch(content, /cf happens|sm-chained/);
  assert.match(content, /data-sm-chain/, "a rolled test gives the card its tooltip");
});

test("a run always runs its full course: an action that throws is reported and the next one still goes", async () => {
  stubState.rolls.push(95);
  const errors = [];
  const log = console.error;
  console.error = (...args) => errors.push(args);
  try {
    await runActions(itemWith([rollTest("t"), after("broken", "t", "cf", { message: { toString() { if (new Error().stack.includes("fillMessage")) throw new Error("boom"); return "x"; } } }), after("next", "t", "cf")]), ACTION_TRIGGER_USED);
  } finally {
    console.error = log;
  }
  assert.match(card(), /next happens/);
  assert.strictEqual(warnings.length, 1);
  assert.match(warnings[0], /SCARMARK\.Action\.failed/);
  assert.strictEqual(errors.length, 1);
});

test(`a chain more than ${PIPELINE_MAX_DEPTH} tests deep is cut off with a line in the card and a warning`, async () => {
  const actions = [rollTest("d0"), ...Array.from({ length: PIPELINE_MAX_DEPTH + 1 }, (_, i) => after(`d${i + 1}`, `d${i}`, "success", { kind: "test", test: "attribute:str" }))];
  stubState.rolls.push(...Array(PIPELINE_MAX_DEPTH + 1).fill(23));
  await runActions(itemWith(actions), ACTION_TRIGGER_USED);
  assert.strictEqual(stubState.rolls.length, 0, `the root and ${PIPELINE_MAX_DEPTH} tests below it were rolled, no more`);
  assert.match(card(), /SCARMARK\.Action\.chainLimit/);
  assert.match(warnings.join(" "), /SCARMARK\.Action\.chainTooDeep/);
});

test("an action that waits acts for the trigger of its test: a kind that trigger does not run is left out, with a warning", async () => {
  stubState.rolls.push(95);
  const behavior = { name: "Pit", uuid: "RegionBehavior.p", documentName: "RegionBehavior", parent: null, system: { actions: [rollTest("t", { when: ACTION_TRIGGER_REGION }), after("m", "t", "cf", { kind: "macro", macro: "Macro.x" }), after("said", "t", "cf")] } };
  await runActions(behavior, ACTION_TRIGGER_REGION, { actor });
  assert.match(card(), /said happens/);
  assert.match(warnings.join(" "), /SCARMARK\.Action\.kindNotOnTrigger/);
});

test("chainRows: the tooltip of a card, one row per action with the outcome of a test or what came of it", () => {
  const t = (key) => key;
  const rows = chainRows([{ name: "Vitality", kind: "test", status: "done", level: "cf", depth: 0 }, { name: "", kind: "effect", status: "refused", depth: 1 }, { limit: true, depth: 2 }], { t, kindLabel: (kind) => `kind:${kind}` });
  assert.deepStrictEqual(rows.map(row => [row.depth, row.name, row.detail, row.tone]), [[0, "Vitality", "SCARMARK.CombatAuto.level.cf", "danger"], [1, "kind:effect", "SCARMARK.Action.statusRefused", "dim"], [2, "SCARMARK.Action.chainLimitShort", "", "danger"]]);
});

test("the Actions panel: after a test is offered only when there is a test to wait for; a chain is listed as a tree", () => {
  const panel = (actions) => prepareActionsPanel({ documentName: "Item", _source: { system: { usable: true, actions } } });
  assert.ok(!panel([{ id: "m", kind: "message", when: "used" }]).rows[0].when.options.some(option => option.value === ACTION_TRIGGER_OUTCOME));
  const rows = panel([after("x", "t", "cf", { kind: "effect" }), rollTest("t"), after("gone", "nope", "cs")]).rows;
  assert.ok(rows.find(row => row.id === "t").when.options.every(option => option.value !== ACTION_TRIGGER_OUTCOME), "a test that nothing else could be waited for is not offered it");
  assert.deepStrictEqual(rows.map(row => [row.id, row.index, row.depth]), [["t", 1, 0], ["x", 0, 1], ["gone", 2, 0]]);
  const follower = rows[1];
  assert.ok(follower.isFollower);
  assert.strictEqual(follower.whenLabel, 'SCARMARK.Action.whenAfter{"test":"Test t","outcome":"SCARMARK.Action.outcomeCf"}');
  assert.deepStrictEqual(follower.outcomeOf.options.map(option => [option.value, option.selected]), [["t", true]]);
  assert.strictEqual(follower.showOn, true, "it acts for Used, which asks on what an effect goes");
  assert.strictEqual(rows[2].whenLabel, "SCARMARK.Action.chainMissing");
});
