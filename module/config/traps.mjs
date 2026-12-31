/**
 * Traps (docs/TRAPS.md): a gear item with Trap ticked in an inventory, an actor with a token and a Region on the map. Pure data.
 */
import { REGION_WHEN } from "./regions.mjs";

/** The actor type of a trap on the map, and the region behavior type its region gets for each of its behaviors. */
export const TRAP_ACTOR_TYPE = "trap";
export const REGION_BEHAVIOR_TRAP = "trap";

/** The item type that carries a trap in an inventory (with `system.isTrap` ticked). */
export const TRAP_ITEM_TYPE = "gear";

/** The name of the Actors folder the trap actors put on the map go in (made when the first one is placed). */
export const TRAP_FOLDER_NAME = "Traps";

/** The picture of a trap that has none of its own (a core Foundry icon). */
export const TRAP_DEFAULT_IMG = "icons/svg/trap.svg";

/** The range of a modifier of a trap's roll (the notice test of a behavior, the disarm and the avoid roll of the trap), added to the target of the d100 test. */
export const TRAP_DIFFICULTY = { min: -100, max: 100 };

/** What a trap does after it caught somebody (`after`): it stays armed and can catch again, it stays but unarmed (its `unarmed` is set: it does nothing until the GM ticks it armed again), or it is spent: the trap is gone and only its parts stay (a pile on the map; a rigged item or container loses its trap). */
export const TRAP_AFTER_STAYS = "stays";
export const TRAP_AFTER_UNARMED = "unarmed";
export const TRAP_AFTER_SPENT = "spent";
export const TRAP_AFTER = {
  [TRAP_AFTER_STAYS]: { label: "SCARMARK.Trap.after.stays" },
  [TRAP_AFTER_UNARMED]: { label: "SCARMARK.Trap.after.unarmed" },
  [TRAP_AFTER_SPENT]: { label: "SCARMARK.Trap.after.spent" }
};

/**
 * The rolls of a trap in their order, and the four levels of a result: critical success, success, miss, critical miss. A roll and a level make a slot ("spotCs"), the key of the result's actions and of its routing (`results.<slot>`).
 */
export const TRAP_STEPS = ["spot", "avoid", "disarm"];
export const TRAP_LEVELS = ["cs", "ms", "mf", "cf"];
/** The slot (and the trigger) of a result: step and level, "spotCs", "avoidMf", "disarmCf". */
export const trapSlot = (step, level) => `${step}${level[0].toUpperCase()}${level.slice(1)}`;
export const TRAP_SLOTS = TRAP_STEPS.flatMap(step => TRAP_LEVELS.map(level => trapSlot(step, level)));

/**
 * Where a result may lead (`then`), by roll; only forward. "end": nothing more; "caught": `after` applies; "avoid", "disarm": that roll follows; "disarmed": the trap is taken apart.
 */
export const TRAP_THEN = {
  spot: ["end", "caught", "avoid", "disarm"],
  avoid: ["end", "caught", "disarm"],
  disarm: ["end", "caught", "disarmed"]
};

/** What a result does when the maker says nothing: where it leads, and whether the character knows the trap afterwards (`learn`). */
export const TRAP_RESULT_DEFAULTS = {
  spotCs: { then: "end", learn: true },
  spotMs: { then: "avoid", learn: false },
  spotMf: { then: "caught", learn: true },
  spotCf: { then: "caught", learn: false },
  avoidCs: { then: "end", learn: true },
  avoidMs: { then: "end", learn: true },
  avoidMf: { then: "caught", learn: true },
  avoidCf: { then: "caught", learn: false },
  disarmCs: { then: "disarmed", learn: true },
  disarmMs: { then: "disarmed", learn: true },
  disarmMf: { then: "caught", learn: true },
  disarmCf: { then: "caught", learn: true }
};

/** The shape of the region of a trap, centred on its token: a circle whose diameter is the size, or a square whose side is the size (in grid squares). */
export const TRAP_SHAPES = {
  circle: { label: "SCARMARK.Trap.shape.circle" },
  square: { label: "SCARMARK.Trap.shape.square" }
};

/** The size of the region of a trap, in grid squares. */
export const TRAP_SIZE = { min: 1, max: 20 };

/** The tier of a roll of a trap, 0-5. Disarm tier 0 means no disarm roll. */
export const TRAP_TIER = { min: 0, max: 5 };
/** The chance in % of each tier for a character with an average score: 10 in the attribute, or 50 in the skill. */
export const TRAP_CHANCE = [80, 60, 45, 30, 15, 5];
/** The average score of a test of a trap, and what each point above or below it is worth in %: an attribute goes from 0 to 20, a skill from 0 to 100. */
export const TRAP_SCORE = { attribute: { average: 10, weight: 2 }, skill: { average: 50, weight: 0.4 } };
/** No roll of a trap goes below this chance (the upper limit is the one of every test, ESL_CAP). */
export const TRAP_CHANCE_MIN = 5;

/** The test of noticing a trap when its behavior names none: Perception. */
export const TRAP_SPOT_TEST = "attribute:per";
/** The tests of a trap when the trap names none (`avoidTest`, `disarmTest`): the one who disarms rolls Dexterity, the one who tries to get past a true trap rolls Agility, the one who takes or opens a rigged item Dexterity (fingers, not legs). */
export const TRAP_DISARM_TEST = "attribute:dex";
export const TRAP_AVOID_TEST = "attribute:agl";
export const TRAP_AVOID_TEST_RIGGED = "attribute:dex";

/** What a trap is: a true trap (made to be set; a perfect disarm gives it back as its item, a plain success gives its parts) or a rigged item (a normal item with a trap on it, a chest; disarming only removes the trap and gives nothing). The trap stores it as `kind`. */
export const TRAP_KIND_TRAP = "trap";
export const TRAP_KIND_RIGGED = "rigged";
export const TRAP_KINDS = {
  [TRAP_KIND_TRAP]: { label: "SCARMARK.Trap.kind.trap", hint: "SCARMARK.Trap.kindHint.trap" },
  [TRAP_KIND_RIGGED]: { label: "SCARMARK.Trap.kind.rigged", hint: "SCARMARK.Trap.kindHint.rigged" }
};

/** The extra "when" of a trap's behavior: the sheet of the trap (a rigged container, a rigged item a character carries) is opened by a player, once for each character. The region events never set it off. */
export const TRAP_WHEN_INSPECTED = "inspected";
/** The other extra "when", of a rigged item on the map: a player takes it (picks it up instead of disarming it). */
export const TRAP_WHEN_PICKED_UP = "pickedUp";
export const TRAP_WHEN = {
  ...REGION_WHEN,
  [TRAP_WHEN_INSPECTED]: { label: "SCARMARK.Trap.inspected", hint: "SCARMARK.Trap.inspectedHint" },
  [TRAP_WHEN_PICKED_UP]: { label: "SCARMARK.Trap.pickedUp", hint: "SCARMARK.Trap.pickedUpHint" }
};
/** The "when" of a true trap: the steps of its region, and "is inspected" for a trap its carrier opens. Picking it up belongs to a rigged item. */
export const TRAP_WHEN_TRUE = { ...REGION_WHEN, [TRAP_WHEN_INSPECTED]: TRAP_WHEN[TRAP_WHEN_INSPECTED] };
/** The only "when" of a rigged item: it has no steps to be crossed, it is opened or it is taken. */
export const TRAP_WHEN_RIGGED = { [TRAP_WHEN_INSPECTED]: TRAP_WHEN[TRAP_WHEN_INSPECTED], [TRAP_WHEN_PICKED_UP]: TRAP_WHEN[TRAP_WHEN_PICKED_UP] };

/** The id of the message action of a result: the one line a result says, edited right in the trap form (the other actions of the result are the list under it). */
export const trapMessageId = (slot) => `message-${slot}`;
