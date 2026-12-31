/**
 * Which settings a token patrols with (docs/PATROLS.md "Settings of a token"): the defaults, under the style of its actor, under the token's own style. Pure.
 */
import { patrolDefaults, PATROL_MOVEMENT_DEFAULTS, PATROL_SPEED_MIN, PATROL_SPEED_MAX, AWARENESS_LEVELS } from "../config/patrols.mjs";

const isPlain = value => value !== null && typeof value === "object" && !Array.isArray(value);

/** `base` with `layer` laid over it: objects merge key by key, everything else (numbers, strings, lists) is replaced. Neither argument changes. */
function laidOver(base, layer) {
  if (!isPlain(layer)) return base;
  const result = { ...base };
  for (const [key, value] of Object.entries(layer)) {
    if (value === undefined) continue;
    result[key] = isPlain(value) && isPlain(base[key]) ? laidOver(base[key], value) : structuredClone(value);
  }
  return result;
}

/**
 * The complete settings of a token: every default, the actor's style over it, the token's own style over that.
 *
 * @param {object|null|undefined} actorPatrol the actor's system.patrol
 * @param {object|null|undefined} ownSettings the token's own style, or none while it follows its actor
 * @returns {{movement: object, gaze: object, stops: object, awareness: string, profiles: object}}
 */
export function patrolSettingsOf(actorPatrol, ownSettings) {
  return laidOver(laidOver(patrolDefaults(), actorPatrol), ownSettings);
}

/**
 * The settings a guard walks with: `settings` (the merge above, kept whole when it is stored or copied) with the stops and the gaze of the alert level it is on, that is what the level sets over the movement-wide ones. A blank end of the stop length means a fixed length. Pure; `settings` does not change.
 *
 * @param {object} settings the complete settings (patrolSettingsOf)
 * @returns {object} the same settings with `stops` and `gaze` replaced by the level's
 */
export function effectiveSettings(settings) {
  const level = settings.profiles?.[settings.awareness];
  const stops = { ...laidOver(settings.stops, level?.stops) };
  if (!Number.isFinite(stops.maxSec)) stops.maxSec = stops.minSec;
  return { ...settings, stops, gaze: laidOver(settings.gaze, level?.gaze) };
}

/** The alert level after `level` (lazy, diligent, zealous, then lazy again); an unknown level goes to the first. */
export const nextAwareness = level => AWARENESS_LEVELS[(AWARENESS_LEVELS.indexOf(level) + 1) % AWARENESS_LEVELS.length];

/** The speed multiplier of the next leg: the one slider, or a random one between the two ends when the guard walks at random speeds. `random` gives a random number in [0, 1) (asked only when the speed is random). */
export function walkMultiplier(movement, random) {
  // A speed of 0 is standing still, not the slowest walk: it is never raised to the slider's minimum.
  if (movement?.speedRandom !== true) return Number(movement?.speed) <= 0 ? 0 : clampSpeed(movement?.speed);
  if (Number(movement.speedMin) <= 0 && Number(movement.speedMax) <= 0) return 0;
  const a = clampSpeed(movement.speedMin);
  const b = clampSpeed(movement.speedMax);
  return Math.min(a, b) + random() * Math.abs(b - a);
}

/** A patrolling speed multiplier: between the slowest and the fastest speed (PATROL_SPEED_MIN, PATROL_SPEED_MAX); anything that is not a number counts as the default. */
export function clampSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return PATROL_MOVEMENT_DEFAULTS.speed;
  return Math.min(PATROL_SPEED_MAX, Math.max(PATROL_SPEED_MIN, speed));
}

/**
 * The reactions of a cone with one parameter changed (a form cannot address one element of a stored list, so the whole list is written back). A negative or missing number counts as 0.
 *
 * @param {Array<{id: string, params?: object}>} list the stored reactions of the cone
 * @param {number} index the index in the stored list
 * @param {string} param the parameter's key
 * @param {number|string} value the new value
 * @returns {Array<{id: string, params?: object}>|null} a new list, or null when there is no such reaction
 */
export function withReactionParam(list, index, param, value) {
  const reaction = list?.[index];
  if (!reaction) return null;
  return list.map((entry, i) => (i === index ? { ...entry, params: { ...entry.params, [param]: Math.max(0, Number(value) || 0) } } : entry));
}
