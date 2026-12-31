/**
 * Traps, the pure part (docs/TRAPS.md): when one goes off, its rolls and results, its region, and the change from item to actor and back. The documents: helpers/trap-actors.mjs and helpers/trap-trigger.mjs.
 */
import { ACTION_TRIGGER_GOES_OFF, trapMessageId, ACTION_DEFAULTS, ACTION_KIND_MESSAGE, REGION_ONCE, REGION_BEHAVIOR_TRAP, TRAP_ACTOR_TYPE, TRAP_ITEM_TYPE, TRAP_TIER, TRAP_SPOT_TEST, TRAP_AVOID_TEST, TRAP_AVOID_TEST_RIGGED, TRAP_DISARM_TEST, TRAP_KIND_RIGGED, TRAP_WHEN_INSPECTED, TRAP_WHEN_PICKED_UP, TRAP_WHEN_RIGGED, TRAP_WHEN_TRUE, TRAP_AFTER_SPENT, TRAP_AFTER_UNARMED, TRAP_RESULT_DEFAULTS, trapSlot, TRAP_CHANCE, TRAP_CHANCE_MIN, TRAP_SCORE } from "../config/index.mjs";
import { parseActionTest, isEffectAction } from "./actions.mjs";
import { getPath } from "./path.mjs";

/**
 * The shape of a trap's region (Foundry shape data), centred on `center`: a circle whose diameter is `size` grid squares, or a square whose side is `size` grid squares.
 *
 * @param {{regionShape?: string, regionSize?: number}} settings the shape ("circle" or "square") and its size in grid squares
 * @param {{x: number, y: number}} center the centre, in pixels
 * @param {number} gridSize the size of a grid square in pixels
 */
function trapShape({ regionShape, regionSize }, center, gridSize) {
  const side = Math.max(1, Number(regionSize) || 1) * gridSize;
  if (regionShape === "square") return { type: "rectangle", x: center.x - side / 2, y: center.y - side / 2, width: side, height: side, rotation: 0, hole: false };
  return { type: "circle", x: center.x, y: center.y, radius: side / 2, hole: false };
}

/** The top left corner of a token of one grid square whose centre is `center` (a trap, a pile of dropped items). */
export const markerCorner = (center, gridSize) => ({ x: center.x - gridSize / 2, y: center.y - gridSize / 2 });

/** The behavior of a trap as [id, row] (a trap has exactly one; an older one with more keeps all until it is saved, see migrateTrapSettings). */
export const behaviorRows = (system) => Object.entries(system?.behaviors ?? {}).filter(([, row]) => row && typeof row === "object");

/**
 * Whether a behavior of a trap goes off for an actor: the behavior is there, the trap is armed and the actor does not know it.
 *
 * @param {{knownBy?: string[], unarmed?: boolean}} system the trap actor's system
 * @param {object|undefined} row the behavior
 * @param {string} actorUuid the actor of the token that set it off
 */
export function goesOff(system, row, actorUuid) {
  if (!row || system?.unarmed) return false;
  return !(system?.knownBy ?? []).includes(actorUuid);
}

/** Whether a trap has a behavior and is armed: one without it, or one that is unarmed, is harmless, and picking it up needs no disarm roll. */
export const isArmed = (system) => behaviorRows(system).length > 0 && !system?.unarmed;

/** The trigger of a behavior: its `when`, or the first one its kind of trap offers when it has another kind's (the kind was changed after the trigger was chosen). */
export function triggerOf(settings, row) {
  const offered = settings?.kind === TRAP_KIND_RIGGED ? TRAP_WHEN_RIGGED : TRAP_WHEN_TRUE;
  return row.when in offered ? row.when : Object.keys(offered)[0];
}

/**
 * The behaviors of a rigged container or item that go off when a player opens its sheet, as [id, row]. A container has no region, so opening it is its only trigger, whatever its `when`. A rigged item can also be put on the map, so only its "is inspected" behavior goes off. An unarmed trap has none.
 *
 * @param {object} settings the trap settings (`system.trap`)
 * @param {{container?: boolean}} [o]
 */
export const inspectedRows = (settings, { container = false } = {}) => (settings?.unarmed ? [] : behaviorRows(settings).filter(([, row]) => container || triggerOf(settings, row) === TRAP_WHEN_INSPECTED));

/** The behaviors of a rigged item on the map that go off when a player takes it instead of disarming it, as [id, row]: those whose `when` is "is picked up" (none when it is unarmed). */
export const pickedUpRows = (settings) => (settings?.unarmed ? [] : behaviorRows(settings).filter(([, row]) => row.when === TRAP_WHEN_PICKED_UP));

/** Whether a trap is spent once it caught somebody (`after`): the trap is gone and only its parts stay (a rigged item or container loses its trap). */
export const spendsAfterCatch = (after) => after === TRAP_AFTER_SPENT;

/** Whether a trap is unarmed once it caught somebody (`after`): it stays where it is and does nothing until the GM arms it again. */
export const unarmsAfterCatch = (after) => after === TRAP_AFTER_UNARMED;

/** The tier of a trap as a whole number inside its range. */
const tierOf = (tier) => Math.min(TRAP_TIER.max, Math.max(TRAP_TIER.min, Math.round(Number(tier)) || 0));

/** The chance in % of a tier for a character with an average score; a tier out of range stays in range. */
export const trapChance = (tier) => TRAP_CHANCE[tierOf(tier)];

/**
 * How a roll of a trap is made (the higher the tier, the harder): its test, and the multiplier, modifier and floor the roll takes. The chance is the one of the tier, plus or minus the weight of each point the attribute or skill is above or below the average (TRAP_SCORE), plus the modifier of the roll.
 *
 * @param {string|undefined} test "attribute:<key>", "skill:<name>" or empty (then `fallback`)
 * @param {string} fallback the test when none is named
 * @param {number|undefined} modifier the bonus or penalty of the roll
 * @param {number|undefined} tier the tier the roll is against (the spot tier, or the tier of the trap)
 * @returns {{test: string, modifier: number, multiplier: number, floor: number}}
 */
export function tierRoll(test, fallback, modifier, tier) {
  const chosen = test || fallback;
  const { average, weight } = TRAP_SCORE[parseActionTest(chosen)?.type === "skill" ? "skill" : "attribute"];
  return { test: chosen, modifier: (Number(modifier) || 0) + trapChance(tier) - average * weight, multiplier: weight, floor: TRAP_CHANCE_MIN };
}

/** The spot roll of a behavior: the test it names (else Perception), its notice modifier, against the spot tier of the trap. */
export const spotRoll = (test, difficulty, spotTier) => tierRoll(test, TRAP_SPOT_TEST, difficulty, spotTier);

/** The second roll of a trap (getting past it once it is noticed): the test the trap names, else Agility for a true trap and Dexterity for a rigged item, with the avoid modifier, against the tier. */
export const avoidRoll = (settings) => tierRoll(settings?.avoidTest, settings?.kind === TRAP_KIND_RIGGED ? TRAP_AVOID_TEST_RIGGED : TRAP_AVOID_TEST, settings?.avoidModifier, settings?.tier);

/** The disarm roll of a trap: the test the trap names, else Dexterity, with the disarm modifier, against the disarm tier. */
export const disarmRoll = (settings) => tierRoll(settings?.disarmTest, TRAP_DISARM_TEST, settings?.disarmModifier, settings?.disarmTier);

/** Whether disarming a trap needs a roll: not at tier 0. */
export const disarmNeedsRoll = (tier) => tierOf(tier) > 0;

/** What the one who disarmed gets: "item" (the trap itself), "parts" (what it was made of), "blueprint" (the parts and a formula for making the trap) or "defused" (a rigged item: the item without the trap, nothing else); null when the disarm did not work. */
export function disarmAward(kind, outcome) {
  if (outcome !== "perfect" && outcome !== "parts" && outcome !== "blueprint") return null;
  if (kind === TRAP_KIND_RIGGED) return "defused";
  return outcome === "perfect" ? "item" : outcome;
}

/**
 * The actions of a behavior that one result of a trap does, all as "goes off" so the action runner does them in one run and one card: those whose trigger is one of `slots` (the result of each roll the flow went through, config/traps.mjs TRAP_SLOTS).
 *
 * @param {object[]|undefined} actions the actions of the behavior
 * @param {string[]} slots
 */
export const momentActions = (actions, slots) => (actions ?? [])
  .filter(action => slots.includes(action.when))
  .map(action => ({ ...action, when: ACTION_TRIGGER_GOES_OFF }));

/**
 * What a roll came to (docs/TRAPS.md "The flow"): the slot, where it leads and whether the character learns the trap; TRAP_RESULT_DEFAULTS fill what `row.results` leaves out. A test that could not be rolled (`level` null) is a miss.
 *
 * @param {object|undefined} row the behavior
 * @param {"spot"|"avoid"|"disarm"} step
 * @param {string|null|undefined} level the outcome of the roll ("cs", "ms", "mf", "cf")
 * @returns {{slot: string, then: string, learn: boolean}}
 */
export function resultOf(row, step, level) {
  const slot = trapSlot(step, level ?? "mf");
  const stored = row?.results?.[slot];
  return { slot, then: stored?.then ?? TRAP_RESULT_DEFAULTS[slot].then, learn: stored?.learn ?? TRAP_RESULT_DEFAULTS[slot].learn };
}

/** The triggers an older trap used, and the results they are now: "goes off" did the same after every roll that missed (the second roll and the disarm roll had no triggers of their own), "caught critically" after every critical miss, and a plain success also said what a critical one did. */
const OLD_TRIGGERS = {
  noticed: ["spotCs", "spotMs"],
  avoided: ["avoidCs", "avoidMs"],
  spottedCrit: ["spotCs"],
  avoidedCrit: ["avoidCs"],
  disarmedCrit: ["disarmCs"],
  goesOff: ["spotMf", "spotCf", "avoidMf", "avoidCf", "disarmMf", "disarmCf"],
  caughtCrit: ["spotCf", "avoidCf", "disarmCf"]
};

/** The actions of a trap with the triggers of the older shape on the results they are now: an action of an old trigger is made once for each result it stands for (the first keeps its id). */
const actionsOfResults = (actions) => actions.flatMap(action => {
  const slots = OLD_TRIGGERS[action.when];
  return slots ? slots.map((slot, index) => ({ ...action, id: index ? `${action.id}-${slot}` : action.id, when: slot })) : [action];
});

/** A message action that says `message` when `when` happens (what the notice and avoid messages of older traps become). */
const messageAction = (id, when, message) => ({ ...structuredClone(ACTION_DEFAULTS), id, kind: ACTION_KIND_MESSAGE, when, message });

/**
 * Bring the settings of a trap saved in an older shape to the current one, in place (docs/TRAPS.md "Older formats"). Foundry also gives it the part of a trap that one change carries, so it adds nothing that only a whole saved trap may be missing.
 */
export function migrateTrapSettings(trap) {
  if (!trap || typeof trap !== "object") return trap;
  if ("disarmDifficulty" in trap) {
    if (trap.disarmModifier === undefined) trap.disarmModifier = trap.disarmDifficulty;
    delete trap.disarmDifficulty;
  }
  delete trap.disarm;
  if (trap.after === "removed") trap.after = TRAP_AFTER_SPENT;
  // Only a whole saved trap (it has its shape and size) lacks the disarm tier for being old; a change of `tier` alone must not set it.
  const whole = trap.shape !== undefined && trap.size !== undefined;
  if (whole && trap.disarmTier === undefined && trap.tier !== undefined) trap.disarmTier = trap.tier;
  if (trap.behaviors && typeof trap.behaviors === "object") {
    const [first] = Object.entries(trap.behaviors).filter(([id, row]) => !id.startsWith("-=") && row && typeof row === "object");
    if (!first) trap.behaviors = {};
    else {
      const [id, row] = first;
      const { notice, avoid } = row;
      // A behavior that went off only once used the trap up: that is what "spent" means now.
      if (row.frequency === REGION_ONCE) trap.after = TRAP_AFTER_SPENT;
      const actions = Array.isArray(row.actions) ? [...row.actions] : [];
      for (const [old, said] of [["noticed", notice?.message], ["avoided", avoid?.message]]) {
        if (said) actions.push(...OLD_TRIGGERS[old].map(slot => messageAction(trapMessageId(slot), slot, said)));
      }
      const kept = { ...row };
      // A change that does not carry the actions must leave them as they are.
      if (Array.isArray(row.actions) || actions.length) kept.actions = actionsOfResults(actions);
      for (const key of ["name", "frequency", "spent", "disabled", "avoid"]) delete kept[key];
      if (notice && "message" in notice) {
        kept.notice = { ...notice };
        delete kept.notice.message;
      }
      if (trap.kind === TRAP_KIND_RIGGED && kept.when) kept.when = triggerOf(trap, kept);
      trap.behaviors = { [id]: kept };
    }
  }
  return trap;
}

/**
 * The shape of a trap's region: its shape and size (in grid squares) centred on the middle of its token (trapShape).
 *
 * @param {{shape: string, size: number}} system
 * @param {{x: number, y: number, width?: number, height?: number}} token the token data (x, y: its top left corner in pixels; width, height in grid squares)
 * @param {number} gridSize the size of a grid square in pixels
 */
export function trapRegionShape(system, token, gridSize) {
  const center = { x: token.x + ((token.width ?? 1) * gridSize) / 2, y: token.y + ((token.height ?? 1) * gridSize) / 2 };
  return trapShape({ regionShape: system.shape, regionSize: system.size }, center, gridSize);
}

/** The region behavior of a trap's region: one, named after the trap, storing only the id of its row. */
export const trapBehaviorsData = (system, name) => behaviorRows(system).map(([id]) => ({ type: REGION_BEHAVIOR_TRAP, name, system: { row: id } }));

/** The settings a trap keeps when it goes from an item onto the map and back. */
const SETTINGS = ["shape", "size", "after", "unarmed", "kind", "tier", "disarmTier", "spotTier", "disarmModifier", "avoidModifier", "avoidTest", "disarmTest", "passable", "behaviors"];
const settingsFrom = (trap) => Object.fromEntries(SETTINGS.map(key => [key, trap[key]]));

/**
 * The system of a trap actor made from a trap's settings (a gear item's `system.trap`, or another trap actor's system): the settings, known by the one who placed it, and the item it came from.
 *
 * @param {object} trap the trap settings
 * @param {{placerUuid?: string|null, description?: string, source?: object}} [o]
 */
export const placedTrapSystem = (trap, { placerUuid = null, description = "", source = {} } = {}) => ({ ...settingsFrom(trap), description, knownBy: placerUuid ? [placerUuid] : [], source });

/** The ids of the document's own effects that the results of a trap put on the one caught (an action that names a library effect holds its uuid instead). */
export const trapEffectIds = (settings) => new Set(behaviorRows(settings).flatMap(([, row]) => row.actions ?? []).filter(action => isEffectAction(action) && action.effect && !action.effect.includes(".")).map(action => action.effect));

/** Whether an effect belongs to a trap: it waits on the trap for the one caught, so it does nothing there and its time does not run. Every effect of a trap actor does; on a gear item or a container only those its results name. */
export function isTrapEffect(effect) {
  const parent = effect?.parent;
  const base = trapBase(parent?.documentName, parent?.type);
  if (!base) return false;
  return parent.type === TRAP_ACTOR_TYPE || trapEffectIds(getPath(parent, base)).has(effect.id);
}

/** The effects (as data) the results of a trap name. */
export const trapEffects = (settings, effects) => {
  const ids = trapEffectIds(settings);
  return (effects ?? []).filter(effect => ids.has(effect._id));
};

/** The effects of the item a trap becomes: those of the item that are not the trap's, and the trap's as they are on the map now (one the map does not have is the item's). */
function pickedUpEffects(base, system, effects, defused) {
  const kept = base.effects ?? [];
  const old = trapEffects(base.system?.trap, kept);
  const own = kept.filter(effect => !old.includes(effect));
  if (defused) return own;
  const now = trapEffects(system, effects);
  return [...own, ...now, ...trapEffects(system, old).filter(effect => !now.some(({ _id }) => _id === effect._id))];
}

/**
 * The gear item a trap becomes when picked up: the one it was made from (or a new one, for a trap made in the sidebar) with its settings as they are now. A true trap comes back armed; a rigged item keeps `unarmed`.
 *
 * @param {{name: string, img: string, system: object}} actor the trap actor, as data
 * @param {{defused?: boolean}} [o] `defused`: the item of a rigged trap, with the trap taken off it
 */
export function pickedUpItemData({ name, img, system, effects }, { defused = false } = {}) {
  const { description, source } = system;
  // The source was kept without its id and place (sourceOf).
  const base = source && Object.keys(source).length ? source : { name, img, system: { description } };
  const trap = { ...settingsFrom(system), unarmed: system.kind === TRAP_KIND_RIGGED && system.unarmed === true };
  const carried = pickedUpEffects(base, system, effects, defused);
  return { ...base, ...(carried.length || base.effects ? { effects: carried } : {}), type: "gear", system: { ...(base.system ?? {}), quantity: 1, container: "", carried: true, isTrap: !defused, trap } };
}

/** The items a trap gives as its parts (a plain success of the disarm of a true trap): the parts of the gear item it was made from, as new carried items. Empty for a trap made in the sidebar. */
export const trapPartsData = ({ system }) => (system.source?.system?.parts ?? []).map(part => ({ part, snapshot: system.source.system.partData?.[part.id] }));

/**
 * The blueprint of a trap, a formula item: the parts of the trap are its ingredients (each by the name of the part) and the trap itself, with its settings as they are now, is what it makes. Null for a trap that has no parts, which there is nothing to make from.
 *
 * @param {{name: string, img: string, system: object}} actor the trap actor, as data
 * @param {string} name the name of the blueprint (localized by the caller)
 * @returns {object|null} the data of the formula item
 */
export function blueprintData(actor, name) {
  const parts = actor.system.source?.system?.parts ?? [];
  if (!parts.length) return null;
  const made = pickedUpItemData(actor);
  return {
    name,
    type: "formula",
    img: actor.img,
    system: { ingredients: parts.map(part => ({ id: part.id, tag: "", item: part.name, quantity: part.quantity })), result: { name: actor.name, quantity: 1, source: "" }, resultData: made }
  };
}

/** What says where an item is and who it is: left out of the kept source of a trap. */
const PLACE_KEYS = ["_id", "folder", "sort", "ownership", "_stats"];

/** The data of the gear item a trap actor is made from, as it is kept on the actor (`source`): no id, no place in a folder or a container. */
export function sourceOf(itemData) {
  const kept = Object.fromEntries(Object.entries(itemData).filter(([key]) => !PLACE_KEYS.includes(key)));
  return { ...kept, system: { ...kept.system, quantity: 1, container: "" } };
}

/** Whether an update of a trap actor (its changes, expanded) changes its regions: the shape, the size, or its behavior (its row is what a region behavior names, so a row that was not stored yet is made by the first change of it). */
export const changesRegions = (changes) => Boolean(changes?.system) && ("shape" in changes.system || "size" in changes.system || "behaviors" in changes.system);

/** Whether an update of a token (its changes) moves it, so its trap's region moves along. */
export const movesToken = (changes) => ["x", "y", "width", "height", "level", "elevation"].some(key => changes && key in changes);

/** Whether dropped data is a trap: a trap actor, or a gear item with Trap ticked (`kind` "Actor" or "Item"; `data` a document or a compendium index entry, which has the type and `system.isTrap`). */
export const isTrapData = (kind, data) => (kind === "Actor" ? data?.type === TRAP_ACTOR_TYPE : data?.type === TRAP_ITEM_TYPE && data?.system?.isTrap === true);

/** Where the settings of a trap are on a document: the system of a trap actor, the `trap` of a gear item or of a rigged container actor; null on anything else. */
export const trapBase = (documentName, type) => {
  if (documentName === "Actor" && type === TRAP_ACTOR_TYPE) return "system";
  if (documentName === "Actor" && type === "container") return "system.trap";
  return documentName === "Item" && type === TRAP_ITEM_TYPE ? "system.trap" : null;
};

/** Whether a data path is the actions of one behavior of a trap (`<base>.behaviors.<id>.actions`): that Actions panel offers the moments of a trap (sheets/actions/action-panel.mjs). */
export function isTrapRowPath(documentName, type, path) {
  const base = trapBase(documentName, type);
  if (!base || typeof path !== "string") return false;
  const rest = path.startsWith(`${base}.behaviors.`) ? path.slice(base.length + ".behaviors.".length).split(".") : [];
  return rest.length === 2 && rest[0] !== "" && rest[1] === "actions";
}

/** The `knownBy` of a trap with one more who knows it (the same list when they are in it already). */
export const withKnown = (knownBy, uuid) => ((knownBy ?? []).includes(uuid) || !uuid ? [...(knownBy ?? [])] : [...(knownBy ?? []), uuid]);

/** The `knownBy` of a trap without one. */
export const withoutKnown = (knownBy, uuid) => (knownBy ?? []).filter(known => known !== uuid);
