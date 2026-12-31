/**
 * Every kind of action (config/actions.mjs ACTION_KINDS) once: the function that does one action of it, in the order a run does the kinds. The effects come first, so a test is rolled after the effects that change it (the toxicity of a drink); the macros last, after the card is posted (run.mjs runActions), so a macro sees what the rest did. A run does a kind with `runAll` when the kind has one (the effects are planned together so consuming can add the toxicity; a removal needs no actor of its own), else one action after the other (kindRunner). The actions that wait for an outcome use `one` (pipeline.mjs).
 */
import { ACTION_KIND_DESTROY, ACTION_KIND_CHANGE, ACTION_KIND_EFFECT, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE, ACTION_KIND_REMOVE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_ADD_REGION, ACTION_KIND_MACRO } from "../../config/index.mjs";
import { kindOf } from "../../rules/index.mjs";
import { forEachAction, DONE } from "./shared.mjs";
import { effectAction, runEffectActions } from "./effects.mjs";
import { messageAction } from "./messages.mjs";
import { removeAction, runRemoveActions } from "./removal.mjs";
import { alterAction } from "./alter.mjs";
import { testAction } from "./rolls.mjs";
import { injuryAction } from "./injury.mjs";
import { tableAction } from "./tables.mjs";
import { macroAction } from "./macros.mjs";
import { addRegionAction } from "./regions.mjs";

/** kind -> { one: (context, action, actor) => DONE|SKIPPED|REFUSED, runAll?: (context) => number }, in the order of a run. tests/action-runs.test.mjs checks that every kind of ACTION_KINDS is here, so a new kind cannot fall back to adding an effect unnoticed. */
export const ACTION_KIND_FUNCTIONS = {
  [ACTION_KIND_EFFECT]: { one: effectAction, runAll: runEffectActions },
  // A change action is planned and done with the add-effect actions (runEffectActions takes both), so its own run has nothing left to do.
  [ACTION_KIND_CHANGE]: { one: effectAction, runAll: () => 0 },
  [ACTION_KIND_MESSAGE]: { one: messageAction },
  [ACTION_KIND_REMOVE]: { one: removeAction, runAll: runRemoveActions },
  [ACTION_KIND_ALTER]: { one: alterAction },
  [ACTION_KIND_TEST]: { one: testAction },
  [ACTION_KIND_INJURY]: { one: injuryAction },
  [ACTION_KIND_TABLE]: { one: tableAction },
  [ACTION_KIND_ADD_REGION]: { one: addRegionAction },
  // The blank action of a destroyed item has nothing to do: the item is taken away by helpers/destroy.mjs.
  [ACTION_KIND_DESTROY]: { one: async () => DONE },
  [ACTION_KIND_MACRO]: { one: macroAction }
};

/** The function that does one action of this action's kind; an action of an unknown kind adds an effect (rules/actions.mjs isEffectAction). */
export const oneActionOf = (action) => (ACTION_KIND_FUNCTIONS[kindOf(action)] ?? ACTION_KIND_FUNCTIONS[ACTION_KIND_EFFECT]).one;

/** How a run does the actions of one kind that fire on its trigger: the kind's own runAll, or each action in the order of the list (shared.mjs forEachAction). Returns how many were done. */
export function kindRunner(kind) {
  const { one, runAll } = ACTION_KIND_FUNCTIONS[kind];
  return runAll ?? ((context) => forEachAction(context, action => kindOf(action) === kind, (action, actor) => one(context, action, actor)));
}
