/** Keeps the toxicity effect of a consumable in step with its toxicity (rules/toxicity.mjs toxicityPlan decides, this file writes). Only items that are not on an actor (world and compendium items) are followed: an item on a character already has the effects it was given. */
import { toxicityPlan, toxicityEffectData } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";

const WAS = "scarmarkToxicityWas";

/** The name of the toxicity effect of an item: "<item>-zhoubnost" ("<item>-toxicity"). It is not the name of the item, so it never counts as the same effect as the item's own (rules/effect-unique.mjs effectIdentity goes by name). */
export const toxicityEffectName = (itemName) => game.i18n.format("SCARMARK.Effect.toxicityName", { item: itemName });

/** preUpdateItem: remember the toxicity the item had, for updateItem. */
export function rememberToxicity(item, changes, options) {
  if (foundry.utils.hasProperty(changes, "system.toxicity")) options[WAS] = Number(item.system.toxicity) || 0;
}

/** updateItem: make, change or remove the effect of the toxicity. Only the user who made the change writes. */
export async function syncToxicityEffect(item, changes, options, userId) {
  if (userId !== game.user.id || !["gear", "potion"].includes(item.type) || item.parent || !(WAS in options)) return;
  const plan = toxicityPlan({
    consumable: Boolean(item.system.consumable),
    was: options[WAS],
    now: item.system.toxicity,
    effects: item.effects.map(effect => ({ ...effect.toObject(), id: effect.id }))
  });
  try {
    if (plan.kind === "create") {
      const created = await item.createEmbeddedDocuments("ActiveEffect", [toxicityEffectData({ name: toxicityEffectName(item.name), img: item.img, toxicity: Number(item.system.toxicity) })]);
      if (!created?.length) console.warn("Scarmark | the toxicity effect was not created (a hook refused it)", item.name);
    }
    else if (plan.kind === "update") await item.updateEmbeddedDocuments("ActiveEffect", [{ _id: plan.id, "system.changes": plan.changes }]);
    else if (plan.kind === "remove") {
      if (plan.edited) warn("SCARMARK.Gear.toxicityEffectRemovedEdited", { item: item.name });
      await item.deleteEmbeddedDocuments("ActiveEffect", [plan.id]);
    }
  } catch (error) {
    console.error("Scarmark | toxicity effect sync failed", error);
  }
}

/** Register the hooks (called by registerItemHooks). */
export function registerToxicityHooks() {
  Hooks.on("preUpdateItem", rememberToxicity);
  Hooks.on("updateItem", syncToxicityEffect);
}
