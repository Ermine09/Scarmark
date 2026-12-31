/**
 * Patrol reactions: what each reaction does to the state.
 * Pure: no Foundry globals, no side effects.
 *
 * The runner (helpers/patrol-runner.mjs) calls one when its latch fires. Each returns the next state and the side effects for the runner to perform (pause the game, halt the guard). A new reaction is a function here, its entry in `REACTIONS` below and in PATROL_REACTIONS (config/patrols.mjs), and its lang keys.
 *
 * Reactions:
 * - pauseGame (active cone): pause the game, halt the guard
 * - investigate (passive cone): go suspicious, wait the delay, then look and walk to the spot
 */
import { PATROL_REACTIONS } from "../config/index.mjs";

/**
 * Result of a reaction: next state and side effects.
 *
 * @typedef {{ state: { state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }, effects: { pause?: boolean, halt?: boolean } }} ReactionResult
 */

/**
 * pauseGame reaction: active cone detection.
 * Pauses the game and halts the guard until the GM restarts it.
 * All reactions have the same signature for the catalogue interface.
 *
 * @returns {ReactionResult} next state and effects
 */
export function pauseGame() {
  return {
    state: { state: "halted", stoppedUntil: null, lastSeen: null },
    effects: { pause: true, halt: true }
  };
}

/**
 * investigate reaction: passive cone detection.
 * Guard stops, waits the delay, turns to look at the spot, walks there, looks around, and resumes.
 *
 * @param {{ state: string, stoppedUntil: number | null, lastSeen: {x: number, y: number} | null }} guardState the current state
 * @param {{x: number, y: number}} intruderPos where the intruder was seen
 * @param {{ delaySec?: number }} params reaction parameters
 * @param {number} now current time (milliseconds)
 * @returns {ReactionResult} next state and effects
 */
export function investigate(guardState, intruderPos, params, now) {
  const delaySec = params.delaySec ?? PATROL_REACTIONS.investigate.params.delaySec;
  const delayMs = delaySec * 1000;
  return {
    state: {
      state: "suspicious",
      stoppedUntil: now + delayMs,
      lastSeen: { x: intruderPos.x, y: intruderPos.y }
    },
    effects: {}
  };
}

/** The reactions by id (the keys of PATROL_REACTIONS). */
const REACTIONS = { pauseGame, investigate };

/**
 * Reaction function by id.
 *
 * @param {string} id reaction id
 * @returns {Function | null} the reaction function, or null if unknown
 */
export function reactionById(id) {
  return Object.hasOwn(REACTIONS, id) ? REACTIONS[id] : null;
}
