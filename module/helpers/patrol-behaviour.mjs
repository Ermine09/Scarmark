/**
 * How one guard behaves over time: timed state changes, standing and looking around, the gaze, and settings changed by the GM during a walk. Changes only the guard it is given; no Foundry globals, everything comes through `env` (documented in helpers/patrol-runner.mjs).
 */

import { PATROL_ARRIVAL_SQUARES } from "../config/index.mjs";
import { normalizeAngle, angleDifference, toDeg } from "../rules/patrol-geometry.mjs";
import { stopDuration } from "../rules/patrol-walk.mjs";
import { afterStop, afterSuspiciousDelay, afterLooking, afterArrival } from "../rules/patrol-state.mjs";

/**
 * The settings are read again every tick, but a walk, a stop and a sweep were drawn with the ones of their start: when the GM changes something meanwhile, the change takes hold now, not when that walk or stop ends. A change of the movement or the path cuts the walk where the guard is (the caller does it, this returns true) (the next one starts with the new speed, route and doors); of the stops, a stop in progress is drawn again from now; of the gaze, the sweep is drawn again.
 */
export function applyChanges(env, guard, data, patrol, now) {
  const seen = { move: JSON.stringify([patrol.movement, data.path]), stops: JSON.stringify(patrol.stops), gaze: JSON.stringify(patrol.gaze) };
  const before = guard.seen;
  guard.seen = seen;
  if (!before) return false;
  const moved = before.move !== seen.move;
  if (moved) {
    guard.pathIndex = null;
    guard.route = null;
    guard.nextPlanAt = 0;
  }
  if (before.stops !== seen.stops && guard.state.state === "stopped") guard.state = { ...guard.state, stoppedUntil: now + stopDuration(patrol.stops.minSec, patrol.stops.maxSec, env.random()) * 1000 };
  if (before.gaze !== seen.gaze) guard.sweepAmp = drawSweep(env, patrol);
  return moved;
}

/** Timed transitions: a stop ends, the delay of suspicion ends, the head turns to what was seen, the guard reaches it. */
export function advanceState(env, guard, patrol, centre, now, dt) {
  guard.state = afterStop(guard.state, now) ?? guard.state;
  guard.state = afterSuspiciousDelay(guard.state, now) ?? guard.state;
  if (guard.state.state === "looking" && guard.state.lastSeen) {
    const target = toDeg(Math.atan2(guard.state.lastSeen.y - centre.y, guard.state.lastSeen.x - centre.x));
    const diff = angleDifference(guard.heading, target);
    const step = Math.max(1, patrol.gaze?.turnSpeed ?? 0) * dt;
    guard.heading = Math.abs(diff) <= step ? target : normalizeAngle(guard.heading + Math.sign(diff) * step);
    if (Math.abs(angleDifference(guard.heading, target)) < 1) guard.state = afterLooking(guard.state) ?? guard.state;
  }
  if (afterArrival(guard.state, centre, PATROL_ARRIVAL_SQUARES * env.gridSize)) lookAround(env, guard, patrol, now);
}

/** Stand and look around for a stop's length, then walk on. */
export function lookAround(env, guard, patrol, now) {
  guard.state = { state: "stopped", stoppedUntil: now + stopDuration(patrol.stops.minSec, patrol.stops.maxSec, env.random()) * 1000, lastSeen: null };
}

/** The gaze: straight ahead while suspicious, looking or investigating; a sweep while walking with "turns head" or while stopped with look around. */
export function updateGaze(guard, patrol, dt) {
  const state = guard.state.state;
  const sweeping = (state === "walking" && patrol.gaze.mode === "turns") || (state === "stopped" && patrol.stops.lookAround);
  if (!sweeping || guard.sweepAmp <= 0) {
    guard.gaze = guard.heading;
    return;
  }
  guard.sweepPhase += dt * Math.max(1, patrol.gaze.turnSpeed) / guard.sweepAmp;
  guard.gaze = normalizeAngle(guard.heading + guard.sweepAmp * Math.sin(guard.sweepPhase));
}

/** Width of the next sweep: the set number of degrees, or a random part of it. */
export const drawSweep = (env, patrol) => (patrol.gaze.sweep === "degrees" ? patrol.gaze.sweepDegrees : env.random() * patrol.gaze.sweepDegrees);
