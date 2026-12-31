/** Looting a corpse (helpers/loot.mjs): which items can be taken and how long things take. Pure data. */

/** The item types a player can take from a corpse: gear, weapons, missile weapons, armor and containers (a container counts as one item and goes with its contents). Never natural weapons or natural armor (rules/loot.mjs isProtectedItem), skills, traits, injuries or spells. */
export const LOOT_ITEM_TYPES = ["gear", "potion", "weapon", "missile", "armor", "container"];

/** The status that makes a living body lootable too (Foundry's own status, put on by a failed Shock or Stun test and by a character at Condition 0). */
export const LOOT_STATUS = "unconscious";

/** A lock on a corpse runs out this long after the last thing done with it (a closed window, a lost connection), in milliseconds. */
export const LOOT_LEASE_MS = 120000;

/** The first search of a corpse takes this long; the items appear one by one at random moments in it, in milliseconds. */
export const LOOT_SCAN_MS = 10000;

/** Taking one item takes this long, in milliseconds. */
export const LOOT_TAKE_MS = 3000;
