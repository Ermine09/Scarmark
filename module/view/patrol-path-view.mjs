/**
 * View model of the path section of the Hlídkování tab (templates/actor/parts/patrol.hbs). Pure.
 */
import { PATROL_PATH_LOOPS } from "../config/index.mjs";
import { pathKind, routeMode, waypointLabel } from "../rules/patrol-path.mjs";

/**
 * @param {{name: string}|null} token the token whose path the section edits, null when the actor has none on the scene
 * @param {{points: Array<{x: number, y: number}>, loop: string, diameter: number, random?: boolean}} path
 * @param {string} unitLabel the scene's distance unit
 * @returns {object}
 */
export function patrolPathContext(token, path, unitLabel) {
  const count = path.points.length;
  const kind = pathKind(path);
  return {
    hasToken: Boolean(token),
    tokenName: token?.name ?? "",
    unitLabel,
    count,
    points: path.points.map((p, index) => ({ index, label: waypointLabel(index), x: p.x, y: p.y })),
    // The way the token moves: following its locations ("path") or wandering ("random"). With the path on, the section shows its locations and how they are walked.
    mode: routeMode(path),
    isPath: !path.random,
    hint: `SCARMARK.Patrol.Path.hint.${path.random ? (count ? "randomKept" : "randomEmpty") : kind === "route" ? (count === 2 ? "two" : "many") : kind}`,
    showLoop: !path.random && count >= 3,
    loops: PATROL_PATH_LOOPS.map(id => ({ id, label: `SCARMARK.Patrol.Path.loop.${id}`, selected: id === path.loop })),
    showDiameter: !path.random && count === 1,
    diameter: path.diameter
  };
}
