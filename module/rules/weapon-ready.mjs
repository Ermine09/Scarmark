/**
 * Which weapons and missiles are equipped (since 1.4.10): only those are listed on the Combat tab and offered in a fight; the rest stays in the inventory. Equipped means carried, not packed in a container and marked as equipped; a natural weapon (fists, a bite) needs no equipping. Pure.
 */
import { isPolearm } from "./names.mjs";

/** Is the item a part of the body (a weapon with the Natural box, or durability 0): it cannot be put away. */
export const isNaturalWeapon = (item) => item?.type === "weapon" && (item.system?.natural === true || Number(item.system?.quality ?? 1) <= 0);

/**
 * Does the owner have this weapon or missile at the ready?
 *
 * @param {{type: string, system: object}} item a weapon or a missile
 * @param {boolean} contained whether it is packed in one of the owner's containers
 */
export const weaponIsReady = (item, contained) => isNaturalWeapon(item)
  || (Boolean(item.system?.carried) && !contained && item.system.equipped !== false);

/** Can the weapon be worn concealed: a polearm and a body part cannot. */
export const canBeConcealed = (item) => item?.type === "weapon" && !isNaturalWeapon(item) && !isPolearm(item);

/**
 * Does an onlooker see this weapon: an equipped weapon that is not worn concealed (a polearm always shows). Missiles and natural weapons are never shown.
 *
 * @param {{type: string, system: object}} item
 * @param {boolean} contained whether it is packed in one of the owner's containers
 */
export const weaponIsSeen = (item, contained) => item.type === "weapon" && !isNaturalWeapon(item) && !(item.system.concealed && canBeConcealed(item)) && weaponIsReady(item, contained);

/** Does an onlooker see this container: one the owner carries, not one packed inside another (a backpack shows, the pouches in it do not). */
export const containerIsSeen = (item) => item.type === "container" && item.system.carried !== false && !item.system.container;
