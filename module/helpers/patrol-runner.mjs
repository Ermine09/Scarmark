/**
 * Patrol runner: the patrol runtime of docs/PATROLS.md with no Foundry globals. Everything comes through `env`, so the whole runtime is tested with a fake env and a fake clock (tests/patrol-runner.test.mjs). The director (module/foundry/patrol-director.mjs) builds the env from Foundry on the active GM and calls `tick()` every PATROL_TICK_MS. The runner owns the state of the guards; where a guard can walk is in helpers/patrol-way.mjs and how it behaves over time in helpers/patrol-behaviour.mjs.
 *
 * All positions and distances inside are pixels: a token's `x`, `y` are its top-left corner, `width`, `height` its size; scene units (cone ranges, the diameter of a path circle) are turned into pixels with `env.pixelsPerUnit`, grid squares with `env.gridSize`.
 *
 * One move per segment: a segment starts with one `env.moveToken` to its end with the animation lasting the whole segment; while it runs the runner knows the true position by interpolation (the document already holds the end point). A segment is cut short (a move to where the guard is, duration 0) when a reaction stops the guard. Moves are sent, not waited for (`sendMove`): a guard waits for its last one only until PATROL_MOVE_GRACE_MS after the segment, so a move Foundry never finishes cannot freeze it.
 */

import { DOOR_CLOSE_SQUARES, PATROL_MOVE_GRACE_MS, PATROL_SEGMENT_SQUARES, PATROL_TIME_SCALE, PATROL_REACTIONS, COMBAT_ROUND_SECONDS } from "../config/index.mjs";
import { normalizeAngle, tokenSamplePoints, testCones, toDeg, unit, distance, centreOf, topLeftOf } from "../rules/patrol-geometry.mjs";
import { directionCandidates, directionWeight, chooseDirection, cellKey, computeSpeed, patrolSpeed, shouldStop, stopDuration, walkDistance } from "../rules/patrol-walk.mjs";
import { initialState, isSpotting, latchStep } from "../rules/patrol-state.mjs";
import { reactionById } from "../rules/patrol-reactions.mjs";
import { walkMultiplier } from "../rules/patrol-settings.mjs";
import { freeDistance, waypointTarget, steerTarget } from "./patrol-way.mjs";
import { applyChanges, advanceState, lookAround, updateGaze, drawSweep } from "./patrol-behaviour.mjs";

/**
 * The patrol clock: real time that stands still while the game is paused, so stops, delays and segments go on after a pause where they were. The director advances it on every tick and gives `now` to the runner as `env.now`.
 *
 * @returns {{advance: (realMs: number, paused: boolean) => number, now: () => number}} `advance` takes Date.now() and whether the game is paused, and returns the patrol time
 */
export function createPatrolClock() {
  let time = 0;
  let last = null;
  return {
    advance(realMs, paused) {
      if (!paused && last !== null) time += Math.max(0, realMs - last);
      last = paused ? null : realMs;
      return time;
    },
    now: () => time
  };
}

/**
 * Create a patrol runner.
 *
 * @param {object} env the environment
 * @param {() => number} env.now the time in milliseconds
 * @param {() => number} env.random a random number in [0, 1)
 * @param {number} env.pixelsPerUnit pixels per scene unit (canvas.dimensions.distancePixels)
 * @param {number} env.gridSize pixels per grid square (canvas.dimensions.size)
 * @param {number} env.tokenSpeed pixels per second of a token dragged across the map (Foundry's default movement speed times the grid size)
 * @param {{x: number, y: number, width: number, height: number}} env.sceneRect the scene without its padding (canvas.dimensions.sceneRect)
 * @param {() => Array<{id: string, x: number, y: number, width: number, height: number, patrol: object, move: number, active: boolean, path?: {points: Array<{x: number, y: number}>, loop: string, diameter: number}}>} env.guards the patrolling tokens of the scene (`patrol` = the settings the token patrols with (helpers/patrol-settings.mjs), `move` = system.move, `path` = the locations the GM set for it, in pixels: points are centres, diameter is the width of the circle one location is patrolled in; without locations the guard wanders)
 * @param {() => Array<{id: string, x: number, y: number, width: number, height: number}>} env.intruders the tokens of players that are not hidden
 * @param {(from: {x, y}, to: {x, y}) => ({x: number, y: number, door: null | {id: string, state: "closed"|"locked"}} | null)} env.moveHit the nearest movement wall or closed door on the way; open doors do not block
 * @param {(from: {x, y}, to: {x, y}) => boolean} env.sightBlocked whether sight walls block the line
 * @param {(from: {x, y}, to: {x, y}, guardId: string) => ({x: number, y: number} | null)} env.trapHit the first point of the way inside a trap region this guard does not walk over
 * @param {(id: string, to: {x: number, y: number}, durationMs: number) => Promise<void>} env.moveToken move a token (top-left) with an animation of that length
 * @param {(doorId: string) => Promise<void>} env.openDoor open a door
 * @param {(doorId: string) => Promise<void>} [env.closeDoor] close a door that is open (a guard closes the doors it opened once it is through; without it doors stay open)
 * @param {() => boolean} [env.paused] whether the game is paused now (a tick that began before the pause starts no walk after it)
 * @param {() => Promise<void>} env.pause pause the game
 * @param {(id: string, err: unknown) => void} [env.reportError] tell the GM a guard was stopped by an error
 * @param {(id: string) => Promise<void>} env.halt switch a guard's patrol off (its token flag)
 * @returns {{tick: () => Promise<void>, freeze: () => Promise<void>, cones: (id: string) => object | null, stop: (id: string) => void, stopAll: () => void, reset: () => void, status: () => Array<object>}}
 */
export function createPatrolRunner(env) {
  /** Runtime state per guard id. */
  const guards = new Map();
  /** The segment ends the walking guards hold (centres); another guard's way may not end within a square of one. */
  const reservations = new Set();
  const reportedErrors = new Set();
  /** Ids of the guards a tick is still working on. */
  const busy = new Set();
  /** The token move each guard last sent and Foundry has not finished yet: { sentAt, until, durationMs } (patrol time). */
  const pending = new Map();
  /** Guards whose late move was already told to the console. */
  const toldLate = new Set();

  const isReserved = point => [...reservations].some(r => distance(r, point) <= env.gridSize);
  const release = guard => {
    reservations.delete(guard.reservation);
    guard.reservation = null;
  };
  /** Visits per cell of 3 x 3 squares: a guard prefers cells it has seen less. */
  const visitCell = point => cellKey(point, env.gridSize * 3);
  const visitsAt = (guard, point) => guard.visits.get(visitCell(point)) ?? 0;

  /** Forget a guard: its runtime state and its reservation. */
  function forget(id) {
    const guard = guards.get(id);
    if (guard) release(guard);
    guards.delete(id);
    pending.delete(id);
    toldLate.delete(id);
  }

  /**
   * Stop a guard at once: its token stands where the running segment has brought it (the move is cut, as at a pause) and the guard is forgotten. Without the cut a guard that is switched off walks on to the end of its segment, which can take seconds.
   *
   * @param {string} id the token id
   */
  function stop(id) {
    const guard = guards.get(id);
    if (guard) cutSegment(guard, { id }, env.now());
    forget(id);
  }

  /** Stop every guard at once (stop). */
  function stopAll() {
    for (const id of [...guards.keys()]) stop(id);
  }

  /** Forget every guard. */
  function reset() {
    guards.clear();
    reservations.clear();
    reportedErrors.clear();
    busy.clear();
    pending.clear();
    toldLate.clear();
  }

  /** A guard stopped by an error: told once until it is switched off, forgotten, switched off. */
  async function fail(id, err) {
    if (!reportedErrors.has(id)) {
      reportedErrors.add(id);
      console.warn(`Scarmark | patrol of token ${id} stopped by an error`, err);
      env.reportError?.(id, err);
    }
    forget(id);
    try { await env.halt(id); } catch { /* already reported */ }
  }

  /**
   * Send a token move without waiting for it: the runner knows where the guard is by its segment, so a move Foundry is slow to finish (or never finishes) holds the guard only until `until`. A move that fails stops the guard as any error does.
   */
  function sendMove(id, to, durationMs, now) {
    const entry = { sentAt: now, until: now + durationMs + PATROL_MOVE_GRACE_MS, durationMs };
    pending.set(id, entry);
    toldLate.delete(id);
    Promise.resolve()
      .then(() => env.moveToken(id, to, durationMs))
      .then(() => { if (pending.get(id) === entry) pending.delete(id); }, err => { if (guards.has(id)) void fail(id, err); });
  }

  /** Whether a guard still waits for its last move. Past the grace it walks on, and the console is told once (which token, how long), so a stuck move can be found. */
  function waitsForMove(id, now) {
    const entry = pending.get(id);
    if (!entry) return false;
    if (now < entry.until) return true;
    if (!toldLate.has(id)) {
      toldLate.add(id);
      console.warn(`Scarmark | patrol: Foundry has not finished the move of token ${id} after ${Math.round((now - entry.sentAt) / 1000)} s (segment ${Math.round(entry.durationMs)} ms); the guard walks on from where its token stands`);
    }
    pending.delete(id);
    return false;
  }

  /** What each running guard does now (game.scarmark.patrols.status()): state, how long its segment still runs, how long its last move has been waiting for Foundry. */
  function status() {
    const now = env.now();
    return [...guards.entries()].map(([id, guard]) => ({
      id,
      state: guard.state.state,
      busy: busy.has(id),
      segmentLeftMs: guard.segment ? Math.max(0, Math.round(guard.segment.start + guard.segment.duration - now)) : 0,
      moveWaitingMs: pending.has(id) ? Math.round(now - pending.get(id).sentAt) : 0
    }));
  }

  /** One tick for every active guard. The guards go on side by side: one that is still busy (a slow or never answering token update) is skipped by the next ticks and never holds the others back. An error halts only the guard it came from. */
  async function tick() {
    const now = env.now();
    const list = env.guards().filter(g => g.active);
    const ids = new Set(list.map(g => g.id));
    for (const id of [...guards.keys()]) if (!ids.has(id)) stop(id);
    // A guard that was switched off may be told about again when it fails after being switched on.
    for (const id of reportedErrors) if (!ids.has(id)) reportedErrors.delete(id);
    await Promise.all(list.filter(data => !busy.has(data.id)).map(async data => {
      busy.add(data.id);
      try {
        await processGuard(data, list, now);
      } catch (err) {
        await fail(data.id, err);
      } finally {
        busy.delete(data.id);
      }
    }));
  }

  function stateOf(data, now) {
    let guard = guards.get(data.id);
    if (!guard) {
      guard = { state: initialState(), heading: env.random() * 360, gaze: 0, sweepPhase: 0, sweepAmp: 0, latches: new Map(), segment: null, visits: new Map(), reservation: null, lastTime: now, pathIndex: null, pathStep: 1, route: null, routeStuck: 0, nextPlanAt: 0, opened: [], seen: null };
      guard.gaze = guard.heading;
      guards.set(data.id, guard);
    }
    return guard;
  }

  /** Top-left of a guard now: interpolated along its segment. */
  function positionOf(guard, data, now) {
    const seg = guard.segment;
    if (!seg) return { x: data.x, y: data.y };
    const t = seg.duration > 0 ? Math.min(1, Math.max(0, (now - seg.start) / seg.duration)) : 1;
    return { x: seg.from.x + (seg.to.x - seg.from.x) * t, y: seg.from.y + (seg.to.y - seg.from.y) * t };
  }

  async function processGuard(data, list, now) {
    const patrol = data.patrol;
    const profile = patrol?.profiles?.[patrol.awareness];
    if (!profile) return;
    const guard = stateOf(data, now);
    const dt = Math.max(0, (now - guard.lastTime) / 1000);
    guard.lastTime = now;

    // No Move (a trap holds it, or the effect took it) means no walking: a walk in progress is cut where the guard is.
    if (applyChanges(env, guard, data, patrol, now) || (guard.segment && !(data.move > 0))) cutSegment(guard, data, now);
    // Doors are opened and closed over the network: a guard stopped or forgotten meanwhile (switched off, the scene left) does nothing more.
    const alive = () => guards.get(data.id) === guard;
    if (guard.segment && now >= guard.segment.start + guard.segment.duration) await finishSegment(guard, data, patrol, profile, now);
    if (!alive()) return;
    const centre = centreOf(data, positionOf(guard, data, now));
    if (guard.opened.length) await closeDoorsBehind(guard, data, list, centre);
    if (!alive()) return;
    advanceState(env, guard, patrol, centre, now, dt);
    updateGaze(guard, patrol, dt);
    if ((await detect(guard, data, patrol, profile, centre, now)) || !alive()) return;
    if (!guard.segment && (guard.state.state === "walking" || guard.state.state === "investigating") && !waitsForMove(data.id, now)) await startSegment(guard, data, list, patrol, centre, now);
  }

  /**
   * Look for intruders and run the reactions of the cone they are in. A latch per intruder and cone fires once and re-arms when the intruder leaves that cone. Passive reactions only while walking or stopped (without using up the latch); active ones always.
   *
   * @returns {Promise<boolean>} true when the guard was halted
   */
  async function detect(guard, data, patrol, profile, centre, now) {
    const active = { angle: profile.active.angle, range: profile.active.range * env.pixelsPerUnit };
    const passive = { angle: profile.passive.angle, range: profile.passive.range * env.pixelsPerUnit };
    const reach = Math.max(active.range, passive.range);
    for (const intruder of env.intruders()) {
      const seen = centreOf(intruder);
      let points = tokenSamplePoints(intruder);
      if (distance(centre, seen) - Math.hypot(intruder.width, intruder.height) / 2 > reach) points = [];
      if (!patrol.movement.intangible) points = points.filter(p => !env.sightBlocked(centre, p));
      const hit = points.length ? testCones(points, centre, guard.gaze, active, passive) : null;
      for (const cone of ["active", "passive"]) {
        const key = `${intruder.id}:${cone}`;
        // A passive sighting while busy (suspicious, looking, investigating) is ignored without using up its latch.
        if (hit === cone && cone === "passive" && !isSpotting(guard.state.state)) continue;
        const { fire, fired } = latchStep(guard.latches.get(key) === true, hit === cone);
        guard.latches.set(key, fired);
        if (!fire) continue;
        for (const { id, params } of profile.reactions?.[cone] ?? []) {
          // Only what the catalogue lets this cone do (the tab shows no other).
          const react = PATROL_REACTIONS[id]?.cones.includes(cone) ? reactionById(id) : null;
          if (!react) continue;
          const result = react(guard.state, seen, params ?? {}, now);
          guard.state = result.state;
          cutSegment(guard, data, now);
          if (result.effects.pause) await env.pause();
          if (result.effects.halt) {
            forget(data.id);
            await env.halt(data.id);
            return true;
          }
        }
      }
    }
    return false;
  }

  /** Open a door and remember it: the guard closes it behind itself once it is through. */
  async function openDoorFor(guard, door) {
    await env.openDoor(door.id);
    if (door.at && !guard.opened.some(d => d.id === door.id)) guard.opened.push({ id: door.id, at: door.at });
  }

  /**
   * Close the doors this guard opened once it is more than DOOR_CLOSE_SQUARES from them and nobody (a guard, a player's token) stands within a square of the doorway. Doors it did not open stay as they are.
   */
  async function closeDoorsBehind(guard, data, list, centre) {
    const others = list.filter(g => g.id !== data.id).map(g => centreOf(g, guards.has(g.id) ? positionOf(guards.get(g.id), g, env.now()) : g));
    const bodies = [...others, ...env.intruders().map(i => centreOf(i))];
    const keep = [];
    for (const door of guard.opened) {
      const away = distance(centre, door.at) > DOOR_CLOSE_SQUARES * env.gridSize;
      const blocked = bodies.some(point => distance(point, door.at) <= env.gridSize);
      if (away && !blocked) await env.closeDoor?.(door.id);
      else keep.push(door);
    }
    guard.opened = keep;
  }

  /** Stop a running segment where the guard is now. */
  function cutSegment(guard, data, now) {
    if (!guard.segment) return;
    const here = positionOf(guard, data, now);
    guard.segment = null;
    release(guard);
    sendMove(data.id, here, 0, now);
  }

  /**
   * The game was paused: stop every walking guard's token where it is now. Foundry goes on animating a running move while the game is paused, but the patrol clock stands still, so without this the token would walk on to the segment end and the first cut after the pause would pull it back to where the clock thinks it is.
   */
  async function freeze() {
    const now = env.now();
    const list = env.guards();
    for (const [id, guard] of guards) {
      const data = list.find(g => g.id === id);
      if (data && guard.segment) cutSegment(guard, data, now);
    }
  }

  async function finishSegment(guard, data, patrol, profile, now) {
    const seg = guard.segment;
    guard.segment = null;
    release(guard);
    const cell = visitCell(centreOf(data, seg.to));
    guard.visits.set(cell, (guard.visits.get(cell) ?? 0) + 1);
    if (seg.door) await openDoorFor(guard, seg.door);
    if (guard.state.state === "walking" && patrol.stops.enabled !== false && shouldStop(profile.stopChance, env.random())) {
      guard.state = { state: "stopped", stoppedUntil: now + stopDuration(patrol.stops.minSec, patrol.stops.maxSec, env.random()) * 1000, lastSeen: null };
      guard.sweepAmp = drawSweep(env, patrol);
    }
  }

  /** Centres another guard holds: where it is and, while it walks, points along the rest of its segment up to its end. */
  function occupied(other, now) {
    const state = guards.get(other.id);
    const here = centreOf(other, state ? positionOf(state, other, now) : other);
    if (!state?.segment) return [here];
    const end = centreOf(other, state.segment.to);
    return [0, 0.25, 0.5, 0.75, 1].map(t => ({ x: here.x + (end.x - here.x) * t, y: here.y + (end.y - here.y) * t }));
  }

  /** One random step: a direction weighed by how close it is to `heading`, how far it is free, how little the place was visited and whether another guard holds its end. */
  function chooseWalk(guard, data, list, patrol, centre, segment, now, heading, circled = true) {
    const directions = directionCandidates();
    const frees = directions.map(d => freeDistance(env, occupied, data, list, centre, d, segment * 2, patrol, now, circled));
    const weights = directions.map((d, i) => {
      const probe = { x: centre.x + unit(d).x * Math.min(segment, frees[i].distance), y: centre.y + unit(d).y * Math.min(segment, frees[i].distance) };
      return directionWeight(d, heading, frees[i].distance, visitsAt(guard, probe), isReserved(probe));
    });
    const direction = chooseDirection(directions, weights, env.random());
    if (direction === null) return null;
    const free = frees[directions.indexOf(direction)];
    return { direction, door: free.door, length: free.door ? free.distance : walkDistance(free.distance, segment, env.random()) };
  }

  async function startSegment(guard, data, list, patrol, centre, now) {
    // A tick that began before the game was paused may get here after it: no new walk while paused.
    if (env.paused?.()) return;
    const multiplier = walkMultiplier(patrol.movement, env.random);
    const speed = patrolSpeed(patrol.movement.speedBasis, multiplier, env.tokenSpeed, computeSpeed(data.move ?? 0, 1, env.pixelsPerUnit, COMBAT_ROUND_SECONDS, PATROL_TIME_SCALE));
    if (!(speed > 0)) {
      // A guard that cannot walk only looks: after turning to what it saw it looks around.
      if (guard.state.state === "investigating") {
        lookAround(env, guard, patrol, now);
        guard.sweepAmp = drawSweep(env, patrol);
      }
      return;
    }
    const segment = PATROL_SEGMENT_SQUARES * env.gridSize;
    let direction;
    let length;
    let door = null;

    if (guard.state.state === "investigating") {
      const target = guard.state.lastSeen;
      direction = toDeg(Math.atan2(target.y - centre.y, target.x - centre.x));
      const free = freeDistance(env, occupied, data, list, centre, direction, Math.min(segment, distance(centre, target)), patrol, now);
      if (free.distance < env.gridSize / 4) {
        lookAround(env, guard, patrol, now);
        guard.sweepAmp = drawSweep(env, patrol);
        return;
      }
      length = free.distance;
      door = free.door;
    } else {
      const goal = waypointTarget(env, guard, data, centre);
      const target = goal ? steerTarget(env, guard, data, patrol, centre, goal, now) : null;
      let walk = null;
      if (target) {
        // Straight to the location when the way is free (or ends at a door the guard opens); else around what is in the way, leaning towards it.
        const bearing = toDeg(Math.atan2(target.y - centre.y, target.x - centre.x));
        const reach = Math.min(segment, distance(centre, target));
        const straight = freeDistance(env, occupied, data, list, centre, bearing, reach, patrol, now, false);
        if (straight.distance >= reach - 1 || straight.door) {
          walk = { direction: bearing, length: straight.distance, door: straight.door };
          guard.routeStuck = 0;
        } else {
          // Something is in the way that the route did not know of (another guard, a door that closed): feel the way, and plan again when that goes on.
          walk = chooseWalk(guard, data, list, patrol, centre, segment, now, bearing, false);
          if (++guard.routeStuck >= 3 && guard.route) guard.route.stale = true;
        }
      } else {
        walk = chooseWalk(guard, data, list, patrol, centre, segment, now, guard.heading);
      }
      if (!walk) return;
      ({ direction, length, door } = walk);
    }
    if (length < 1) {
      // Standing at a closed door on the way: open it, the next segment goes through.
      if (door) await openDoorFor(guard, door);
      return;
    }

    guard.heading = normalizeAngle(direction);
    guard.sweepAmp = drawSweep(env, patrol);
    const endCentre = { x: centre.x + unit(direction).x * length, y: centre.y + unit(direction).y * length };
    guard.reservation = endCentre;
    reservations.add(endCentre);
    const duration = length / speed * 1000;
    guard.segment = { from: topLeftOf(data, centre), to: topLeftOf(data, endCentre), start: now, duration, door };
    sendMove(data.id, guard.segment.to, duration, now);
  }

  /** The cones of a guard for drawing (pixels), or null when it is not running. */
  function cones(id) {
    const guard = guards.get(id);
    const data = env.guards().find(g => g.id === id);
    const profile = data?.patrol?.profiles?.[data.patrol.awareness];
    if (!guard || !profile) return null;
    return {
      origin: centreOf(data, positionOf(guard, data, env.now())),
      gazeAngle: guard.gaze,
      activeCone: { angle: profile.active.angle, range: profile.active.range * env.pixelsPerUnit },
      passiveCone: { angle: profile.passive.angle, range: profile.passive.range * env.pixelsPerUnit }
    };
  }

  return { tick, freeze, cones, stop, stopAll, reset, status };
}
