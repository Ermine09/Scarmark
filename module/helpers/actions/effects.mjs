/** The "add effect" and "change" actions (a change action makes its effect from itself, rules/change-action.mjs): plan what each would do, put the effects on their targets, keep the owned ones transferring and the carried ones on the character while the item is carried. */
import { deleteEmbeddedIfThere } from "../embedded.mjs";
import { ACTION_RESULTS, DROP_ITEM_TYPES } from "../../config/index.mjs";
import { FLAGS } from "../../constants.mjs";
import { actionsFor, isEffectAction, isChangeAction, changeEffectData, withEffectFlag, ownedEffectChanges, carriedEffectChanges, gearIsCarried, isImmediateEffect, nameForm } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { stampEffectData, applyEffect } from "../effect-library.mjs";
import { currentWorldTime } from "../world-time.mjs";
import { addCard, actionTargets, runOne, traceAction, failedAction, DONE, REFUSED } from "./shared.mjs";

/** The effect an action names: an effect by its uuid (a library effect: a region behavior, a chest or a trap has no effects of its own to copy it to), or one of the document's own by its id (an older action: the copy an item kept of a library effect an action picked, or an effect of the item). An id never has a dot, a uuid always does. */
const effectOf = (item, reference) => (String(reference ?? "").includes(".") ? fromUuid(reference) : item.effects?.get(reference));

/** The data of an effect an action puts on, stamped; one of a trap says which trap it came from. */
function effectData(source, item) {
  const data = stampEffectData(source, { now: currentWorldTime(), origin: item.uuid });
  return item.isTrap ? withEffectFlag(data, FLAGS.trapSource, item.name) : data;
}

/**
 * What one add-effect action would do, { action, trigger, item, effectName, on, data, targets }, with the effect already stamped for putting on an actor; null when it cannot run (the effect is gone, nobody to target), which the user is told.
 */
async function planAction(item, action, trigger, actor, run) {
  // A change action holds its changes itself: the effect is made from it, the item carries none.
  if (isChangeAction(action)) {
    const { on, targets } = await actionTargets(action, trigger, actor, { item, run });
    if (!targets.length) return null;
    const data = changeEffectData(action, item);
    return { action, trigger, item, effectName: data.name, on, data: effectData(data, item), targets };
  }
  const effect = await effectOf(item, action.effect);
  if (!effect) {
    warn("SCARMARK.Action.effectMissing", { item: item.name });
    return null;
  }
  const { on, targets } = await actionTargets(action, trigger, actor, { item, run });
  if (!targets.length) return null;
  return { action, trigger, item, effectName: effect.name, on, data: effectData(effect.toObject(), item), targets };
}

/**
 * Put the effect of a plan entry on its targets and add its line to the card: "<target> is now <effect>." (config/actions.mjs; no line for an entry marked `silent`).
 *
 * @returns {Promise<number>} how many targets got it
 */
async function applyEntry(entry, run) {
  const done = [];
  for (const target of entry.targets) {
    // A creature somebody else owns gets it from the active GM (helpers/effect-library.mjs applyEffect).
    if (await applyEffect(target, foundry.utils.deepClone(entry.data))) done.push(target);
  }
  if (done.length && !entry.silent) {
    const result = isImmediateEffect(entry.data) ? ACTION_RESULTS.immediate : (done.length > 1 ? ACTION_RESULTS.addedMany : ACTION_RESULTS.added);
    // One bearer: the effect as it is named on them (a woman gets the female form, rules/effect-forms.mjs).
    const effect = done.length === 1 ? nameForm({ name: entry.effectName, flags: entry.data.flags }, done[0].system?.gender)?.name ?? entry.effectName : entry.effectName;
    addCard(run, result, { target: done.map(target => target.name).join(", "), effect });
  }
  return done.length;
}

/** One add-effect action that waits for an outcome (helpers/actions/pipeline.mjs): planned and put on at once; the plan of the trigger is not adjusted again. */
export async function effectAction({ item, trigger, run }, action, actor) {
  const entry = await planAction(item, action, trigger, actor, run);
  return entry && await applyEntry(entry, run) ? DONE : REFUSED;
}

/**
 * Do the add-effect and change actions of a run: plan them all (one plan, so consuming adds the toxicity to the longest effect whichever kind made it), let the caller adjust the plan (consuming adds the toxicity), put the effects on their targets. An action that cannot be planned, or that throws, is noted in the trace and the others go on.
 *
 * @param {object} context the run: { item, trigger, run, adjustPlan }
 * @returns {Promise<number>} how many effects were added
 */
export async function runEffectActions(context) {
  const { item, trigger, run, adjustPlan } = context;
  const plan = [];
  for (const action of actionsFor(item.system.actions, trigger, context.set).filter(action => isEffectAction(action) || isChangeAction(action))) {
    try {
      const entry = await planAction(item, action, trigger, run.actor, run);
      if (entry) plan.push(entry);
      else traceAction(run, action, REFUSED);
    } catch (err) {
      traceAction(run, action, failedAction(item, action, err));
    }
  }
  adjustPlan?.(plan);
  let applied = 0;
  for (const entry of plan) {
    if (!entry.action) {
      applied += await applyEntry(entry, run);   // added by adjustPlan (the toxicity of a drink): not an action of its own
      continue;
    }
    await runOne(context, entry.action, async () => {
      const count = await applyEntry(entry, run);
      applied += count;
      return count ? DONE : REFUSED;
    });
  }
  return applied;
}

/**
 * Make the effects named by the item's "owned" actions transfer to the owner, and undo it for the ones whose action is gone (see rules/actions.mjs ownedEffectChanges). Called when the actions of an item change (foundry/action-hooks.mjs). Returns how many effects were updated.
 */
export async function syncOwnedEffects(item) {
  const flag = `flags.${FLAGS.scope}.${FLAGS.ownedByAction}`;
  const effects = item.effects.map(effect => ({ id: effect.id, transfer: Boolean(effect.transfer), managed: effect.getFlag(FLAGS.scope, FLAGS.ownedByAction) === true }));
  const updates = ownedEffectChanges(effects, item.system.actions).map(change => ({ _id: change.id, transfer: change.transfer, [flag]: change.managed }));
  if (updates.length) await item.updateEmbeddedDocuments("ActiveEffect", updates);
  return updates.length;
}

/**
 * Give the actor the effect of every "carried" action of its carried items and take away the ones whose item is no longer carried, gone, or whose action changed (rules/actions.mjs carriedEffectChanges). The effect is the library effect as it is, without its duration: it lasts while the item is carried. Nothing is asked: an effect "of your choice" is put on as it is. Returns how many effects were added or removed.
 */
async function syncCarriedEffects(actor, { removeOnly = false } = {}) {
  if (!actor?.isOwner) return 0;
  const carried = gearIsCarried(id => actor.items.get(id));
  const items = actor.items.filter(item => DROP_ITEM_TYPES.includes(item.type)).map(item => ({ id: item.id, actions: item.system.actions, carried: carried(item) }));
  const effects = actor.effects.filter(effect => effect.getFlag(FLAGS.scope, FLAGS.carriedBy)).map(effect => ({ id: effect.id, source: effect.getFlag(FLAGS.scope, FLAGS.carriedBy) }));
  const { create, remove: wanted } = carriedEffectChanges(items, effects);
  if (wanted.length) await deleteEmbeddedIfThere(actor, "ActiveEffect", wanted);   // another client, or a change of form, may have removed it already
  const made = [];
  for (const source of removeOnly ? [] : create) {
    const item = actor.items.get(source.item);
    const effect = await effectOf(item, source.effect);
    if (!effect) {
      warn("SCARMARK.Action.effectMissing", { item: item.name });
      continue;
    }
    const data = stampEffectData(effect.toObject(), { origin: item.uuid });
    data.duration = {};
    foundry.utils.setProperty(data, `flags.${FLAGS.scope}.${FLAGS.carriedBy}`, source);
    made.push(data);
  }
  if (made.length) await actor.createEmbeddedDocuments("ActiveEffect", made);
  return wanted.length + made.length;
}

/** Take away the carried effects whose item is gone or no longer carried, on every actor the user owns, and nothing else (nothing is added, so two clients checking at once cannot make a second copy). The check that follows each change misses the ones that changed while no client was watching (an item deleted by an import, a script or another module). */
export async function pruneCarriedEffects() {
  for (const actor of game.actors) {
    if (actor.isOwner) await queueCarriedSync(actor, { removeOnly: true });
  }
}

let carriedQueue = Promise.resolve();
/** Sync the carried effects of an actor after the ones asked for before (several items change at once: one sync at a time, so no effect is made twice). */
export const queueCarriedSync = (actor, options) => (carriedQueue = carriedQueue.then(() => syncCarriedEffects(actor, options)).catch(err => console.error("Scarmark | syncing the carried effects failed", err)));
