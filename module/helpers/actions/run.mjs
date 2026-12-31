/** Running the actions of an item: "when <trigger>" it adds an effect, removes an effect, rolls a test, alters an item of the character (weapon or armor, picked in a dialog) or sends a message. Using a usable item sets off its "used" actions, opening the sheet of an item the character carries its "inspected" ones, consuming a consumable its "consumed" ones (helpers/consume.mjs), and a weapon that wounds its "hit" ones (helpers/combat/strike.mjs). Right after a test the actions that wait for its outcome are done (pipeline.mjs). What the actions did is posted at the end as one card, the verb, the results and the rolls in the order they happened (cards.mjs postRun); using and consuming always say so in the chat (cards.mjs announce). The parts of a run, one file per kind of action, are in this folder; helpers/item-actions.mjs is the way in. */
import { ACTION_KIND_MACRO, ACTION_TRIGGER_USED, ACTION_TRIGGER_INSPECTED } from "../../config/index.mjs";
import { actionsFor, unfinishedActions, spendsOnUse, hasNoUsesLeft } from "../../rules/index.mjs";
import { warn, fail } from "../notify.mjs";
import { spendUse } from "../item-uses.mjs";
import { chooseSet } from "../action-sets.mjs";
import { ownerOf, newRun } from "./shared.mjs";
import { postRun } from "./cards.mjs";
import { createActionCard } from "./action-card.mjs";
import { ACTION_KIND_FUNCTIONS, kindRunner } from "./kinds.mjs";
import { followUpOf, nestedRunnerOf, runLaterMacros } from "./pipeline.mjs";

/** How a run does each kind (kinds.mjs), in the order of ACTION_KIND_FUNCTIONS. Each takes the context of the run ({ item, trigger, run, hit, adjustPlan, place, followUp, runNested, actionCard }) and returns how many actions did something. The actions that wait for an outcome are not in this order: they follow their test (pipeline.mjs). */
export const ACTION_RUNNERS = Object.fromEntries(Object.keys(ACTION_KIND_FUNCTIONS).map(kind => [kind, kindRunner(kind)]));

/**
 * Set off the actions of `item` that fire on `trigger`, kind by kind in the order of ACTION_RUNNERS, except the macros; after each test, the actions that wait for its outcome (pipeline.mjs). What happened is posted as one card (postRun): the verb, then the results and the rolls in order, the ones of a chain indented; when nothing else was said, the plain line "<actor> used <item>." (config/actions.mjs `announces`: used and consumed). Only then do the macros run, the ones of the trigger first and then the ones that waited for an outcome, so the Action Card is already in the chat when a macro starts; a macro gets it as `actionCard` and the hook `scarmark.actionCardCreated` fires for other modules (docs/MACRO_API.md).
 *
 * @param {object} [options]
 * @param {(plan: object[]) => void} [options.adjustPlan] called with the effects about to be added, before they are (consuming adds the toxicity)
 * @param {Actor} [options.hit] the one a weapon wounded, for the "hit" trigger
 * @param {Actor|null} [options.actor] who the actions act as (default: the actor that carries the item); for an actor that has actions, the one that opened its sheet
 * @param {{sceneId: string, x: number, y: number, level?: string|null}} [options.place] where the item was dropped on the map, for the "placed" trigger (helpers/trap-drop.mjs)
 * @param {string} [options.set] only the actions of this set (an item with several sets of one trigger, helpers/action-sets.mjs); all of them when missing
 * @param {object} [options.run] a run that has said something already (newRun, a trap's tests): the actions go on in it and its card is the one posted
 * @returns {Promise<number>} how many things were done
 */
export async function runActions(item, trigger, options = {}) {
  return postActions([await collectActions(item, trigger, options)]);
}

/**
 * The first half of runActions: do the actions (not the macros) into the run, post nothing. A trap does so after each of its rolls, then posts the one card with postActions.
 *
 * @param {object} [options] those of runActions, and `first`: the kinds done before the others, in this order
 * @returns {Promise<{context: object, done: number}>}
 */
export async function collectActions(item, trigger, { adjustPlan, hit = null, actor = ownerOf(item), place = null, run = newRun(actor), set, first = [] } = {}) {
  if (unfinishedActions(item.system.actions, trigger, set).length) warn("SCARMARK.Action.unfinished", { item: item.name });
  const context = { item, trigger, run, hit, adjustPlan, place, set, actor };
  context.followUp = followUpOf(context);
  context.runNested = nestedRunnerOf(context);
  let done = 0;
  for (const kind of new Set([...first, ...Object.keys(ACTION_RUNNERS)])) {
    if (kind !== ACTION_KIND_MACRO) done += await ACTION_RUNNERS[kind](context);
  }
  return { context, done };
}

/** The second half of runActions: post the one card of the run the collected actions share, then what comes after it and their macros. Returns how many things were done. */
export async function postActions(collected) {
  const [{ context: { item, trigger, run, actor } }] = collected;
  const message = await postRun(trigger, item, run);
  // What the actions set going and that speaks for itself (the Condition of a wounded character) comes after the card of the run.
  for (const step of run.after) await step();
  const actionCard = createActionCard({ message, actor, alias: item.name });
  if (message) Hooks.callAll("scarmark.actionCardCreated", { message, actionCard, actor, item, trigger });
  let done = 0;
  for (const part of collected) {
    part.context.actionCard = actionCard;
    done += part.done + await ACTION_RUNNERS[ACTION_KIND_MACRO](part.context);
  }
  done += await runLaterMacros(collected[0].context);
  return done + run.chained;
}

/** Spend one unit of an item's stack; the last unit removes the item. */
export async function spendOneUnit(item) {
  const quantity = item.system.quantity ?? 1;
  if (quantity > 1) await item.update({ "system.quantity": quantity - 1 });
  else await item.delete();
}

/** Use an item: set off its "when used" actions; the chat says it was used. An item with a limited number of uses (honing oil, a wand) then loses one use, if the use did something. An item with no uses left says so and is no longer usable. */
export async function useItem(item) {
  try {
    // Nothing is left of it: say so, and untick Usable again (it was ticked on an empty item by hand).
    if (hasNoUsesLeft(item.system)) {
      warn("SCARMARK.Gear.noUsesLeft", { item: item.name });
      await item.update({ "system.usable": false });
      return;
    }
    const set = await chooseSet(item, ACTION_TRIGGER_USED);
    if (set === null) return;
    const done = await runActions(item, ACTION_TRIGGER_USED, { set });
    if (spendsOnUse(item.system, actionsFor(item.system.actions, ACTION_TRIGGER_USED, set).length, done)) await spendUse(item);
  } catch (err) {
    fail("use", "SCARMARK.Gear.useFailed", err);
  }
}

/** Who a sheet is opened for: the character that carries the item (when the user owns the item), or, for the sheet of an actor, the character of the user. */
const openerOf = (document) => (document.documentName === "Actor" ? game.user.character : (document.isOwner ? ownerOf(document) : null));

/**
 * The sheet of an item or an actor was opened: set off its "when inspected" actions on the character that opened it (an item carried by a character: that character; an actor such as a chest: the character of the user). Does nothing for the GM, who opens sheets to edit them. A player with no character is told so when the actor has such actions. Called once when the sheet is first rendered.
 */
export async function inspect(document) {
  if (game.user.isGM || !actionsFor(document.system.actions, ACTION_TRIGGER_INSPECTED).length) return;
  const actor = openerOf(document);
  if (!actor) {
    if (document.documentName === "Actor") warn("SCARMARK.Action.noCharacter");
    return;
  }
  try {
    await runActions(document, ACTION_TRIGGER_INSPECTED, { actor });
  } catch (err) {
    console.error("Scarmark | inspect failed", err);
  }
}
