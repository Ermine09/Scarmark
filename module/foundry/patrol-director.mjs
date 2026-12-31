/**
 * Patrol director (docs/PATROLS.md "Runtime"): the Foundry side of the patrol runner (helpers/patrol-runner.mjs). It builds the runner's env from the canvas, ticks it every PATROL_TICK_MS on the active GM's client, and keeps a patrol clock that stands still while the game is paused, so stops, delays and segments go on where they were. `canPatrol`, `patrolTokens`, `isPatrolActive`, `setPatrolActive`, `showCones` and `conesShown` are also `game.scarmark.patrols` (foundry/patrols.mjs).
 */
import { SYSTEM_ID, FLAGS, SETTINGS } from "../constants.mjs";
import { PATROL_TICK_MS } from "../config/index.mjs";
import { canPatrol, patrolEnabled, patrolSettings, patrolSpeedOf, setPatrolSpeed } from "../helpers/patrol-settings.mjs";
import { effectiveSettings } from "../rules/patrol-settings.mjs";
import { patrolHold } from "../rules/patrol-state.mjs";
import { createPatrolRunner, createPatrolClock } from "../helpers/patrol-runner.mjs";
import { pauseGame } from "../helpers/region-triggers.mjs";
import { isActiveGM } from "../helpers/gm-relay.mjs";
import { drawCones, conesShown, showCones, cleanupCones } from "../helpers/patrol-cones.mjs";
import { trapStopsGuard } from "../helpers/patrol-traps.mjs";
import { pathOf } from "../helpers/patrol-path.mjs";
import { cleanupPathMarkers } from "../helpers/patrol-path-markers.mjs";

export { conesShown, showCones, canPatrol, patrolEnabled, patrolSpeedOf, setPatrolSpeed };

/** The runner while the director runs, and the scene it was made for. */
let runner = null;
let runnerScene = null;
/** The interval of the ticks. */
let tickInterval = null;
/** The patrol clock: stands still while the game is paused. */
const clock = createPatrolClock();

/**
 * The tokens of a scene that can patrol (helpers/patrol-settings.mjs canPatrol).
 *
 * @param {Scene|null} scene
 * @returns {TokenDocument[]}
 */
export const patrolTokens = scene => scene?.tokens.filter(canPatrol) ?? [];

/** Whether a token patrols (its flag `patrol`). */
export const isPatrolActive = token => token?.getFlag(SYSTEM_ID, FLAGS.patrol)?.active === true;

/**
 * Switch a token's patrol on (its current top-left is stored as `home`, which nothing reads any more; one that already patrols keeps the one it has) or off (the runner forgets it).
 *
 * @param {TokenDocument|null} token
 * @param {boolean} active
 */
export async function setPatrolActive(token, active) {
  if (!token) return;
  if (active) {
    if (isPatrolActive(token)) return;
    await token.setFlag(SYSTEM_ID, FLAGS.patrol, { ...token.getFlag(SYSTEM_ID, FLAGS.patrol), active: true, home: { x: token.x, y: token.y } });
    return;
  }
  // The token stands at once (the running move is cut) and the flag follows: waiting for the flag first made it walk to the end of its segment.
  runner?.stop(token.id);
  await token.setFlag(SYSTEM_ID, FLAGS.patrol, { ...token.getFlag(SYSTEM_ID, FLAGS.patrol), active: false });
}

/**
 * Tick or untick "Hlídkuje" of an actor: whether it may patrol at all (the list of guards, the Hlídkování tab, the HUD button). Unticking first stops its tokens on the scene.
 *
 * @param {Actor|null|undefined} actor
 * @param {boolean} enabled
 */
export async function setPatrolEnabled(actor, enabled) {
  if (!actor) return;
  if (!enabled) await Promise.all((canvas?.scene?.tokens ?? []).filter(token => token.actor === actor && isPatrolActive(token)).map(token => setPatrolActive(token, false)));
  // False, not removed: a removed flag shows up in the update as "-=patrolEnabled", which the windows that redraw on it would not match.
  await actor.setFlag(SYSTEM_ID, FLAGS.patrolEnabled, enabled);
}

/** Start the director when this user is a GM, the setting is on and a scene is drawn; stop it otherwise. Called when the canvas is ready and when the setting changes. */
export function restartDirector() {
  // Switching the patrols off (the world setting) stops the guards where they are; a new scene has other tokens.
  if (runner && runnerScene === canvas?.scene?.id) runner.stopAll();
  stopDirector();
  if (!game.user.isGM || !game.settings.get(SYSTEM_ID, SETTINGS.patrols) || !canvas?.scene) return;
  runner = createPatrolRunner(buildEnv());
  runnerScene = canvas.scene.id;
  tickInterval = globalThis.setInterval(() => void tick(), PATROL_TICK_MS);
  pauseHook = Hooks.on("pauseGame", paused => { if (paused) void freezeGuards(); });
}

/** The id of the pauseGame hook while the director runs. */
let pauseHook = null;

/** The game was paused: bring the patrol clock up to this moment, then stop the walking tokens where they are (runner.freeze). */
async function freezeGuards() {
  if (!runner || !isActiveGM()) return;
  clock.advance(Date.now(), false);
  try { await runner.freeze(); } catch (err) { console.warn("Scarmark | patrol: could not stop the guards at the pause", err); }
}

/**
 * What the patrols do now, for the GM's console (`console.table(game.scarmark.patrols.status())`): whether the director runs on this client and, per switched-on token, its state, how long its segment still runs and how long its last move has been waiting for Foundry.
 *
 * @returns {{running: boolean, activeGM: boolean, paused: boolean, guards: Array<object>}}
 */
export function patrolStatus() {
  const names = new Map((canvas?.scene?.tokens ?? []).map(token => [token.id, token.name]));
  const running = (runner?.status() ?? []).map(entry => ({ name: names.get(entry.id) ?? entry.id, ...entry }));
  const known = new Set(running.map(entry => entry.id));
  const waiting = patrolTokens(canvas?.scene).filter(token => isPatrolActive(token) && !known.has(token.id)).map(token => ({ name: token.name, id: token.id, state: "not started" }));
  return { running: Boolean(runner), activeGM: isActiveGM(), paused: game.paused, guards: [...running, ...waiting] };
}

/** Stop the director: no ticks, no runner, no cones. */
export function stopDirector() {
  if (tickInterval) globalThis.clearInterval(tickInterval);
  tickInterval = null;
  if (pauseHook !== null) Hooks.off("pauseGame", pauseHook);
  pauseHook = null;
  runner?.reset();
  runner = null;
  cleanupCones();
  cleanupPathMarkers();
}

/** A guard that is asleep, unconscious or dead cannot patrol any more: its patrol is switched off (the GM switches it on again). A prone one is only left out of the walkers (the guards list of the env) until it stands up. */
async function endPatrolOfDown() {
  for (const token of patrolTokens(canvas.scene).filter(isPatrolActive)) if (patrolHold(token.actor?.statuses) === "end") await setPatrolActive(token, false);
}

/** One tick: only on the active GM's client, with the setting on and the game running. */
async function tick() {
  const running = Boolean(runner) && isActiveGM() && game.settings.get(SYSTEM_ID, SETTINGS.patrols) && Boolean(canvas?.scene) && !game.paused;
  // Time this client did not run patrols (paused, not the active GM) does not count.
  clock.advance(Date.now(), !running);
  if (!running) return;
  await endPatrolOfDown();
  await runner.tick();
  if (conesShown()) drawCones(patrolTokens(canvas.scene).map(token => runner?.cones(token.id)).filter(Boolean));
}

/** A token as the runner sees it: top-left and size in pixels. */
const box = (token, size) => ({ id: token.id, x: token.x, y: token.y, width: token.width * size, height: token.height * size });

/** The wall document of a collision vertex (testCollision "closest" gives a vertex whose edges belong to walls). */
const wallOf = vertex => [...(vertex?.edges ?? [])].map(edge => edge.object?.document ?? edge.object).find(doc => doc?.documentName === "Wall") ?? null;

/** A closed or locked door the runner may open or must stop at; null for a wall or an open door. */
function doorOf(wall) {
  if (!wall || !wall.door || wall.door === CONST.WALL_DOOR_TYPES.NONE) return null;
  if (wall.ds === CONST.WALL_DOOR_STATES.LOCKED) return { id: wall.id, state: "locked" };
  if (wall.ds === CONST.WALL_DOOR_STATES.CLOSED) return { id: wall.id, state: "closed" };
  return null;
}

/** Whether a point is inside a region (v13+ RegionDocument#testPoint, else the placeable's). */
const inRegion = (region, point) => (typeof region.testPoint === "function" ? region.testPoint({ ...point, elevation: 0 }) : region.object?.testPoint?.(point, 0)) === true;

/**
 * Build the env of the patrol runner from the canvas (helpers/patrol-runner.mjs documents each member).
 *
 * @returns {object} the env
 */
function buildEnv() {
  /** The path of a token for the runner: the diameter in pixels. */
  const pathPx = token => {
    const path = pathOf(token);
    return { ...path, diameter: path.diameter * canvas.dimensions.distancePixels };
  };
  const dims = () => canvas.dimensions;
  return {
    now: clock.now,
    random: () => Math.random(),
    get pixelsPerUnit() { return dims().distancePixels; },
    get gridSize() { return dims().size; },
    get tokenSpeed() { return (CONFIG.Token?.movement?.defaultSpeed ?? 6) * dims().size; },
    get sceneRect() { const r = dims().sceneRect; return { x: r.x, y: r.y, width: r.width, height: r.height }; },
    guards: () => patrolTokens(canvas.scene).filter(isPatrolActive).filter(token => !patrolHold(token.actor?.statuses)).map(token => {
      return { ...box(token, dims().size), patrol: effectiveSettings(patrolSettings(token)), move: token.actor.system.move ?? 0, active: true, path: pathPx(token) };
    }),
    intruders: () => canvas.scene.tokens.filter(token => token.actor?.hasPlayerOwner && !token.hidden && !isPatrolActive(token)).map(token => box(token, dims().size)),
    moveHit: (from, to) => {
      const vertex = CONFIG.Canvas.polygonBackends.move.testCollision(from, to, { type: "move", mode: "closest" });
      return vertex ? { x: vertex.x, y: vertex.y, door: doorOf(wallOf(vertex)) } : null;
    },
    sightBlocked: (from, to) => CONFIG.Canvas.polygonBackends.sight.testCollision(from, to, { type: "sight", mode: "any" }) === true,
    trapHit: (from, to, guardId) => {
      // Only the traps this guard knows that cannot be passed are in its way (an unknown trap it walks into and it goes off by its own rules).
      const guardActor = canvas.scene.tokens.get(guardId)?.actor;
      const traps = canvas.scene.regions.filter(region => {
        const tokenUuid = region.getFlag(SYSTEM_ID, FLAGS.trapToken);
        return tokenUuid && trapStopsGuard(fromUuidSync(tokenUuid)?.actor, guardActor);
      });
      if (!traps.length) return null;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.ceil(length / (dims().size / 4)));
      for (let i = 1; i <= steps; i++) {
        const point = { x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps };
        if (traps.some(region => inRegion(region, point))) return point;
      }
      return null;
    },
    moveToken: async (id, { x, y }, durationMs) => {
      // Foundry chains every movement animation behind the running one: a move of no length (a cut at a sighting or a pause) would wait for the token to reach the old segment end and then jump back. Stop the running animation first; the token stays where it is drawn.
      if (durationMs <= 0) canvas.tokens?.get(id)?.stopAnimation?.({ reset: false });
      await canvas.scene.tokens.get(id)?.update({ x: Math.round(x), y: Math.round(y) }, { animation: { duration: Math.max(0, Math.round(durationMs)) }, scarmarkPatrol: true });
    },
    openDoor: async doorId => {
      const wall = canvas.scene.walls.get(doorId);
      // Only a door that is closed now: one the GM locked while the guard walked to it stays locked.
      if (wall?.ds === CONST.WALL_DOOR_STATES.CLOSED) await wall.update({ ds: CONST.WALL_DOOR_STATES.OPEN });
    },
    closeDoor: async doorId => {
      const wall = canvas.scene.walls.get(doorId);
      // Only a door that is open now: one the GM or a player locked or closed in the meantime stays as it is.
      if (wall?.ds === CONST.WALL_DOOR_STATES.OPEN) await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });
    },
    paused: () => game.paused,
    pause: () => pauseGame(),
    reportError: id => {
      const name = canvas.scene?.tokens.get(id)?.name ?? id;
      ui.notifications.warn(game.i18n.format("SCARMARK.Patrol.haltedByError", { name }));
    },
    halt: async id => {
      await setPatrolActive(canvas.scene.tokens.get(id), false);
    }
  };
}
