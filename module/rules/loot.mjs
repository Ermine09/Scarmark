/** Looting a corpse, the part with no Foundry in it: who may loot what, the lock and its lease, the list of items and when they appear. */

import { descendantsOf } from "./inventory.mjs";
import { isNaturalWeapon } from "./weapon-ready.mjs";
import { QUALITY_PERMANENT } from "../config/index.mjs";

/** The Condition of an actor: the derived resource `system.resources.condition.value` (data/base-actor-schema.mjs), undefined when the actor has none. */
export const conditionOfBody = (system) => system?.resources?.condition?.value;

/** A body can be looted when it is unconscious (`unconscious`: the caller reads the status) or its Condition is used up (a number at or under 0: an actor with no Condition is not a body). */
export const isLootable = (condition, unconscious = false) => unconscious === true || (typeof condition === "number" && condition <= 0);

/** An item that only a GM may hand over or take away: a skill, a natural weapon (the Natural box, or durability 0) or Natural Armor (durability -1). It is part of the character, so no player can drop, give, loot or delete it. */
export const isProtectedItem = (item) => item?.type === "skill"
  || isNaturalWeapon(item)
  || (item?.type === "armor" && Number(item.system?.quality) === QUALITY_PERMANENT);

/** One line of the loot window per item that is on the body itself (not inside a container) and of a type that can be taken; a container says how many items it holds. */
export function lootEntries(items, types) {
  const inside = (item) => !!item.system?.container;
  return items
    .filter(item => types.includes(item.type) && !inside(item) && !isProtectedItem(item))
    .map(item => ({
      id: item.id,
      name: item.name,
      img: item.img ?? "",
      type: item.type,
      quantity: Number(item.system?.quantity ?? 1),
      contents: item.type === "container" ? descendantsOf(items, item.id).length : 0
    }));
}

/** A lock that is still in force at `now`: it exists and has not run out. */
const inForce = (lock, now) => !!lock && Number(lock.expiresAt) > now;

/** The lock a user takes on a body when they start looting it. */
export const newLock = ({ userId, sessionId, now, lease }) => ({ userId, sessionId, openedAt: now, expiresAt: now + lease });

/** The same lock, kept alive from `now` on (every take renews it). */
export const renewedLock = (lock, now, lease) => ({ ...lock, expiresAt: now + lease });

/** Whether this user may start looting: yes when nobody holds the body, the lock ran out, or it is their own (an earlier window of theirs was left open). */
export const canStartLoot = (lock, now, userId) => !inForce(lock, now) || lock.userId === userId;

/** What a user's session is worth against the lock now: "ok", "expired" (the lock ran out or is gone) or "notYours" (somebody else holds it, or another session of the same user does). */
export function sessionState(lock, now, userId, sessionId) {
  if (!lock || lock.userId !== userId || lock.sessionId !== sessionId) return inForce(lock, now) ? "notYours" : "expired";
  return inForce(lock, now) ? "ok" : "expired";
}

/** The moments (milliseconds after the start, ascending) at which the items show up in the first search: one random moment each, inside the scan. */
export const revealDelays = (count, scanMs, random) => Array.from({ length: count }, () => Math.floor(random() * scanMs)).sort((a, b) => a - b);
