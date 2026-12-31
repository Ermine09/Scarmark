/** Equipping and unequipping weapons and missiles (the Gear tab and the Combat tab). */
import { isNaturalWeapon } from "../rules/index.mjs";

/** Equip: the item is carried, in no container and equipped. A stack stays one stack (arrows, two daggers). */
export async function equipWeapon(actor, item) {
  await item.update({ "system.equipped": true, "system.carried": true, "system.container": "" }, { scarmarkWear: true });
}

/** Unequip: it stays carried, in the inventory. A natural weapon stays. */
export async function unequipWeapon(actor, item) {
  if (!isNaturalWeapon(item)) await item.update({ "system.equipped": false });
}
