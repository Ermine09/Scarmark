/**
 * Patrol path, the Foundry side (docs/PATROLS.md "Path"): the locations of a token are kept in its flag `patrol`, key `path`: `{ points: [{ x, y }], loop, diameter }` (points are centres in scene pixels, `diameter` is in scene units). The pure rules are in rules/patrol-path.mjs; the dots on the map in helpers/patrol-path-markers.mjs.
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { normalizePath, pickRouteColor, routeColor } from "../rules/patrol-path.mjs";

/** The path of a token, complete (no locations when it has none). */
export const pathOf = token => normalizePath(token?.getFlag(SYSTEM_ID, FLAGS.patrol)?.path);

/** Write a whole path into the token's flag, keeping the rest of the flag (on/off, home, own style). */
async function writePath(token, path) {
  await token.setFlag(SYSTEM_ID, FLAGS.patrol, { ...token.getFlag(SYSTEM_ID, FLAGS.patrol), path });
}

/** The colours the routes of the other tokens of the token's scene already have. */
const colorsUsedBesides = token => (token.parent?.tokens ?? []).filter(other => other.id !== token.id).map(other => pathOf(other).color).filter(color => color !== null);

/** Add a location at the end of the token's path. The route gets its colour with its first location, and keeps it. */
export async function addPathPoint(token, point) {
  const path = pathOf(token);
  const color = path.color ?? pickRouteColor(colorsUsedBesides(token));
  await writePath(token, { ...path, color, points: [...path.points, { x: Math.round(point.x), y: Math.round(point.y) }] });
}

/**
 * Keep the colour of every route of a scene that was made before colours were stored: each keeps the one it shows now (its place among the routes), so nothing changes on the map, and it never changes afterwards.
 *
 * @param {Scene} scene
 * @returns {Promise<boolean>} whether anything was written
 */
export async function ensureRouteColors(scene) {
  const withRoute = scene.tokens.filter(token => pathOf(token).points.length > 0);
  const routeIds = withRoute.map(token => token.id);
  let wrote = false;
  for (const token of withRoute) {
    const path = pathOf(token);
    if (path.color !== null) continue;
    await writePath(token, { ...path, color: routeColor(token.id, routeIds).hex });
    wrote = true;
  }
  return wrote;
}

/** Take location `index` out of the token's path. */
export async function removePathPoint(token, index) {
  const path = pathOf(token);
  if (!(index >= 0 && index < path.points.length)) return;
  await writePath(token, { ...path, points: path.points.filter((_, i) => i !== index) });
}

/** Move location `index` to a new place. */
export async function movePathPoint(token, index, point) {
  const path = pathOf(token);
  if (!(index >= 0 && index < path.points.length)) return;
  await writePath(token, { ...path, points: path.points.map((p, i) => (i === index ? { x: Math.round(point.x), y: Math.round(point.y) } : p)) });
}

/** Give a token a copy of another token's whole path (its locations, how they are walked, the circle). */
export async function copyPath(from, to) {
  // The copy is a route of its own: it keeps its own colour, or gets one.
  const own = pathOf(to).color;
  await writePath(to, { ...pathOf(from), color: own ?? pickRouteColor(colorsUsedBesides(to)) });
}

/** Change how the path is walked (`loop`), the width of the circle one location is patrolled in (`diameter`, scene units), or whether the token follows it at all (`random`: it wanders freely and keeps its locations). */
export async function setPathOptions(token, { loop, diameter, random }) {
  const path = pathOf(token);
  await writePath(token, normalizePath({ ...path, ...(loop === undefined ? {} : { loop }), ...(diameter === undefined ? {} : { diameter }), ...(random === undefined ? {} : { random }) }));
}
