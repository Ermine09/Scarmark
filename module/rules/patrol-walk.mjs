/**
 * Patrol walk: direction choice, visit memory, reservations, speed and stops.
 * Pure: no Foundry globals. Random numbers come in as arguments.
 *
 * The runner (helpers/patrol-runner.mjs) measures the free distance per direction (walls, traps, scene edge, the circle of a one-location path, other guards) and keeps the visit counts and reservations; this module weighs the directions, picks one and says how far to walk, how fast and how long to stop.
 */

import { PATROL_DIRECTIONS, PATROL_REVERSE_WEIGHT } from "../config/index.mjs";
import { angleDifference } from "./patrol-geometry.mjs";

/**
 * The candidate directions: evenly spaced around the circle.
 *
 * @returns {number[]} array of PATROL_DIRECTIONS angles in degrees
 */
export function directionCandidates() {
  const step = 360 / PATROL_DIRECTIONS;
  return Array.from({ length: PATROL_DIRECTIONS }, (_, i) => i * step);
}

/**
 * Weight of one direction: closeness to heading x free distance x inverse visit count x not reserved.
 *
 * @param {number} direction candidate direction (degrees)
 * @param {number} heading current heading (degrees)
 * @param {number} freeDistance how far the guard can go in this direction
 * @param {number} visitCount how many times the target cell was visited (0 or more)
 * @param {boolean} reserved whether another guard has reserved the end point
 * @returns {number} the weight (0 or more; 0 means blocked)
 */
export function directionWeight(direction, heading, freeDistance, visitCount, reserved) {
  if (freeDistance <= 0 || reserved) return 0;
  const headingFactor = PATROL_REVERSE_WEIGHT + (1 - PATROL_REVERSE_WEIGHT) * (1 - Math.abs(angleDifference(heading, direction)) / 180);
  const visitFactor = 1 / (1 + visitCount);
  return headingFactor * freeDistance * visitFactor;
}

/**
 * Choose one direction by weighted random selection.
 * Returns null if all weights are 0 (fully blocked).
 *
 * @param {number[]} directions array of candidate directions (degrees)
 * @param {number[]} weights array of weights (same length as directions)
 * @param {number} random01 a random number in [0, 1)
 * @returns {number | null} the chosen direction, or null if all blocked
 */
export function chooseDirection(directions, weights, random01) {
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return null;
  let threshold = random01 * totalWeight;
  for (let i = 0; i < directions.length; i++) {
    threshold -= weights[i];
    if (threshold < 0) return directions[i];
  }
  return directions[directions.length - 1];
}

/**
 * The cell of the visit memory a position is in (the runner counts visits per cell).
 *
 * @param {{x: number, y: number}} position the position
 * @param {number} cellSize the size of a cell, in the unit of the position
 * @returns {string} the cell key
 */
export function cellKey(position, cellSize) {
  return `${Math.floor(position.x / cellSize)},${Math.floor(position.y / cellSize)}`;
}

/**
 * Speed in pixels per second: Move x multiplier x distancePixels / COMBAT_ROUND_SECONDS x timeScale.
 * The runner passes the scene's pixels per unit and PATROL_TIME_SCALE.
 *
 * @param {number} moveMetres actor's Move (metres per round)
 * @param {number} multiplier speed multiplier (from patrol settings)
 * @param {number} distancePixels pixels per scene unit
 * @param {number} roundSeconds seconds per combat round
 * @param {number} timeScale time scale multiplier
 * @returns {number} speed in pixels per second
 */
export function computeSpeed(moveMetres, multiplier, distancePixels, roundSeconds, timeScale) {
  if (moveMetres <= 0) return 0;
  return moveMetres * multiplier * distancePixels / roundSeconds * timeScale;
}

/**
 * Speed in pixels per second by the basis of the settings: "foundry" = the multiplier times the speed of a dragged token, "move" = computeSpeed. A creature with Move 0 (no legs, or held fast by a trap) does not walk on either basis, and a multiplier of 0 is standing still.
 *
 * @param {"foundry"|"move"} basis movement.speedBasis (anything else counts as "foundry")
 * @param {number} multiplier speed multiplier (from patrol settings)
 * @param {number} tokenSpeed pixels per second of a token dragged across the map (Foundry's default movement speed)
 * @param {number} moveSpeed pixels per second at the creature's Move (computeSpeed with a multiplier of 1)
 * @returns {number} speed in pixels per second
 */
export function patrolSpeed(basis, multiplier, tokenSpeed, moveSpeed) {
  if (!(moveSpeed > 0) || !(multiplier > 0)) return 0;
  return (basis === "move" ? moveSpeed : tokenSpeed) * multiplier;
}

/**
 * Whether to stop after this segment.
 *
 * @param {number} stopChance stop chance (0-100)
 * @param {number} random01 a random number in [0, 1)
 * @returns {boolean} true if the guard stops
 */
export function shouldStop(stopChance, random01) {
  return random01 * 100 < stopChance;
}

/**
 * Stop duration in seconds.
 *
 * @param {number} minSec minimum seconds
 * @param {number} maxSec maximum seconds
 * @param {number} random01 a random number in [0, 1)
 * @returns {number} stop duration in seconds
 */
export function stopDuration(minSec, maxSec, random01) {
  return minSec + random01 * (maxSec - minSec);
}

/**
 * Distance to walk in the chosen direction: a random part of the free distance, at least one segment.
 *
 * @param {number} freeDistance maximum distance available
 * @param {number} segmentLength length of one segment, in the same unit
 * @param {number} random01 a random number in [0, 1)
 * @returns {number} distance to walk
 */
export function walkDistance(freeDistance, segmentLength, random01) {
  const minDist = Math.min(segmentLength, freeDistance);
  return minDist + random01 * (freeDistance - minDist);
}

/**
 * Whether a token walks through traps without setting them off: its patrol is on (token flag `patrol`) and its actor is intangible (Nehmotnost). helpers/trap-trigger.mjs asks before a trap goes off.
 *
 * @param {{active?: boolean} | null | undefined} patrolFlag the token's flag `patrol`
 * @param {object | null | undefined} patrol the settings of the token (helpers/patrol-settings.mjs patrolSettings: its actor's style under its own)
 * @returns {boolean}
 */
export function walksThroughTraps(patrolFlag, patrol) {
  return patrolFlag?.active === true && patrol?.movement?.intangible === true;
}

/**
 * Whether a trap is in the way of a guard on patrol (docs/PATROLS.md "Traps"): only one the guard knows that cannot be passed (`passable` off: a pit with spikes), which it walks around. A trap it does not know it walks into and the trap goes off by its own rules (its notice and avoid rolls are the trap's); one it knows that can be passed it walks over, and it does not go off.
 *
 * @param {{passable?: boolean}} trap the settings of the trap (its actor's system)
 * @param {boolean} guardKnows whether the guard knows the trap (helpers/trap-knowledge.mjs)
 * @returns {boolean}
 */
export function trapBlocksGuard(trap, guardKnows) {
  return guardKnows === true && trap?.passable === false;
}
