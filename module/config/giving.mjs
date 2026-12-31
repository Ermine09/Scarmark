/** Giving an item to a character somebody else owns (helpers/giving.mjs): who can be given things and how long the owner has to answer. Pure data. */

/** The actor types that can be given an item (they have an inventory and an owner who can say yes: the player of a character, the GM for an NPC). */
export const GIVE_ACTOR_TYPES = ["character", "npc"];

/** How long the owner has to answer an offer (milliseconds); after that the offer counts as declined. */
export const GIVE_WAIT_MS = 60_000;
