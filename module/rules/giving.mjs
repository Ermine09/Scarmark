/** Giving an item to a character somebody else owns (helpers/giving.mjs): whether it may be given, and who is asked. Pure: no Foundry globals. */
import { INVENTORY_TYPES, GIVE_ACTOR_TYPES } from "../config/index.mjs";
import { isProtectedItem } from "./loot.mjs";
import { descendantsOf } from "./inventory.mjs";

/**
 * Why an item cannot be given to an actor; "" when it can. A container goes with everything in it, so one protected piece inside (a skill, a natural weapon or armor that stays with its character) stops the whole gift.
 *
 * @param {{source: {id: string}, target: {id: string, type: string}, item: {id: string, type: string}, items: object[]}} gift `items` are all the items of the giver (to find what is inside a container)
 * @returns {""|"same"|"targetType"|"type"|"protected"}
 */
export function giveProblem({ source, target, item, items }) {
  if (source.id === target.id) return "same";
  if (!GIVE_ACTOR_TYPES.includes(target.type)) return "targetType";
  if (!INVENTORY_TYPES.includes(item.type)) return "type";
  if ([item, ...descendantsOf(items, item.id)].some(isProtectedItem)) return "protected";
  return "";
}

/**
 * Who is asked whether an offer is accepted: the player that owns the receiving actor (the first one connected), and for an actor no player owns (an NPC) the GM. An actor that has owners among the players is never decided by the GM instead: when none of them is connected, nobody can answer.
 *
 * @param {{id: string, isGM: boolean, active: boolean, owns: boolean}[]} users every user, with whether they own the receiving actor
 * @returns {{id: string}|{reason: "offline"}}
 */
export function receiverOf(users) {
  const owners = users.filter(user => user.owns && !user.isGM);
  const pool = owners.length ? owners : users.filter(user => user.isGM);
  const online = pool.find(user => user.active);
  return online ? { id: online.id } : { reason: "offline" };
}
