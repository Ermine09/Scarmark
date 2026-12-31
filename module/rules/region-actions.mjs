/** Which tokens set a region behavior off, and whether a "once" behavior is used up. Pure. */
import { REGION_WHO, REGION_ONCE, REGION_SEGMENTS } from "../config/index.mjs";

/**
 * Whether the actor of a token is one the behavior is for.
 *
 * @param {string} who a key of REGION_WHO
 * @param {{type: string, hasPlayerOwner?: boolean}} actor
 */
export function whoMatches(who, actor) {
  const rule = REGION_WHO[who];
  if (!rule) return false;
  if (rule.owner === "player" && !actor.hasPlayerOwner) return false;
  if (rule.owner === "none" && actor.hasPlayerOwner) return false;
  return !rule.types || rule.types.includes(actor.type);
}

/** Whether a behavior is used up: it is only for once and it is marked spent. */
export const isSpent = (frequency, spent) => Boolean(spent) && frequency === REGION_ONCE;

/** The kinds of segment of a move, in order, from the segments Foundry reports ([{ type }]), or null when the event has none. */
const segmentTypes = (segments) => (Array.isArray(segments) && segments.length ? segments.map(segment => Number(segment?.type)) : null);

/**
 * The waypoints a token has passed in a move event, which is what Foundry v13 and later want the segments worked out from (`event.data.segments` is deprecated and gone in v15). Null when the event carries none.
 *
 * @param {{movement?: {passed?: {waypoints?: object[]}}}} data the data of a region move event
 * @returns {object[]|null}
 */
export function passedWaypoints(data) {
  const waypoints = data?.movement?.passed?.waypoints;
  return Array.isArray(waypoints) && waypoints.length ? waypoints : null;
}

/** Whether a move comes to rest inside the region after going into it: some segment goes in and the last one does not come out. Null when the move has no segments to read. */
export function moveStopsInside(segments) {
  const types = segmentTypes(segments);
  return types ? types.includes(REGION_SEGMENTS.enter) && types.at(-1) !== REGION_SEGMENTS.exit : null;
}

/** Whether a move goes into the region and out of it again: a segment that goes in is followed by one that comes out, and the move ends outside. Null when the move has no segments to read. */
export function movePassesThrough(segments) {
  const types = segmentTypes(segments);
  return types ? types.at(-1) === REGION_SEGMENTS.exit && types.includes(REGION_SEGMENTS.enter) : null;
}
