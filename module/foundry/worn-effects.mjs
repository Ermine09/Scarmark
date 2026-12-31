/** The effects an item hands to its owner act only while it is on them: an armor piece's (a great helm's Perception -1) while it is worn, any other item's (a stinking fish's Páchne, a ring's bonus) while it is carried; a trait's and an injury's always. The system's ActiveEffect class counts them as suppressed otherwise. */
import { isWornArmor } from "../helpers/combat/armor.mjs";
import { gearIsCarried, isTrapEffect } from "../rules/index.mjs";

/** The item types whose effects act only while carried (armor has its own rule: while worn). */
const CARRIED_TYPES = ["gear", "missile", "container", "weapon"];

/** The character an effect passes to from its item, when that item is one of `types`; null for an effect that does not transfer or sits elsewhere. */
function transferOwner(effect, types) {
  const item = effect.parent;
  if (!effect.transfer || item?.documentName !== "Item" || !types.includes(item.type)) return null;
  return item.parent?.documentName === "Actor" ? item.parent : null;
}

/** Is this an effect of armor that its owner does not have on? */
export function isOfArmorNotWorn(effect) {
  const actor = transferOwner(effect, ["armor"]);
  return !!actor && !isWornArmor(actor, effect.parent);
}

/** Is this an effect an item hands to its owner while the item is not carried (put aside, or in a container that is not)? */
export function isOfItemNotCarried(effect) {
  const actor = transferOwner(effect, CARRIED_TYPES);
  return !!actor && !gearIsCarried(id => actor.items.get(id))(effect.parent);
}

/** Register the class (called at init). */
export function registerWornEffects() {
  const Base = CONFIG.ActiveEffect.documentClass;
  CONFIG.ActiveEffect.documentClass = class ScarmarkActiveEffect extends Base {
    /** @override An effect that waits on a trap does nothing to the trap (no change, status or icon on its token). */
    get isSuppressed() {
      return isTrapEffect(this) || isOfArmorNotWorn(this) || isOfItemNotCarried(this) || super.isSuppressed;
    }
  };
}
