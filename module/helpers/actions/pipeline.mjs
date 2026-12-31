/**
 * The executor of Outcomes: the actions that wait for the outcome of a test ("when: after a test", rules/pipeline.mjs) are done right after the test is rolled, in the order of the list, as part of the same run and the same card. They act for the trigger that set the test off (its verb, who it asks for, the kinds it runs); a test among them hands on its own outcome, and so on, at most PIPELINE_MAX_DEPTH deep. A run always runs its full course: an action that is refused or that throws is noted in the trace (helpers/actions/shared.mjs runOne) and the next one goes on. A macro that waits runs after the card, like every macro of a run (runLaterMacros).
 */
import { ACTION_TRIGGERS, ACTION_KINDS, PIPELINE_MAX_DEPTH } from "../../config/index.mjs";
import { waitingFor, isFinishedAction, isMacroAction, kindOf, actionsFor, unfinishedActions } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { runOne, traceAction, DONE, SKIPPED, LATER } from "./shared.mjs";
import { oneActionOf } from "./kinds.mjs";
import { macroAction } from "./macros.mjs";

/** Do one action of a chain in `context` (its own chains follow through runOne) and count it when it was done. */
async function runChained(context, action) {
  if (await runOne(context, action, (next, actor) => oneActionOf(next)(context, next, actor)) === DONE) context.run.chained++;
}

/** Run `fn` with the trace of the run one level deeper, at `depth`, and back again even when it throws. */
async function atDepth(run, depth, fn) {
  const outer = run.depth;
  run.depth = depth;
  try {
    await fn();
  } finally {
    run.depth = outer;
  }
}

/**
 * What a run does after a test was rolled (`context.followUp`, called by runOne): the actions that wait for that outcome, one step deeper in the trace. A chain deeper than PIPELINE_MAX_DEPTH is cut off with a line in the card and a warning; an action of a kind the trigger does not run is left out with a warning; an unfinished one is reported like the unfinished actions of the trigger.
 *
 * @param {object} context the run: { item, trigger, run, hit, adjustPlan }
 * @returns {(test: object, level: string) => Promise<void>}
 */
export function followUpOf(context) {
  return async (test, level) => {
    const { item, trigger, run } = context;
    const waiting = waitingFor(item.system.actions, test.id, level);
    if (!waiting.length) return;
    const depth = run.depth + 1;
    if (depth > PIPELINE_MAX_DEPTH) {
      run.trace.push({ type: "limit", depth });
      warn("SCARMARK.Action.chainTooDeep", { item: item.name, depth: PIPELINE_MAX_DEPTH });
      return;
    }
    if (waiting.some(action => !isFinishedAction(action))) warn("SCARMARK.Action.unfinished", { item: item.name });
    const kinds = ACTION_TRIGGERS[trigger]?.kinds;
    await atDepth(run, depth, async () => {
      for (const action of waiting.filter(isFinishedAction)) {
        if (kinds && !kinds.includes(kindOf(action))) {
          warn("SCARMARK.Action.kindNotOnTrigger", { item: item.name, action: action.name || game.i18n.localize(ACTION_KINDS[kindOf(action)]?.label ?? ""), trigger: game.i18n.localize(ACTION_TRIGGERS[trigger]?.label ?? "") });
          traceAction(run, action, SKIPPED);
          continue;
        }
        if (isMacroAction(action)) {
          run.later.push({ action, depth });
          traceAction(run, action, LATER);
          continue;
        }
        await runChained(context, action);
      }
    });
  };
}

/**
 * What a run does with the actions of another document (`context.runNested`, called by helpers/actions/tables.mjs tableAction: the effects and actions attached to a drawn table result): its actions for another trigger, one step deeper, in the order of the list, in the same run and the same card, with their own chains. They act as the actor of the run and for that trigger (its kinds; the macros are not among them). Not nested further: a table rolled inside such a run attaches nothing.
 *
 * @param {object} context the run
 * @returns {(document: object, trigger: string) => Promise<void>}
 */
export function nestedRunnerOf(context) {
  return async (document, trigger) => {
    const { run } = context;
    const nested = { ...context, item: document, trigger, runNested: undefined };
    nested.followUp = followUpOf(nested);
    if (unfinishedActions(document.system.actions, trigger).length) warn("SCARMARK.Action.unfinished", { item: document.name });
    await atDepth(run, run.depth + 1, async () => {
      for (const action of actionsFor(document.system.actions, trigger)) await runChained(nested, action);
    });
  };
}

/**
 * Run the macros that waited for an outcome, after the card was posted (they get it as `context.actionCard`), in the order their outcomes came.
 *
 * @returns {Promise<number>} how many macros were run
 */
export async function runLaterMacros(context) {
  const { run } = context;
  let done = 0;
  for (const { action, depth } of run.later) {
    run.depth = depth;
    if (await runOne(context, action, (next, actor) => macroAction(context, next, actor)) === DONE) done++;
  }
  run.depth = 0;
  return done;
}
