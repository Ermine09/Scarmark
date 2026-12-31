/**
 * Outcomes: actions that wait for the outcome of a test ("when: after a test", config/actions.mjs ACTION_TRIGGER_OUTCOME). Pure: which actions wait for an outcome, where an action sits in its chain (the test of the trigger it hangs from, how deep), and the order the Actions panel lists a chain in. The run itself is helpers/actions/pipeline.mjs.
 *
 * An action has one "when", so it waits for one test: following `outcomeOf` from any action leads either to an action of a real trigger (the root of its chain) or to a test that is gone, or round a ring of actions that wait for each other. A ring has no root, so nothing ever starts it: it cannot run in a loop, it only never runs (`problem` "loop", which the panel shows).
 */
import { ACTION_TRIGGER_OUTCOME, ACTION_OUTCOMES, PIPELINE_MAX_DEPTH } from "../config/index.mjs";
import { isTestAction } from "./actions.mjs";

/** Whether an action waits for the outcome of a test (its "when" is "after a test"). */
export const isFollower = (action) => action?.when === ACTION_TRIGGER_OUTCOME;

/** Whether `level` ("cs", "ms", "mf", "cf") is the outcome `outcome` (a key of ACTION_OUTCOMES) waits for. */
export const outcomeMatches = (outcome, level) => ACTION_OUTCOMES[outcome]?.levels.includes(level) ?? false;

/**
 * The actions that wait for outcome `level` of the test with id `testId`: switched on, in the order of the list (finished or not; the runner warns about the unfinished ones).
 *
 * @param {object[]|undefined} actions the actions of the document
 * @param {string} testId the id of the test that was rolled
 * @param {string} level its outcome level
 */
export const waitingFor = (actions, testId, level) => (testId ? (actions ?? []).filter(action => !action.disabled && isFollower(action) && action.outcomeOf === testId && outcomeMatches(action.outcome, level)) : []);

/**
 * Where an action sits in its chain: the action of a real trigger it hangs from (`root`, the action itself when it waits for nothing), how many tests deep it is (`depth`, 0 for the root) and what is wrong, if anything (`problem`): "missing" (it waits for an action that is gone), "notTest" (it waits for an action that is not a test), "loop" (it is in, or hangs from, a ring of actions that wait for each other: it never runs), "deep" (more than PIPELINE_MAX_DEPTH tests deep: it is left out), or "".
 *
 * @param {object[]|undefined} actions the actions of the document
 * @param {object} action one of them
 * @returns {{root: object|null, depth: number, problem: string}}
 */
export function chainOf(actions, action) {
  const list = actions ?? [];
  const seen = new Set([action]);
  let current = action;
  let depth = 0;
  while (isFollower(current)) {
    const test = current.outcomeOf ? list.find(other => other.id === current.outcomeOf) : null;
    if (!test) return { root: null, depth, problem: "missing" };
    if (!isTestAction(test)) return { root: null, depth, problem: "notTest" };
    if (seen.has(test)) return { root: null, depth, problem: "loop" };
    seen.add(test);
    current = test;
    depth++;
  }
  return { root: current, depth, problem: depth > PIPELINE_MAX_DEPTH ? "deep" : "" };
}

/**
 * The order the Actions panel lists the actions in, so a chain reads as a tree: each action of a real trigger in the order of the list, and after a test the actions that wait for it (any outcome, in the order of the list), indented one step deeper, and so on. Actions that wait for something that is not there (gone, not a test, a ring) come last, not indented.
 *
 * @param {object[]|undefined} actions the actions of the document
 * @returns {{index: number, depth: number}[]} one entry per action: its index in the stored list and its depth
 */
export function chainOrder(actions) {
  const list = actions ?? [];
  const placed = new Set();
  const out = [];
  const place = (index, depth) => {
    placed.add(index);
    out.push({ index, depth });
    const action = list[index];
    if (!isTestAction(action) || !action.id) return;
    list.forEach((other, next) => {
      if (!placed.has(next) && isFollower(other) && other.outcomeOf === action.id) place(next, depth + 1);
    });
  };
  list.forEach((action, index) => {
    if (!placed.has(index) && !isFollower(action)) place(index, 0);
  });
  list.forEach((action, index) => {
    if (!placed.has(index)) {
      placed.add(index);
      out.push({ index, depth: 0 });
    }
  });
  return out;
}

/**
 * The tests an action can wait for: the test actions of the same document that have an id, except the action itself and the actions that wait for it (directly or further down), so a choice can never close a ring.
 *
 * @param {object[]|undefined} actions the actions of the document
 * @param {object} action the action being edited
 * @returns {object[]} the tests, in the order of the list
 */
export function testsToWaitFor(actions, action) {
  const list = actions ?? [];
  const below = new Set([action.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const other of list) {
      if (isFollower(other) && below.has(other.outcomeOf) && other.id && !below.has(other.id)) {
        below.add(other.id);
        grew = true;
      }
    }
  }
  return list.filter(other => isTestAction(other) && other.id && !below.has(other.id));
}
