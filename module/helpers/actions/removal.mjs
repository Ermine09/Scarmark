/** The "remove effect" actions: take a library effect off the targets. */
import { ACTION_RESULTS, ACTION_TARGET_HIT } from "../../config/index.mjs";
import { actionsFor, isRemoveAction, effectsMatching, removalTag, hasEffectTag } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { removeActorEffects } from "../remove-effects.mjs";
import { listEffectLibrary } from "../effect-library.mjs";
import { addCard, actionTargets, refuse, runOne, DONE, SKIPPED, REFUSED } from "./shared.mjs";
import { resolveEntry } from "./entries.mjs";

/**
 * Take `ids` (effects of the target) and `itemIds` (its items that go with their effects) off one target and add the card line naming `label`. The one a weapon wounded (`quiet`) may belong to the other side, so the removal goes through the GM and it is not an error that the one hit has nothing to lose; any other target must be owned by this user and is told when it has none.
 *
 * @returns {Promise<string>} DONE, SKIPPED (nothing to take off, quietly) or REFUSED (the user is told why)
 */
async function takeOff(target, label, { ids, itemIds = [] }, { quiet, run }) {
  if (!ids.length && !itemIds.length) return quiet ? SKIPPED : refuse("SCARMARK.Action.noSuchEffect", { target: target.name, effect: label });
  if (!(await removeActorEffects(target, ids, itemIds))) return REFUSED;   // a creature somebody else owns: the GM takes them off; removeActorEffects has told the user when it could not
  addCard(run, ACTION_RESULTS.removed, { target: target.name, effect: label });
  return DONE;
}

/** The item types whose effects pass to the character (an injury, an affliction trait): curing one of their effects takes the whole item away. */
const CURABLE_ITEM_TYPES = ["injury", "trait"];

/** What carries a tag on a target: its own effects, and the injuries and affliction traits whose passed-down effects do (the item goes, as a cure removes the sickness itself). */
function taggedOn(target, tag) {
  const ids = [];
  const items = new Set();
  for (const effect of target.allApplicableEffects?.() ?? target.effects) {
    if (!hasEffectTag(effect, tag)) continue;
    if (effect.parent === target) ids.push(effect.id);
    else if (effect.parent?.parent === target && CURABLE_ITEM_TYPES.includes(effect.parent.type)) items.add(effect.parent.id);
  }
  return { ids, itemIds: [...items] };
}

/** One remove-effect action: every effect with the tag it names, or the library effect it names (its name, or put there from it), comes off each of its targets. Returns DONE when a target lost something. */
export async function removeAction({ item, trigger, run, hit }, action) {
  const tag = removalTag(action);
  const entry = tag ? null : await resolveEntry(item, action, action.effect, async () => (await listEffectLibrary()).flatMap(group => group.entries));
  if (!tag && !entry) {
    warn("SCARMARK.Action.effectMissing", { item: item.name });
    return REFUSED;
  }
  const label = tag || entry.name;
  const found = (target) => tag ? taggedOn(target, tag) : { ids: effectsMatching(target.effects.contents, { uuid: entry.uuid, name: entry.name }) };
  const { on, targets } = await actionTargets(action, trigger, run.actor, { hit, item, run });
  const quiet = on === ACTION_TARGET_HIT;
  let removed = 0;
  for (const target of targets) {
    if (await takeOff(target, label, found(target), { quiet, run }) === DONE) removed++;
  }
  return removed ? DONE : SKIPPED;
}

/**
 * Take effects off targets: the remove-effect actions of `item` that fire on `trigger`. Each names a library effect; the target loses its effects of that name or put there from that entry. Each removal is a line of the card. Unlike the other kinds a removal needs no actor of its own: the one a weapon wounded can lose a poison whoever struck.
 *
 * @param {object} context the run: { item, trigger, run, hit } (`hit` is the one a weapon wounded, for the "hit" trigger)
 * @returns {Promise<number>} how many actions took something off
 */
export async function runRemoveActions(context) {
  let done = 0;
  for (const action of actionsFor(context.item.system.actions, context.trigger, context.set).filter(isRemoveAction)) {
    if (await runOne(context, action, () => removeAction(context, action)) === DONE) done++;
  }
  return done;
}
