/** Worn armor of an actor: which pieces count as worn, which cover a location, and the protection they give against an aspect. */

import { protectionSum, coversLocation, durabilityAt, armorIsOn } from "../../rules/index.mjs";

/**
 * Armor that is actually WORN: put on, carried, and not packed in one of the actor's
 * containers (rules/armor-worn.mjs; a spare or stolen cuirass in the inventory doesn't
 * protect or wear). Armor only: missiles stay usable from a quiver and weapons from a
 * scabbard/pack.
 */
export const isWornArmor = (actor, item) => item.type === "armor"
  && armorIsOn(item.system, Boolean(item.system.container && actor.items.get(item.system.container)));

/** The worn armor pieces covering a location (its type and side) that still protect.
 *  A piece protects a location while its durability there is not 0 (Natural armor, QUALITY_PERMANENT, never
 *  decays and always protects the locations it covers). A piece covering the plain type covers
 *  both sides; one covering a sided key (leftArm) only that side. */
export const coveringArmor = (actor, locType, side = "") => actor.items
  .filter(a => isWornArmor(actor, a) && coversLocation(a.system.coverage, locType, side)
    && durabilityAt(a.system, locType, side) !== 0);

/** Total worn-armor protection covering a location against an aspect. */
export const armorProtection = (actor, locType, aspect, side = "") => protectionSum(coveringArmor(actor, locType, side), aspect);
