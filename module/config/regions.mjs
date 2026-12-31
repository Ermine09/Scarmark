/** Region behaviors (a Region is an area of the scene, drawn with Foundry's region tool): the behavior type of the system and the choices of its sheet. Pure data. */

/** The one behavior type of the system: a token sets it off, and its actions run as that token's actor. */
export const REGION_BEHAVIOR_STEP = "step";

/** The item type of a saved region: an entry of the regions compendium (data/item-region.mjs). */
export const REGION_ITEM_TYPE = "region";

export const REGION_PASSED_THROUGH = "passedThrough";

/**
 * When the behavior is set off. `event` is the Foundry region event that sets it off (CONST.REGION_EVENTS, spelled out here because config has no Foundry globals). The keys are what is stored, so the first two keep their old names: "crossed" is shown as "Stepped on" and "stopped" as "Stopped on".
 * - crossed (Stepped on): "tokenMoveIn", the path of a token's move goes into the region, whatever it does next (it stops there, goes on, or leaves again).
 * - stopped (Stopped on): "tokenEnter", the token ends its move inside the region.
 * - passedThrough: "tokenMoveOut" in the same move that went in, with no stop inside (helpers/region-triggers.mjs follows the moves).
 * - steppedOff: "tokenMoveOut", the path of a token's move comes out of the region, whatever it did before.
 */
export const REGION_WHEN = {
  crossed: { label: "SCARMARK.Region.crossed", hint: "SCARMARK.Region.crossedHint", event: "tokenMoveIn" },
  stopped: { label: "SCARMARK.Region.stopped", hint: "SCARMARK.Region.stoppedHint", event: "tokenEnter" },
  [REGION_PASSED_THROUGH]: { label: "SCARMARK.Region.passedThrough", hint: "SCARMARK.Region.passedThroughHint", event: "tokenMoveOut" },
  steppedOff: { label: "SCARMARK.Region.steppedOff", hint: "SCARMARK.Region.steppedOffHint", event: "tokenMoveOut" }
};

/** The Foundry events a behavior listens to, and its `when` says which one counts. "tokenMove" is the whole move at once with its segments (in, out, within): "stopped on" and "passed through" are read from it, and the single events stay as a second way in (a repeat within a moment is ignored, helpers/region-triggers.mjs). */
export const REGION_EVENTS = ["tokenMoveIn", "tokenEnter", "tokenMoveOut", "tokenMove"];

/** The kinds of piece (segment) a move is cut into by a region, as Foundry numbers them (CONST.REGION_MOVEMENT_SEGMENTS): the path comes out of the region, goes on inside or outside it, or goes into it. */
export const REGION_SEGMENTS = { exit: -1, move: 0, enter: 1 };

/**
 * Who sets a behavior off, by the actor of the token: `owner` "player" (a player owns it) or "none" (nobody does, the GM's), and/or the actor `types` it has (all when missing).
 */
export const REGION_WHO = {
  everyone: { label: "SCARMARK.Region.who.everyone" },
  players: { label: "SCARMARK.Region.who.players", owner: "player" },
  npcs: { label: "SCARMARK.Region.who.npcs", owner: "none" },
  humanoids: { label: "SCARMARK.Region.who.humanoids", types: ["character", "npc"] },
  creatures: { label: "SCARMARK.Region.who.creatures", types: ["creature"] },
  animals: { label: "SCARMARK.Region.who.animals", types: ["animal"] },
  beasts: { label: "SCARMARK.Region.who.beasts", types: ["creature", "animal"] }
};

/** How often a behavior is set off: every time, or once (then it is marked as spent until the GM unticks it). */
export const REGION_ONCE = "once";
export const REGION_FREQUENCY = {
  always: { label: "SCARMARK.Region.frequency.always" },
  [REGION_ONCE]: { label: "SCARMARK.Region.frequency.once" }
};

/** The colour of the region of a trap, and of a new saved region, on the Regions layer (the GM's view; players do not see regions). */
export const TRAP_REGION_COLOR = "#8b1a1a";
