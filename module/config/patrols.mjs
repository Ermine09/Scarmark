/** Patrols: wandering guard NPCs with vision cones. Pure data. */

/** Actor types that can patrol: creature, npc and animal; not character. */
export const PATROL_ACTOR_TYPES = ["creature", "npc", "animal"];

/** The statuses that hold a guard where it stands until they are gone (it goes on by itself, a guard that has fallen gets up) and the ones that end its patrol (a guard that is asleep, unconscious or dead cannot patrol any more: the patrol is switched off and the GM switches it on again). */
export const PATROL_WAIT_STATUSES = ["prone"];
export const PATROL_END_STATUSES = ["sleeping", "unconscious", "dead"];

/** The awareness levels: how alert the guard is. */
export const AWARENESS_LEVELS = ["lazy", "diligent", "zealous"];

/** How many directions the walk considers. */
export const PATROL_DIRECTIONS = 16;

/** Heading factor of the direction straight back (0-1): above 0 so a guard in a dead end can always turn round. */
export const PATROL_REVERSE_WEIGHT = 0.1;

/** Tick length in milliseconds. */
export const PATROL_TICK_MS = 250;

/** How long (ms) past the end of its segment a guard waits for Foundry to finish its token move before it walks on from where the token stands (a move that never finishes must not freeze the guard). */
export const PATROL_MOVE_GRACE_MS = 3000;

/** Segment length in grid squares. */
export const PATROL_SEGMENT_SQUARES = 1.5;

/** Rounds of walking per round of real time at speed multiplier 1: a round is COMBAT_ROUND_SECONDS (60 s), so 30 walks a creature's Move in 2 real seconds. */
export const PATROL_TIME_SCALE = 30;

/** How close (grid squares) an investigating guard must come to the point it saw something at. */
export const PATROL_ARRIVAL_SQUARES = 0.5;

/** Reaction catalogue (docs/PATROLS.md "Reactions"): the cones a reaction fits, its parameters with their defaults (each one a number field on the patrol tab, its label `SCARMARK.Patrol.Reaction.<param>`), its label. The behavior is rules/patrol-reactions.mjs. */
export const PATROL_REACTIONS = {
  pauseGame: {
    cones: ["active"],
    params: {},
    langKey: "SCARMARK.Patrol.Reaction.pauseGame"
  },
  investigate: {
    cones: ["passive"],
    params: { delaySec: 3 },
    langKey: "SCARMARK.Patrol.Reaction.investigate"
  }
};

/** The awareness level of a new patrol. */
export const PATROL_AWARENESS_DEFAULT = "diligent";

/** The reactions every level starts with: stop the game for the active cone, investigate for the passive one, with the catalogue's parameters. */
const DEFAULT_REACTIONS = {
  active: [{ id: "pauseGame", params: { ...PATROL_REACTIONS.pauseGame.params } }],
  passive: [{ id: "investigate", params: { ...PATROL_REACTIONS.investigate.params } }]
};

/** Default profile settings for each awareness level (cone ranges in scene units). */
export const PATROL_PROFILES = {
  lazy: { active: { angle: 60, range: 4 }, passive: { angle: 120, range: 8 }, stopChance: 30, reactions: DEFAULT_REACTIONS },
  diligent: { active: { angle: 90, range: 6 }, passive: { angle: 180, range: 12 }, stopChance: 20, reactions: DEFAULT_REACTIONS },
  zealous: { active: { angle: 120, range: 8 }, passive: { angle: 240, range: 16 }, stopChance: 10, reactions: DEFAULT_REACTIONS }
};

/** What the speed multiplier is a multiple of: "foundry" = the speed of a token dragged across the map (CONFIG.Token.movement.defaultSpeed squares per second), "move" = the creature's own Move. */
export const PATROL_SPEED_BASES = ["foundry", "move"];

/** The slowest and the fastest patrolling speed, as multipliers of the basis (owner, 2026-12-14): 0.01 x to 0.4 x the speed of a dragged token or of the creature's Move. The speed is one slider between them, in the patrol tab and in the list of guards. */
export const PATROL_SPEED_MIN = 0.01;
export const PATROL_SPEED_MAX = 0.4;

/** Default movement settings. The speed is the one slider `speed`. */
export const PATROL_MOVEMENT_DEFAULTS = {
  speedBasis: "foundry",
  speed: 0.2,
  speedRandom: false,
  speedMin: 0.1,
  speedMax: 0.3,
  opensDoors: true,
  intangible: false,
  leash: { enabled: false, radius: 20 }
};

/** Default gaze settings. */
export const PATROL_GAZE_DEFAULTS = {
  mode: "follows",
  sweep: "random",
  sweepDegrees: 45,
  turnSpeed: 30
};

/** Default stop settings. */
export const PATROL_STOPS_DEFAULTS = {
  enabled: true,
  minSec: 2,
  maxSec: 5,
  lookAround: true
};

/**
 * A complete set of patrol settings with every default (what a token patrols with when neither its actor nor the token itself says otherwise). Fresh copies, safe to change.
 *
 * @returns {{movement: object, gaze: object, stops: object, awareness: string, profiles: object}}
 */
export function patrolDefaults() {
  return structuredClone({ movement: PATROL_MOVEMENT_DEFAULTS, gaze: PATROL_GAZE_DEFAULTS, stops: PATROL_STOPS_DEFAULTS, awareness: PATROL_AWARENESS_DEFAULT, profiles: PATROL_PROFILES });
}

/** The ways a patrol path with three or more locations is walked: a-b-c-b-a-b-c ("backForth") a-b-c-a-b-c ("circle") or a random other location each time ("random"). */
export const PATROL_PATH_LOOPS = ["backForth", "circle", "random"];

/** A new path: back and forth, and the circle one location is patrolled in is 6 scene units across. (`random` set in a stored path means the locations are kept but the token wanders freely.) */
export const PATROL_PATH_DEFAULTS = { loop: "backForth", diameter: 6 };

/** How soon a guard that is stuck on its way to a location may plan the route again (patrol time, ms). */
export const PATROL_REPLAN_MS = 4000;

/** How far (grid squares) a guard must be from a door it opened before it closes it behind itself. */
export const DOOR_CLOSE_SQUARES = 1.5;
