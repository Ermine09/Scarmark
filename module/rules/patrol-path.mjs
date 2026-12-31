/**
 * Patrol path (docs/PATROLS.md "Path"): the locations a guard walks between, set by the GM on the map. Pure: no Foundry globals.
 *
 * One location: the guard wanders inside a circle around it. Two or more: it walks from one to the next (a straight line when it is free, else around what is in the way). With three or more the GM picks how the end is handled: back and forth (a-b-c-b-a-b-c) or a circle (a-b-c-a-b-c).
 */

import { PATROL_PATH_DEFAULTS, PATROL_PATH_LOOPS } from "../config/index.mjs";

/**
 * A path as stored (a token flag), with every missing or bad part replaced by its default.
 *
 * @param {object|null|undefined} raw the stored path
 * @returns {{points: Array<{x: number, y: number}>, loop: string, diameter: number, random: boolean, color: number|null}} `random`: the locations are kept but the guard wanders freely; `color`: the route's colour, picked once and then kept (null until it is)
 */
export function normalizePath(raw) {
  const points = (Array.isArray(raw?.points) ? raw.points : []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map(p => ({ x: p.x, y: p.y }));
  const diameter = Number(raw?.diameter);
  return {
    points,
    loop: PATROL_PATH_LOOPS.includes(raw?.loop) ? raw.loop : PATROL_PATH_DEFAULTS.loop,
    diameter: Number.isFinite(diameter) && diameter > 0 ? diameter : PATROL_PATH_DEFAULTS.diameter,
    random: raw?.random === true,
    color: validColor(raw?.color)
  };
}

/** A stored route colour (a whole number from 0 to 0xffffff), else null. */
const validColor = value => (Number.isInteger(value) && value >= 0 && value <= 0xffffff ? value : null);

/**
 * What a path asks of the guard.
 *
 * @param {{points: Array}|null|undefined} path
 * @returns {"none"|"area"|"route"} no locations or the path switched to random (the ordinary wandering), one (wander around it), two or more (walk between them)
 */
export function pathKind(path) {
  const count = path?.points?.length ?? 0;
  if (count === 0 || path?.random === true) return "none";
  return count === 1 ? "area" : "route";
}

/**
 * How a guard moves: "path" (it follows its locations) or "random" (it wanders freely; also what a guard without locations does).
 *
 * @param {{points: Array, random?: boolean}|null|undefined} path
 * @returns {"path"|"random"}
 */
export const routeMode = path => (pathKind(path) === "none" ? "random" : "path");

/**
 * The location after the one the guard is at.
 *
 * @param {{index: number, step: 1|-1}} at the location it is walking to (index) and the way along the list (step)
 * @param {number} count how many locations there are (2 or more)
 * @param {"backForth"|"circle"|"random"} loop how the end of the list is handled; "random" picks any other location
 * @param {() => number} [random] a random number in [0, 1), asked only for "random" (without it the first other location)
 * @returns {{index: number, step: 1|-1}}
 */
export function nextWaypoint({ index, step }, count, loop, random = () => 0) {
  if (loop === "random") return { index: (index + 1 + Math.floor(random() * (count - 1))) % count, step: 1 };
  if (loop === "circle") return { index: (index + 1) % count, step: 1 };
  let next = index + step;
  let direction = step;
  if (next < 0 || next >= count) {
    direction = -step;
    next = index + direction;
  }
  return { index: next, step: direction };
}

/**
 * The index of the location nearest to a point (where a guard starts its route).
 *
 * @param {Array<{x: number, y: number}>} points
 * @param {{x: number, y: number}} from
 * @returns {number}
 */
export function nearestWaypoint(points, from) {
  let best = 0;
  let bestDistance = Infinity;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
}

/**
 * The letter that names a location on the map and in the tab: A to Z, then A2 to Z2 and so on.
 *
 * @param {number} index
 * @returns {string}
 */
export function waypointLabel(index) {
  const round = Math.floor(index / 26);
  return String.fromCharCode(65 + index % 26) + (round ? String(round + 1) : "");
}

/** The colours of the first routes (hex numbers), bright on the dark map: no red (the alert colour) and none close to another. */
const ROUTE_COLORS = [0xffb000, 0x2ec4e6, 0x5bd75b, 0xe65bd0, 0x6f8cff, 0xc8e03a, 0xa77bff, 0x2fd6a8];

/** The turn of the hue between one generated colour and the next (the golden angle, so no two are near each other however many there are), and the hues left out because they read as the red of the alert cones. */
const HUE_STEP = 137.508;
const RED_BAND = 25;

/** A hex number from a hue (degrees) at the saturation and lightness of the palette. */
function hueToHex(hue) {
  const s = 0.75;
  const l = 0.6;
  const a = s * Math.min(l, 1 - l);
  const channel = n => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (channel(0) << 16) | (channel(8) << 8) | channel(4);
}

/** The colour (hex number) of the route that comes `index`th: the palette first, then one colour more for each, hues apart by the golden angle and never red. */
function colorAt(index) {
  if (index < ROUTE_COLORS.length) return ROUTE_COLORS[index];
  let hue = (60 + (index - ROUTE_COLORS.length) * HUE_STEP) % 360;
  if (hue < RED_BAND || hue > 360 - RED_BAND) hue = (hue + 2 * RED_BAND) % 360;
  return hueToHex(hue);
}

/**
 * The colour a new route gets: the first of the palette that no other route uses, then generated ones (never red). Picked once, when the route is made, and stored with it, so it never changes when routes come and go.
 *
 * @param {number[]} used the colours of the routes already on the scene
 * @returns {number} a hex number
 */
export function pickRouteColor(used = []) {
  const taken = new Set(used);
  for (let index = 0; ; index++) {
    const color = colorAt(index);
    if (!taken.has(color)) return color;
  }
}

/** A hex number as a css colour. */
const css = hex => `#${hex.toString(16).padStart(6, "0")}`;

/**
 * The colour of the route of a token: the one stored with the route (`stored`, picked when it was made). A route from before that was stored has none yet: its place among the routes of the scene (`routeIds`, the ids of all of them) picks one for now, and a token with no route a colour from its id.
 *
 * @param {string} tokenId
 * @param {string[]} [routeIds] the ids of the tokens that have a route
 * @param {number|null} [stored] the colour kept in the route
 */
export function routeColor(tokenId, routeIds = [], stored = null) {
  const kept = validColor(stored);
  if (kept !== null) return { hex: kept, css: css(kept) };
  const rank = [...new Set(routeIds)].sort().indexOf(tokenId);
  let hex;
  if (rank >= 0) hex = colorAt(rank);
  else {
    let hash = 2166136261;
    for (const char of String(tokenId ?? "")) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
    hex = ROUTE_COLORS[hash % ROUTE_COLORS.length];
  }
  return { hex, css: css(hex) };
}
