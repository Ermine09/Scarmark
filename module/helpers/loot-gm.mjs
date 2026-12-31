/**
 * Looting a corpse, the GM's side. The GM's client does every transfer (a player owns neither the body nor, for a body that is not theirs, may even read its items), so a player asks through three user queries (helpers/gm-relay.mjs): lootStart takes the lock and answers with the items, lootTake moves one item into the player's character, lootEnd lets the body go. The lock is a flag on the body's actor ({ userId, sessionId, openedAt, expiresAt }) that runs out LOOT_LEASE_MS after the last thing done with it, so a closed window or a lost connection frees the body again. Requests for one body are handled one after the other, so two players asking at once get an answer each: the first wins. Every answer is { ok: true, ... } or { ok: false, reason }.
 */
import { FLAGS, QUERIES } from "../constants.mjs";
import { LOOT_ITEM_TYPES, LOOT_LEASE_MS, LOOT_STATUS } from "../config/index.mjs";
import { conditionOfBody, isLootable, lootEntries, newLock, renewedLock, canStartLoot, sessionState } from "../rules/index.mjs";
import { documentFor, inTurn, askerOf, ownedCharacter, asPlayer, refusal, transferFailed } from "./gm-relay.mjs";

import { containerTransfer, locked } from "./inventory.mjs";

/** The token document and its actor, for a request about a body. */
async function bodyOf(tokenUuid) {
  const token = await documentFor(tokenUuid, document => document?.documentName === "Token" && !!document.actor);
  return { token, actor: token.actor };
}

/** The preamble of a request about a body: who asked, which body, then `run({ user, token, actor })` in its turn. Refused with "failed" when nobody is known. */
async function request(payload, options, run) {
  const user = askerOf(options, payload);
  const { token, actor } = await bodyOf(payload.tokenUuid);
  if (!user) return refusal("failed");
  return inTurn(actor.uuid, () => run({ user, token, actor }));
}

const lockOf = (actor) => actor.getFlag(FLAGS.scope, FLAGS.lootLock);
const entriesOf = (actor) => lootEntries(actor.items.contents, LOOT_ITEM_TYPES);


/** Take the lock on a body and list what can be taken. Refused: a body that is not at Condition 0, one the user owns, one somebody else holds (reason "locked"). */
export async function lootStart(payload = {}, options) {
  return request(payload, options, async ({ user, token, actor }) => {
    if (actor.type === "container" || !isLootable(conditionOfBody(actor.system), actor.statuses?.has(LOOT_STATUS))) return refusal("notLootable");
    if (actor.testUserPermission(user, "OWNER")) return refusal("own");
    const now = Date.now();
    if (!canStartLoot(lockOf(actor), now, user.id)) return refusal("locked");
    const lock = newLock({ userId: user.id, sessionId: foundry.utils.randomID(), now, lease: LOOT_LEASE_MS });
    await actor.setFlag(FLAGS.scope, FLAGS.lootLock, lock);
    return { ok: true, sessionId: lock.sessionId, name: token.name ?? actor.name, items: entriesOf(actor) };
  });
}

/** Move one item (a container with its contents) from the body to a character of the user, and keep the lock alive. Refused: a lock that ran out or is not the user's, an item that is not on the list, a character the user does not own. A transfer that fails changes nothing (containerTransfer puts everything back). */
export async function lootTake(payload = {}, options) {
  return request(payload, options, async ({ user, actor }) => {
    const state = sessionState(lockOf(actor), Date.now(), user.id, payload.sessionId);
    if (state !== "ok") return refusal(state);
    if (!entriesOf(actor).some(entry => entry.id === payload.itemId)) return refusal("gone");
    const target = await ownedCharacter(payload.targetUuid, user);
    if (!target) return refusal("badTarget");
    try {
      await locked([actor, target], () => containerTransfer(actor, target, payload.itemId));
    } catch (error) {
      console.warn("Scarmark | looting: the transfer failed", error);
      return transferFailed(error);
    }
    // The item has moved: a lease that cannot be renewed only runs out sooner, so the take still counts.
    try {
      await actor.setFlag(FLAGS.scope, FLAGS.lootLock, renewedLock(lockOf(actor), Date.now(), LOOT_LEASE_MS));
    } catch (error) {
      console.warn("Scarmark | looting: the lock could not be renewed", error);
    }
    return { ok: true, items: entriesOf(actor) };
  });
}

/** Let the body go: the lock is removed when it is this user's session (a lock that already ran out or went to somebody else is left alone). */
export async function lootEnd(payload = {}, options) {
  return request(payload, options, async ({ user, actor }) => {
    const lock = lockOf(actor);
    if (lock?.userId === user.id && lock.sessionId === payload.sessionId) await actor.unsetFlag(FLAGS.scope, FLAGS.lootLock);
    return { ok: true };
  });
}

/** The three looting requests as a player's client makes them (null when no GM is there, the player is told). */
export const requestLootStart = asPlayer(lootStart, QUERIES.lootStart);
export const requestLootTake = asPlayer(lootTake, QUERIES.lootTake);
export const requestLootEnd = asPlayer(lootEnd, QUERIES.lootEnd);
