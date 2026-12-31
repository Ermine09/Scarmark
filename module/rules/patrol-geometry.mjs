/**
 * Patrol geometry: angle normalization, point-in-sector tests, and cone checks.
 * Pure: no Foundry globals, no random numbers.
 *
 * The runner (helpers/patrol-runner.mjs) tests an intruder's sample points against a guard's cones with them. Positions and lengths are in one unit (the runner uses pixels).
 */

/**
 * Normalize an angle to [0, 360).
 *
 * @param {number} degrees any angle
 * @returns {number} the equivalent angle in [0, 360)
 */
export function normalizeAngle(degrees) {
  const normalized = degrees % 360;
  return normalized < 0 ? normalized + 360 : (normalized === 0 ? 0 : normalized);
}

/**
 * Shortest angular difference from angle1 to angle2 (signed: -180 to 180).
 *
 * @param {number} angle1 starting angle (degrees)
 * @param {number} angle2 ending angle (degrees)
 * @returns {number} difference in degrees, in [-180, 180]
 */
export function angleDifference(angle1, angle2) {
  const diff = normalizeAngle(angle2 - angle1);
  return diff > 180 ? diff - 360 : diff;
}

/**
 * Whether a point is inside a sector (a cone): origin at (cx, cy), facing `heading`,
 * spanning `angle` degrees, extending `range` units.
 *
 * @param {{x: number, y: number}} point the point to test
 * @param {{x: number, y: number}} center the cone origin
 * @param {number} heading the center direction of the cone (degrees)
 * @param {number} angle the cone width (degrees, 0-360)
 * @param {number} range the cone length
 * @returns {boolean} true if the point is inside the sector
 */
export function pointInSector(point, center, heading, angle, range) {
  if (angle <= 0 || range <= 0) return false;
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance > range) return false;
  if (angle >= 360) return true;
  const pointAngle = Math.atan2(dy, dx) * 180 / Math.PI;
  const diff = Math.abs(angleDifference(heading, pointAngle));
  return diff <= angle / 2;
}

/**
 * The 5 sample points of a token: center and four corners.
 * Any of them in a cone means the token is seen.
 *
 * @param {{x: number, y: number, width: number, height: number}} token its top-left corner and size
 * @returns {{x: number, y: number}[]} array of 5 points
 */
export function tokenSamplePoints(token) {
  const { x, y, width, height } = token;
  const halfW = width / 2;
  const halfH = height / 2;
  return [
    { x: x + halfW, y: y + halfH },
    { x, y },
    { x: x + width, y },
    { x, y: y + height },
    { x: x + width, y: y + height }
  ];
}

/**
 * Test which cone (if any) detects an intruder: active before passive.
 * Returns "active" if any sample point is in the active cone, else "passive" if
 * any point is in the passive cone, else null.
 *
 * @param {{x: number, y: number}[]} samplePoints the intruder's sample points
 * @param {{x: number, y: number}} guardCenter the guard's position
 * @param {number} gazeAngle the guard's gaze direction (degrees)
 * @param {{angle: number, range: number}} activeCone active cone settings
 * @param {{angle: number, range: number}} passiveCone passive cone settings
 * @returns {"active" | "passive" | null} which cone detected the intruder, or null
 */
export function testCones(samplePoints, guardCenter, gazeAngle, activeCone, passiveCone) {
  for (const point of samplePoints) {
    if (pointInSector(point, guardCenter, gazeAngle, activeCone.angle, activeCone.range)) {
      return "active";
    }
  }
  for (const point of samplePoints) {
    if (pointInSector(point, guardCenter, gazeAngle, passiveCone.angle, passiveCone.range)) {
      return "passive";
    }
  }
  return null;
}

const toRad = degrees => degrees * Math.PI / 180;
export const toDeg = radians => radians * 180 / Math.PI;
export const unit = degrees => ({ x: Math.cos(toRad(degrees)), y: Math.sin(toRad(degrees)) });
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const centreOf = (token, pos = token) => ({ x: pos.x + token.width / 2, y: pos.y + token.height / 2 });
export const topLeftOf = (token, centre) => ({ x: centre.x - token.width / 2, y: centre.y - token.height / 2 });
export const radiusOf = token => Math.min(token.width, token.height) / 2;

/** How far a ray from `from` along `dir` (a unit vector) runs inside the box; 0 when `from` is outside it. */
export function rayInBox(from, dir, box) {
  let limit = Infinity;
  for (const [axis, min, max] of [["x", box.minX, box.maxX], ["y", box.minY, box.maxY]]) {
    if (from[axis] < min || from[axis] > max) return 0;
    if (dir[axis] > 0) limit = Math.min(limit, (max - from[axis]) / dir[axis]);
    else if (dir[axis] < 0) limit = Math.min(limit, (min - from[axis]) / dir[axis]);
  }
  return Math.max(0, limit);
}

/** How far a ray from `from` along `dir` runs to the far side of the circle: inside it to the edge; just outside it (whole pixels leave a guard a hair beyond the edge) only a ray that crosses the circle is free, up to where it leaves it again, and one that misses it is not. */
export function rayInCircle(from, dir, centre, radius) {
  const dx = from.x - centre.x;
  const dy = from.y - centre.y;
  const b = dx * dir.x + dy * dir.y;
  const c = dx * dx + dy * dy - radius * radius;
  const discriminant = b * b - c;
  if (discriminant < 0) return 0;
  return Math.max(0, -b + Math.sqrt(discriminant));
}
