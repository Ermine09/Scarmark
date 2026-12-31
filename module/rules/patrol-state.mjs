import { PATROL_WAIT_STATUSES, PATROL_END_STATUSES } from "../config/index.mjs";

/**
 * Patrol state machine of one guard (docs/PATROLS.md "State machine"): walking, stopped, suspicious, looking, investigating, arrived. Pure: each function takes the state (and the time or position) and returns the next state; the runner (helpers/patrol-runner.mjs) calls them every tick and decides the timing of looking. The reactions (patrol-reactions.mjs) give the state a sighting leads to.
 *
 * - walking -> stopped -> walking (random stops)
 * - walking|stopped --passive--> suspicious (delay) -> looking (turn to the point) -> investigating (walk there) -> arrived -> stopped -> walking
 * - any --active--> halted (the runner forgets the guard; its token flag is switched off)
 */

/**
 * Create the initial state: walking.
 *
 * @returns {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} the initial state
 */
export function initialState() {
  return { state: "walking", stoppedUntil: null, lastSeen: null };
}

/**
 * Whether the guard is in a state where it can spot intruders.
 *
 * @param {string} state the current state
 * @returns {boolean} true if spotting is active
 */
export function isSpotting(state) {
  return ["walking", "stopped"].includes(state);
}

/**
 * One step of the latch of an intruder and a cone: a reaction fires once when the intruder is in the cone, and again only after it has left that cone.
 *
 * @param {boolean} fired whether the latch has fired since the intruder came into the cone
 * @param {boolean} inCone whether the intruder is in the cone now
 * @returns {{fire: boolean, fired: boolean}} whether to fire now, and the latch's new state
 */
export function latchStep(fired, inCone) {
  if (!inCone) return { fire: false, fired: false };
  return { fire: !fired, fired: true };
}

/**
 * State after a random stop ends (time reached).
 *
 * @param {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} guardState the current state
 * @param {number} now current time (milliseconds)
 * @returns {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null } | null} next state, or null if no transition
 */
export function afterStop(guardState, now) {
  if (guardState.state === "stopped" && guardState.stoppedUntil !== null && now >= guardState.stoppedUntil) {
    return { state: "walking", stoppedUntil: null, lastSeen: null };
  }
  return null;
}

/**
 * State after arriving at the investigation point.
 *
 * @param {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} guardState the current state
 * @param {{x: number, y: number}} guardPos the guard's position
 * @param {number} arrivalThreshold how close counts as arrived, in the unit of the positions
 * @returns {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null } | null} next state, or null if not arrived
 */
export function afterArrival(guardState, guardPos, arrivalThreshold = 1) {
  if (guardState.state === "investigating" && guardState.lastSeen) {
    const dx = guardPos.x - guardState.lastSeen.x;
    const dy = guardPos.y - guardState.lastSeen.y;
    if (Math.sqrt(dx * dx + dy * dy) <= arrivalThreshold) {
      return { state: "arrived", stoppedUntil: null, lastSeen: null };
    }
  }
  return null;
}

/**
 * State after a suspicious delay ends.
 *
 * @param {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} guardState the current state
 * @param {number} now current time (milliseconds)
 * @returns {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null } | null} next state, or null if delay not over
 */
export function afterSuspiciousDelay(guardState, now) {
  if (guardState.state === "suspicious" && guardState.stoppedUntil !== null && now >= guardState.stoppedUntil) {
    return { state: "looking", stoppedUntil: null, lastSeen: guardState.lastSeen };
  }
  return null;
}

/**
 * State after looking at the last seen point completes.
 * The runner decides when the gaze has turned enough.
 *
 * @param {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} guardState the current state
 * @returns {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} next state
 */
export function afterLooking(guardState) {
  if (guardState.state === "looking") {
    return { state: "investigating", stoppedUntil: null, lastSeen: guardState.lastSeen };
  }
  return guardState;
}

/**
 * What the statuses of a guard allow its patrol: "end" when it is asleep, unconscious or dead (it cannot patrol any more), "wait" when it is prone (it stands where it is until it stands up), "" when it patrols. The worse one wins.
 *
 * @param {Iterable<string>|null|undefined} statuses the status ids of the actor
 * @returns {"end"|"wait"|""}
 */
export function patrolHold(statuses) {
  const ids = new Set(statuses ?? []);
  if (PATROL_END_STATUSES.some((id) => ids.has(id))) return "end";
  return PATROL_WAIT_STATUSES.some((id) => ids.has(id)) ? "wait" : "";
}
