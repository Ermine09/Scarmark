/**
 * Where a patrolling guard can walk: the free distance in a direction, a clear line, the location it heads for and the way round what is in between. No state of its own and no Foundry globals: everything comes through `env` (documented in helpers/patrol-runner.mjs).
 */

import { PATROL_REPLAN_MS, PATROL_ARRIVAL_SQUARES } from "../config/index.mjs";
import { distance, unit, radiusOf, rayInBox, rayInCircle } from "../rules/patrol-geometry.mjs";
import { pathKind, nextWaypoint, nearestWaypoint } from "../rules/patrol-path.mjs";
import { findRoute } from "../rules/patrol-route.mjs";

/**
 * How far the guard can walk from `centre` in a direction: the scene rectangle and the circle of its one location (unless `circled` is false: a guard heading for a location may cross the circle it will wander in) always; walls, closed doors and traps unless intangible; other guards always (where they are and the rest of their segment). Walls, doors and traps are tested along three parallel rays (the centre and half the token's radius to each side) and the way ends half a radius before them, so the token's middle never crosses a wall, as with any Foundry token. A closed unlocked door is passable when the guard opens doors: the way then ends just before it and `door` says which door to open there.
 *
 * @returns {{distance: number, door: object | null}}
 */
export function freeDistance(env, occupied, data, list, centre, direction, max, patrol, now, circled = true) {
  const dir = unit(direction);
  const margin = radiusOf(data);
  const rect = env.sceneRect;
  let limit = Math.min(max, rayInBox(centre, dir, { minX: rect.x + data.width / 2, maxX: rect.x + rect.width - data.width / 2, minY: rect.y + data.height / 2, maxY: rect.y + rect.height - data.height / 2 }));
  const circle = circled ? circleOf(data) : null;
  if (circle) limit = Math.min(limit, rayInCircle(centre, dir, circle.centre, circle.radius));
  let door = null;
  let doorAt = Infinity;
  if (!patrol.movement.intangible) {
    const body = margin / 2;
    for (const offset of [0, body, -body]) {
      const from = { x: centre.x - dir.y * offset, y: centre.y + dir.x * offset };
      const to = { x: from.x + dir.x * max, y: from.y + dir.y * max };
      const wall = env.moveHit(from, to);
      if (wall) {
        const d = Math.max(0, distance(from, wall) - body);
        if (d < limit) {
          limit = d;
          door = wall.door?.state === "closed" && patrol.movement.opensDoors ? { ...wall.door, at: { x: wall.x, y: wall.y } } : null;
          doorAt = door ? d : Infinity;
        }
      }
      const trap = env.trapHit(from, to, data.id);
      if (trap) limit = Math.min(limit, Math.max(0, distance(from, trap) - body));
    }
  }
  for (const other of list) {
    if (other.id === data.id) continue;
    const clearance = margin + radiusOf(other);
    for (const point of occupied(other, now)) {
      const rel = { x: point.x - centre.x, y: point.y - centre.y };
      const along = rel.x * dir.x + rel.y * dir.y;
      if (along > 0 && Math.abs(rel.x * dir.y - rel.y * dir.x) < clearance) limit = Math.min(limit, Math.max(0, along - clearance));
    }
  }
  return { distance: limit, door: door && limit >= doorAt - 1e-6 ? door : null };
}

/** The circle a guard may wander in (centre and radius in pixels): around its one location; none without locations or on a route between several. (The old leash is gone: a stored one no longer holds a guard.) */
function circleOf(data) {
  return pathKind(data.path) === "area" ? { centre: data.path.points[0], radius: data.path.diameter / 2 } : null;
}

/**
 * The place a walking guard heads for, or null when it just wanders: the next location of a route (the one nearest to it at first; reaching one turns it to the next, back and forth or round), or the one location while the guard is outside the circle it patrols.
 */
export function waypointTarget(env, guard, data, centre) {
  const kind = pathKind(data.path);
  if (kind === "area") return distance(centre, data.path.points[0]) > data.path.diameter / 2 ? data.path.points[0] : null;
  if (kind !== "route") return null;
  const { points, loop } = data.path;
  if (guard.pathIndex === null || guard.pathIndex >= points.length) {
    guard.pathIndex = nearestWaypoint(points, centre);
    guard.pathStep = 1;
  }
  // Standing on a location already (it was just reached, or the guard started on it): on to the next.
  for (let i = 0; i < points.length && distance(centre, points[guard.pathIndex]) <= PATROL_ARRIVAL_SQUARES * env.gridSize; i++) {
    ({ index: guard.pathIndex, step: guard.pathStep } = nextWaypoint({ index: guard.pathIndex, step: guard.pathStep }, points.length, loop, env.random));
  }
  return points[guard.pathIndex];
}

/** Whether the guard's body can walk the straight line a-b: three parallel rays (the centre and half the token's radius to each side) meet no wall, no locked door and no trap; a closed door passes when the guard opens doors. Intangible: always. */
function lineClear(env, data, patrol, a, b) {
  if (patrol.movement.intangible) return true;
  const length = distance(a, b);
  if (length < 1) return true;
  const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const body = radiusOf(data) / 2;
  for (const offset of [0, body, -body]) {
    const from = { x: a.x - dir.y * offset, y: a.y + dir.x * offset };
    const to = { x: b.x - dir.y * offset, y: b.y + dir.x * offset };
    const wall = env.moveHit(from, to);
    if (wall && !(wall.door?.state === "closed" && patrol.movement.opensDoors)) return false;
    if (env.trapHit(from, to, data.id)) return false;
  }
  return true;
}

/**
 * The place to walk to on the way to a location: the location itself while the way is clear, else the next corner of a route found around what is in the way (planned once per leg and kept; planned again when the guard gets stuck, at most every PATROL_REPLAN_MS). No way found: the location itself, and the guard feels its way as before.
 */
export function steerTarget(env, guard, data, patrol, centre, goal, now) {
  const route = guard.route;
  if (!route || route.goal.x !== goal.x || route.goal.y !== goal.y || route.stale) {
    if (route && route.goal.x === goal.x && route.goal.y === goal.y && now < guard.nextPlanAt) return route.points[0];
    guard.nextPlanAt = now + PATROL_REPLAN_MS;
    const rect = env.sceneRect;
    const half = { x: data.width / 2, y: data.height / 2 };
    const points = findRoute({
      from: centre,
      to: goal,
      cell: env.gridSize,
      bounds: { minX: rect.x + half.x, minY: rect.y + half.y, maxX: rect.x + rect.width - half.x, maxY: rect.y + rect.height - half.y },
      passable: (a, b) => lineClear(env, data, patrol, a, b)
    });
    guard.route = { goal: { x: goal.x, y: goal.y }, points: points ?? [goal], stale: false };
    guard.routeStuck = 0;
  }
  const points = guard.route.points;
  while (points.length > 1 && distance(centre, points[0]) <= PATROL_ARRIVAL_SQUARES * env.gridSize) points.shift();
  return points[0];
}
