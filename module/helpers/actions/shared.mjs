/** What every kind of action needs: the actor that carries the item, who an action acts on, the cards one run collects, and the loop over the actions of one kind. */
import { ACTION_TARGET_SELECTED_TOKEN, ACTION_TARGET_SELF, ACTION_TARGET_HIT, ACTION_TARGET_RANGE, ACTION_TARGET_SCENE } from "../../config/index.mjs";
import { actionsFor, targetOf, kindOf, withinTiles } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { pickCreatureNear } from "../creature-pick.mjs";

/** The actor that carries the item (null for a loose item). */
export const ownerOf = (item) => item.parent?.documentName === "Actor" ? item.parent : null;

/**
 * What one run of the actions of an item has to say, in the order it happened (`trace`): the lines of the card ({ type: "line", result, data, on }), the blocks of the tests (`{ type: "block", html }`), one entry per action that was tried (`{ type: "action", name, kind, status, level }`, for the tooltip of the card) and the place where a chain was cut off (`{ type: "limit" }`). Every entry has the `depth` it happened at: 0 for an action of the trigger, 1 for an action that waits for the outcome of a test of the trigger, and so on (helpers/actions/pipeline.mjs). The dice are in `rolls`, the outcome of each test that was rolled in `levels` (action -> "cs", "ms", "mf" or "cf"), the macros that wait for an outcome in `later` (they run after the card, like the other macros), and what has to happen after the card is posted in `after` (functions, like the check of a wounded character's Condition, whose own cards then come after the card of the run). Nothing is posted while the actions run, so a test can be rolled after the effects that change it (the toxicity of a drink) and still end up in the card.
 *
 * @param {Actor|null} actor who the actions act as: the one that carries the item, or the one that opened the sheet of an actor that has the actions (null: nobody, which the actions report)
 */
export const newRun = (actor) => ({ actor, trace: [], rolls: [], levels: new Map(), later: [], after: [], depth: 0, chained: 0 });

/** Add a line to the card of a run: what happened ("Knife is now Sharpened"), and on whom the item was used. */
export const addCard = (run, result, data, on = null) => run.trace.push({ type: "line", result, data, on, depth: run.depth });

/** Add the block of a test (HTML: the target, the roll, the outcome) to the card of a run. */
export const addBlock = (run, html) => run.trace.push({ type: "block", html, depth: run.depth });

/** Note in the trace of a run that an action was tried and how it ended (DONE, SKIPPED, REFUSED, FAILED or LATER); returns the entry, so its status can still change. */
export function traceAction(run, action, status = "") {
  const entry = { type: "action", name: action.name ?? "", kind: kindOf(action), status, depth: run.depth };
  run.trace.push(entry);
  return entry;
}

/** The actors of some tokens, each once. */
const actorsOf = (tokens) => [...new Set(tokens.map(token => token.actor).filter(Boolean))];

/** The tokens of the scene that is shown. */
const sceneTokens = () => canvas.tokens?.placeables ?? [];

/** The tokens within `tiles` grid squares of the token of `actor` on the scene that is shown (that token too); none when the actor has no token there. */
function tokensInRange(actor, tiles) {
  const origin = actor?.getActiveTokens?.()[0];
  if (!origin) return [];
  const unitsPerTile = Number(canvas.scene?.grid?.distance) || 1;
  return sceneTokens().filter(token => withinTiles(canvas.grid.measurePath([origin.center, token.center]).distance, unitsPerTile, tiles));
}

/**
 * The actors an action's "on" names (`self`: the actor that acts, `hit`: the one a weapon wounded, `selectedToken`: the creature the user picks, itself or one next to its token, `range`: the tokens within its number of tiles, `scene`: every token on the scene); empty when there are none, null when the user closed the picker.
 *
 * The pick is asked once per run (kept in `run.picked`): an item with two actions on the picked creature asks once and acts on the same one.
 */
async function targetsOf(action, actor, { hit = null, item = null, run = null } = {}) {
  if (action.on === ACTION_TARGET_HIT) return hit ? [hit] : [];
  if (action.on === ACTION_TARGET_SELF) return actor ? [actor] : [];
  if (action.on === ACTION_TARGET_SELECTED_TOKEN) {
    if (!actor) return [];
    if (!run?.picked) {
      const picked = await pickCreatureNear(actor, item ?? actor);
      if (!picked) return null;
      if (run) run.picked = picked;
      return [picked];
    }
    return [run.picked];
  }
  if (action.on === ACTION_TARGET_RANGE) return actorsOf(tokensInRange(actor, action.range));
  if (action.on === ACTION_TARGET_SCENE) return actorsOf(sceneTokens());
  return [];
}

/** The lang key of the warning for an action that has nobody to act on. */
const NO_TARGET_MESSAGE = {
  [ACTION_TARGET_SELF]: "SCARMARK.Action.noOwner",
  [ACTION_TARGET_SELECTED_TOKEN]: "SCARMARK.Action.noOwner",
  [ACTION_TARGET_RANGE]: "SCARMARK.Action.nobodyInRange",
  [ACTION_TARGET_SCENE]: "SCARMARK.Action.noTokens"
};

/**
 * Who an action of `trigger` acts on: `on` is what the trigger asks (a trigger that asks for no target always acts on the carrier) and `targets` the actors it names. The user is told when there is nobody, except for the one a weapon wounded (it may simply be nobody) and a picker the user closed.
 *
 * @param {{hit?: Actor|null, item?: Item|null, run?: object|null}} [context] the one a weapon wounded; the item and the run, for the picker of `selectedToken`
 * @returns {Promise<{on: string, targets: Actor[]}>}
 */
export async function actionTargets(action, trigger, actor, context = {}) {
  const on = targetOf(trigger, action);
  const targets = await targetsOf({ ...action, on }, actor, context);
  if (targets === null) return { on, targets: [] };
  if (!targets.length && on !== ACTION_TARGET_HIT) warn(NO_TARGET_MESSAGE[on] ?? "SCARMARK.Action.noTarget");
  return { on, targets };
}

/**
 * What the handler of one action reports. An action that did not happen is never silent: either it was refused and the user was told why (`refuse`), or there was nothing to say (the user closed the dialog, the trigger has no moment to speak at).
 */
export const DONE = "done";
export const SKIPPED = "skipped";
export const REFUSED = "refused";
/** An action that threw: the error is logged and the user is told, and the run goes on with the next action (a run always runs its full course). */
export const FAILED = "failed";
/** A macro that waits for an outcome: it runs after the card, like every macro of a run. */
export const LATER = "later";
const OUTCOMES = [DONE, SKIPPED, REFUSED, FAILED];

/** Tell the user why an action cannot be done (a lang key and its values), and report it as refused. */
export function refuse(key, data) {
  warn(key, data);
  return REFUSED;
}

/** Log an action that threw, tell the user and answer FAILED (the run goes on). */
export function failedAction(item, action, error) {
  console.error("Scarmark | an action failed", action, error);
  warn("SCARMARK.Action.failed", { item: item.name, action: action.name || item.name });
  return FAILED;
}

/**
 * Do one action: `handler(action, actor)` as the actor of the run, noted in the trace. The handler returns DONE, SKIPPED or REFUSED; a handler that returns anything else is a bug and is logged, so a forgotten return value does not turn into a silent no-op. A handler that throws is logged and reported (FAILED) and does not stop the run. A test that was rolled hands its outcome to `context.followUp`, which does the actions that wait for it (helpers/actions/pipeline.mjs).
 *
 * @param {{item: object, run: object, followUp?: (test: object, level: string) => Promise<void>}} context the run
 * @returns {Promise<string>} DONE, SKIPPED, REFUSED or FAILED
 */
export async function runOne(context, action, handler) {
  const { item, run } = context;
  const entry = traceAction(run, action);
  let status;
  try {
    status = await handler(action, run.actor);
  } catch (err) {
    status = failedAction(item, action, err);
  }
  if (!OUTCOMES.includes(status)) console.error("Scarmark | an action handler returned no outcome", action, status);
  entry.status = status;
  const level = run.levels.get(action);
  if (level) entry.level = level;
  if (status === DONE && level) await context.followUp?.(action, level);
  return status;
}

/**
 * Run `handler(action, actor)` for each action of `item` of that kind that fires on `trigger`, one by one (runOne); with nobody to act as (an item that is not on a character) it cannot (a warning).
 *
 * @param {object} context the run: { item, trigger, run, followUp }
 * @returns {Promise<number>} how many actions were done
 */
export async function forEachAction(context, kind, handler) {
  const { item, trigger, run } = context;
  let count = 0;
  for (const action of actionsFor(item.system.actions, trigger, context.set).filter(kind)) {
    if (!run.actor) {
      warn("SCARMARK.Action.noOwner");
      continue;
    }
    if (await runOne(context, action, handler) === DONE) count++;
  }
  return count;
}
