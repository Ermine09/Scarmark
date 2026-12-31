/** Dropped items on the map, the part with no Foundry in it. */

import { ACTION_TRIGGER_PLACED } from "../config/index.mjs";

/** Whether an item can be dropped on the map: a carried object (config/loot.mjs DROP_ITEM_TYPES). */
export const isDroppable = (item, types) => types.includes(item?.type);

/**
 * How a pile looks on the map from what is in it (the lines of lootEntries): one thing shows as itself, several as a bag with the pile's own name, nothing as null (the pile goes away).
 *
 * @param {{name: string, img: string}[]} entries
 * @param {{name: string, img: string}} bag the name and picture of a pile of several things
 */
export function pileLook(entries, bag) {
  if (!entries.length) return null;
  if (entries.length === 1) return { name: entries[0].name, img: entries[0].img || bag.img };
  return { name: bag.name, img: bag.img };
}

/**
 * Whether a pile of dropped items has nothing left to justify keeping it: no lootable items on it, no actions of its own other than the "placed" ones it was given when it was made (they are done), no effects.
 *
 * @param {object[]} items the items counted by lootEntries (already filtered to DROP_ITEM_TYPES and the top level)
 * @param {object[]|undefined} actions the actor's own system.actions
 * @param {unknown[]} effects the actor's own effects
 */
export const isEmptyDropActor = (items, actions, effects) => !items.length && !(actions ?? []).some(action => action.when !== ACTION_TRIGGER_PLACED) && !effects.length;
