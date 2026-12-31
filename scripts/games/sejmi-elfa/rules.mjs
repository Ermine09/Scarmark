/**
 * Sejmi elfa: the calculations. Pure: no Foundry globals, no randomness (the random numbers are parameters), so the tests can fix them. The numbers come from config.mjs.
 */
import { SCATTER, PARTS, MISS, MASK_ALPHA_MIN } from "./config.mjs";

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** The radius of the circle a success lands in: the better the skill, the smaller, but never nothing. */
export const successRadius = (target, scatter = SCATTER) => scatter.success * (1 - target / 200);

/**
 * The ring around the aim point the shot lands in.
 * @param {"cs"|"ms"|"mf"|"cf"} level the outcome of the roll
 * @param {number} target the number the roll had to be at or under (the skill)
 * @returns {{inner: number, outer: number}} the two radii in pixels of the image (a success has an inner one of 0, a critical success both 0)
 */
export function shotRing(level, target, scatter = SCATTER) {
  const success = successRadius(target, scatter);
  if (level === "cs") return { inner: 0, outer: 0 };
  if (level === "ms") return { inner: 0, outer: success };
  if (level === "mf") return { inner: success, outer: success * scatter.failure };
  return { inner: scatter.fumble.min, outer: scatter.fumble.max };
}

/** How much the shots crowd round the aim point: the exponent of the distance (0.5 is even over a circle, more is closer to the aim). */
export const focus = (target, { base, extra, power } = SCATTER.focus) => base + extra * (target / 100) ** power;

/**
 * The place the shot lands: a point of the ring around the aim point, kept inside the image. `u` and `v` are two random numbers from 0 to 1 (the direction and the distance). The distance is `inner + (outer - inner) x v ^ power`: with a power over 1 most shots are close to the inner edge and few go far out.
 * @returns {{x: number, y: number}}
 */
export function landingPoint(aim, { inner, outer }, power, u, v, size) {
  const angle = u * 2 * Math.PI;
  const distance = inner + (outer - inner) * v ** power;
  return {
    x: clamp(Math.round(aim.x + Math.cos(angle) * distance), 0, size.width - 1),
    y: clamp(Math.round(aim.y + Math.sin(angle) * distance), 0, size.height - 1)
  };
}

/** The points of a shot: what the part is worth, unless the roll was a critical failure (the hit does not stick). */
export const shotPoints = (level, part) => (level === "cf" ? 0 : part.points);

/**
 * What the shot hit: the first part (in the order of the list) whose mask is opaque enough at the landing place.
 * @param {Object<string, number>} alphas the opacity (0-255) of every mask at that place, by part key
 * @returns {{key: string, label: string, points: number}} the part, or the miss when no mask is there
 */
export function partHit(alphas, parts = PARTS, alphaMin = MASK_ALPHA_MIN) {
  return parts.find(part => (alphas[part.key] ?? 0) >= alphaMin) ?? MISS;
}
