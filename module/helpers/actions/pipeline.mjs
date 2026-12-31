/**
 * The executor of Outcomes: the actions that wait for the outcome of a test ("when: after a test", rules/pipeline.mjs) are done right after the test is rolled, in the order of the list, as part of the same run and the same card. They act for the trigger that set the test off (its verb, who it asks for, the kinds it runs); a test among them hands on its own outcome, and so on, at most PIPELINE_MAX_DEPTH deep. A run always runs its full course: an action that is refused or that throws is noted in the trace (helpers/actions/shared.mjs runOne) and the next one goes on. A macro that waits runs after the card, like every macro of a run (runLaterMacros).
 */
import { ACTION_TRIGGERS, ACTION_KIND_EFFECT, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE, ACTION_KIND_REMOVE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_MACRO, ACTION_KINDS, PIPELINE_MAX_DEPTH } from "../../config/index.mjs";
import { waitingFor, isFinishedAction, isMacroAction, kindOf } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { runOne, traceAction, DONE, SKIPPED, LATER } from "./shared.mjs";
import { effectAction } from "./effects.mjs";
import { messageAction } from "./messages.mjs";
import { removeAction } from "./removal.mjs";
import { alterAction } from "./alter.mjs";
import { testAction } from "./rolls.mjs";
import { injuryAction } from "./injury.mjs";
import { tableAction } from "./tables.mjs";
import { macroAction } from "./macros.mjs";

/** The function that does one action of each kind: (context, action, actor) => DONE, SKIPPED or REFUSED. An action of an unknown kind adds an effect (rules/actions.mjs isEffectAction). tests/action-runs.test.mjs checks that every kind of ACTION_KINDS has one, so a new kind cannot fall back to adding an effect unnoticed. */
export const ACTION_HANDLERS = {
  [ACTION_KIND_EFFECT]: effectAction,
  [ACTION_KIND_MESSAGE]: messageAction,
  [ACTION_KIND_REMOVE]: removeAction,
  [ACTION_KIND_ALTER]: alterAction,
  [ACTION_KIND_TEST]: testAction,
  [ACTION_KIND_INJURY]: injuryAction,
  [ACTION_KIND_TABLE]: tableAction,
  [ACTION_KIND_MACRO]: macroAction
};

const handlerOf = (action) => ACTION_HANDLERS[kindOf(action)] ?? effectAction;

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
    const outer = run.depth;
    run.depth = depth;
    try {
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
        if (await runOne(context, action, (next, actor) => handlerOf(next)(context, next, actor)) === DONE) run.chained++;
      }
    } finally {
      run.depth = outer;
    }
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
