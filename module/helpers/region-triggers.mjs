/** What happens when a token sets off a region behavior of the system: the actions of the behavior run as the actor of that token. */
import { ACTION_TRIGGER_REGION, REGION_ONCE, REGION_WHEN, REGION_EVENTS, REGION_PASSED_THROUGH } from "../config/index.mjs";
import { QUERIES } from "../constants.mjs";
import { whoMatches, isSpent, moveStopsInside, movePassesThrough, passedWaypoints } from "../rules/index.mjs";
import { runActions } from "./item-actions.mjs";
import { doOrAskGM, gmDoes } from "./gm-relay.mjs";
import { markRegionSpent, pauseForAll } from "./combat/gm-update.mjs";

/** Mark a "once" behavior as spent. A player may not edit a region, so the GM does it (helpers/combat/gm-update.mjs). */
const spend = (behavior) => doOrAskGM(behavior, () => markRegionSpent(behavior), QUERIES.spendRegionBehavior, { uuid: behavior.uuid });

/** Pause the game for everybody. Only a GM can, so a player's client asks the GM (helpers/combat/gm-update.mjs). */
export const pauseGame = () => gmDoes(pauseForAll, QUERIES.pauseGame);

/** Tokens already reported as having no actor: each behavior listens to four events, so the same token would be logged over and over. */
const reportedNoActor = new Set();
function warnNoActor(event) {
  const id = event.data?.token?.uuid ?? event.data?.token?.id ?? "";
  if (reportedNoActor.has(id)) return;
  reportedNoActor.add(id);
  console.warn("Scarmark | a region event carries no token with an actor", event);
}

/**
 * The actor of the token in a region event that this user caused, or null. The event reaches every client and the one that moved the token runs the actions, so another user's event is theirs to handle; an event that carries no user or no token is logged (the shape of the event is not something this code controls). The region behaviors of a trap actor use it too (helpers/trap-trigger.mjs).
 */
export function actorOfOwnEvent(event) {
  if (!event.user) {
    console.warn("Scarmark | a region event carries no user, so nobody can be told apart as the one that moved", event);
    return null;
  }
  if (!event.user.isSelf) return null;
  const actor = event.data?.token?.actor ?? null;
  if (!actor) warnNoActor(event);
  return actor;
}

/** Tokens that went into a region in a move and have not stopped or come out yet, for "passed through": behavior and token -> the id of the move (true when the event carries none). Only the events of this user's own moves get here. */
const wentIn = new Map();

/** What identifies one token for one behavior: behavior and token. */
const tokenKey = (behavior, token) => `${behavior.uuid}|${token.uuid ?? token.id ?? token.actor?.uuid ?? ""}`;

/**
 * Whether this event is the end of a pass through: the token comes out of the region in the same move that went in. The move in is remembered; the end of a move inside the region (it stopped there) forgets it; the move out answers. A move out of a token that was inside before the move is not a pass through.
 */
function passedThrough(behavior, event) {
  const token = event.data.token;
  const key = tokenKey(behavior, token);
  const move = event.data.movement?.id ?? true;
  if (event.name === "tokenMoveIn") wentIn.set(key, move);
  if (event.name === "tokenEnter") wentIn.delete(key);
  if (event.name !== "tokenMoveOut") return false;
  const entered = wentIn.get(key);
  wentIn.delete(key);
  return entered !== undefined && (entered === true || move === true || entered === move);
}

/** Moves already answered, behavior and token and what it counted as -> when: "stopped on" and "passed through" can be read from two events of one move (the whole move with its segments, and the single events), and only the first one counts. */
const answered = new Map();
const REPEAT_MS = 1500;

/** Whether this behavior has not answered this token for this `when` a moment ago; remembers it now. */
function firstAnswer(behavior, event, when) {
  const token = event.data.token;
  const key = `${tokenKey(behavior, token)}|${when}`;
  const now = Date.now();
  for (const [other, at] of answered) if (now - at > REPEAT_MS) answered.delete(other);
  if (answered.has(key)) return false;
  answered.set(key, now);
  return true;
}

/**
 * The pieces a move is cut into by the region of the behavior (in, along, out), worked out from the waypoints the token passed with the token's own `segmentizeRegionMovementPath` (Foundry v13 and later). The deprecated `event.data.segments` is read only when the event carries no movement, so the warning never comes from a current Foundry. Null when there is nothing to read.
 *
 * @param {RegionBehavior} behavior
 * @param {{data: object}} event
 */
export function segmentsOfMove(behavior, event) {
  const { token, movement } = event.data ?? {};
  const waypoints = passedWaypoints({ movement });
  const region = behavior.parent ?? event.region;
  if (waypoints && region && typeof token?.segmentizeRegionMovementPath === "function") {
    try {
      return token.segmentizeRegionMovementPath(region, waypoints);
    } catch (err) {
      console.warn("Scarmark | the move of a token could not be cut into pieces by a region", err);
      return null;
    }
  }
  return movement ? null : event.data?.segments ?? null;
}

/**
 * Whether the event is the one the behavior's `when` waits for. "Stepped on" and "stepped off" are single events. "Stopped on" is the end of a move inside the region, from the whole move's segments or from Foundry's own enter event; "passed through" is a move that goes in and out again, from the segments or from the single events (the old way, which follows the moves by hand). The `when` of a trap actor's behavior is on the trap, not on the region behavior, so it is given.
 */
export function counts(behavior, event, when) {
  const segments = event.name === "tokenMove" ? segmentsOfMove(behavior, event) : null;
  if (when === REGION_PASSED_THROUGH) {
    if (event.name === "tokenMove") return movePassesThrough(segments) === true && firstAnswer(behavior, event, when);
    return passedThrough(behavior, event) && firstAnswer(behavior, event, when);
  }
  if (when === "stopped") {
    if (event.name === "tokenMove") return moveStopsInside(segments) === true && firstAnswer(behavior, event, when);
    return event.name === "tokenEnter" && firstAnswer(behavior, event, when);
  }
  return event.name === REGION_WHEN[when]?.event;
}

/**
 * A region event reached a behavior of the system. When it is the event its `when` says (stepped on, stopped on, passed through or stepped off), this user caused it and the token is one the behavior is for, the actions run as the token's actor. A "once" behavior that is spent does nothing; it is marked as spent first, and one that pauses the game does that before the actions run.
 *
 * @param {RegionBehavior} behavior
 * @param {{name: string, user: User, data: {token: TokenDocument}}} event
 */
export async function handleRegionEvent(behavior, event) {
  const { when, who, frequency, pause, spent } = behavior.system;
  if (!REGION_EVENTS.includes(event.name)) return;
  // The move of the tokens of other users is theirs to handle; "passed through" must follow every event of its own user's moves, so it looks at the event before the checks below.
  const actor = actorOfOwnEvent(event);
  if (!actor || !counts(behavior, event, when) || !whoMatches(who, actor) || isSpent(frequency, spent)) return;
  if (frequency === REGION_ONCE && !(await spend(behavior))) return;
  if (pause) await pauseGame();
  try {
    await runActions(behavior, ACTION_TRIGGER_REGION, { actor });
  } catch (err) {
    console.error("Scarmark | the actions of a region behavior failed", err);
  }
}
