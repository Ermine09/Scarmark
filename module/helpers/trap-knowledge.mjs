/**
 * Who knows a trap (docs/TRAPS.md): `knownBy` of a trap actor lists actors (their uuid) and users (`User.<id>`: the creatures of that user). A trap does not go off for one who knows it.
 */
import { FLAGS } from "../constants.mjs";
import { TRAP_KIND_RIGGED } from "../config/index.mjs";

/** The start of the entry of a user in `knownBy`. */
const USER_PREFIX = "User.";

/** The entry of a user in `knownBy`: for a GM all the creatures that have no player owner, for a player the actors that player owns. */
export const userEntry = userId => `${USER_PREFIX}${userId}`;

/** The user of an entry of `knownBy`, or null (an actor, or a user that is gone). */
export function userOfEntry(entry) {
  return typeof entry === "string" && entry.startsWith(USER_PREFIX) ? game.users?.get(entry.slice(USER_PREFIX.length)) ?? null : null;
}

/** Whether this user put the trap on the map (the flag `placedBy`): they disarm it with no roll. Not `knownBy`: a character that only noticed the trap is in it too. */
export const placedByMe = (trapActor) => trapActor?.getFlag?.(FLAGS.scope, FLAGS.placedBy) === game.user.id;

/**
 * Whether a user sees the token of a trap on the map (docs/TRAPS.md "Who sees it"): the GM always; everybody sees a rigged item (a thing lying about, whether or not they know it is rigged); a player sees a true trap when their entry is in `knownBy` (they placed it) or an actor they own is (their character placed or spotted it).
 *
 * @param {Actor|null|undefined} trapActor the trap actor
 * @param {User|null|undefined} user
 */
export function userSeesTrap(trapActor, user) {
  if (!user) return false;
  if (user.isGM || trapActor?.system?.kind === TRAP_KIND_RIGGED) return true;
  return (trapActor?.system?.knownBy ?? []).some(entry => entry === userEntry(user.id) || fromUuidSync(entry)?.testUserPermission?.(user, "OWNER") === true);
}

/**
 * Whether an actor knows a trap: it is in the trap's `knownBy`, or a user is whose creature it is (a GM's: one nobody of the players owns).
 *
 * @param {Actor|null|undefined} trapActor the trap actor
 * @param {Actor|null|undefined} actor the one that walks into it
 * @returns {boolean}
 */
export function knowsTrap(trapActor, actor) {
  if (!actor) return false;
  return (trapActor?.system?.knownBy ?? []).some(entry => {
    if (entry === actor.uuid) return true;
    const user = userOfEntry(entry);
    if (!user) return false;
    return user.isGM ? actor.hasPlayerOwner !== true : actor.testUserPermission?.(user, "OWNER") === true;
  });
}
