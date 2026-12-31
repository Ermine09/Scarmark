/** Consuming an item: its Active Effects (its toxicity is one of them, see rules/toxicity.mjs) go onto the actor with their countdown started, and one unit is spent. */
import { ACTION_TRIGGER_CONSUMED } from "../config/index.mjs";
import { isImmediateEffect, isEffectAction } from "../rules/index.mjs";
import { stampEffectData, applyEffect } from "./effect-library.mjs";
import { currentWorldTime } from "./world-time.mjs";
import { runActions, announce, spendOneUnit } from "./item-actions.mjs";
import { warn, fail } from "./notify.mjs";
import { chooseSet } from "./action-sets.mjs";

/**
 * Consume one unit of a consumable (its effects, including the one made from its toxicity, go on the one who drinks), and say so in the chat ("<actor> consumed <item>."). Clicking the vial puts the effects of the item on the one who drinks, except those an add-effect action hands out (then only its "consumed" actions fire, see runActions: effects for the selected tokens, a Vitality test, a removal); an older consumable with no actions puts all its effects on the consumer. The unit is spent whatever the actions did; what could not be done is reported. Errors are reported to the user, not thrown.
 */
export async function consumeItem(actor, item) {
  const now = currentWorldTime();
  const buildFrom = (effects) => () => effects.map(e => stampEffectData(e.toObject(), { now, origin: item.uuid }));
  const buildEffects = buildFrom(item.effects.contents);
  try {
    if ((item.system.actions?.length ?? 0) > 0) {
      const set = await chooseSet(item, ACTION_TRIGGER_CONSUMED);
      if (set === null) return;
      // Clicking the vial: the effects of the item that no add-effect action hands out go on the one who drinks; the actions are for the rest.
      const handedOut = new Set(item.system.actions.filter(action => isEffectAction(action) && !action.disabled).map(action => action.effect));
      const own = item.effects.contents.filter(effect => !handedOut.has(effect.id));
      if (own.length) await applyOwnEffects(actor, buildFrom(own));
      await runActions(item, ACTION_TRIGGER_CONSUMED, { set });
    } else {
      await applyOwnEffects(actor, buildEffects);
      await announce(item, ACTION_TRIGGER_CONSUMED);
    }
    await spendOneUnit(item);
  } catch (err) {
    fail("consume", "SCARMARK.Gear.consumeFailed", err);
  }
}

/** Put the item's own effects on the actor. A time or calendar module can make Foundry's duration processing throw (game.time.worldTime unavailable): then they go on without the timed duration so consuming still works. */
async function applyOwnEffects(actor, buildEffects) {
  const [immediate, ongoing] = [true, false].map(wanted => buildEffects().filter(effect => isImmediateEffect(effect) === wanted));
  for (const effect of immediate) await applyEffect(actor, effect);
  if (!ongoing.length) return;
  try {
    await actor.createEmbeddedDocuments("ActiveEffect", ongoing);
  } catch (durationError) {
    console.warn("Scarmark | effect-duration processing failed; applying without duration", durationError);
    await actor.createEmbeddedDocuments("ActiveEffect", buildEffects().filter(effect => !isImmediateEffect(effect)).map(effect => { delete effect.duration; return effect; }));
    warn("SCARMARK.Gear.consumedNoDuration");
  }
}
