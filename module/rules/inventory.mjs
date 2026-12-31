/**
 * Inventory calculations: item totals (weight and value x quantity), the carried weight by category (gearSummary), item weights, container capacity and contents, the chest layout, stack split and merge, and the copies a transfer between actors creates.
 *
 * Pure: no Foundry globals. "Items" are plain objects shaped like the Foundry documents they stand for ({id, type, name, sort, system}), so the Node tests can feed them directly.
 */
import { STACK_TYPES, CONTAINER_NEST_LEVELS, QUIVER_CAPACITY } from "../config/index.mjs";
import { ammoHeldBy, ammoKind } from "./names.mjs";
import { effectiveStat } from "./item-mods.mjs";
import { isMeasuredItem } from "./tags.mjs";

/**
 * Gear totals: an item's weight and value are per unit, the totals multiply them by the quantity.
 *
 * @param {number} weight per-unit weight
 * @param {number} value per-unit value
 * @param {number} quantity
 * @returns {{totalWeight: number, totalValue: number}}
 */
export function itemTotals(weight, value, quantity) {
  return { totalWeight: weight * quantity, totalValue: value * quantity };
}

/**
 * Builds the "does this item count as carried?" check of an actor. An item does when it is carried itself and every container above it (the one it is stored in, and the one that one is stored in) is carried too, so storing a container drops its whole contents' weight. An item whose container is missing counts as carried; a missing `carried` flag counts as not carried.
 *
 * @param {(id: string) => object|undefined} getContainer looks an item up by id (an actor's items collection get)
 * @returns {(item: object) => boolean}
 */
export const gearIsCarried = (getContainer) => (item) => {
  const seen = new Set();
  for (let current = item; ;) {
    if (!current.system.carried) return false;
    const containerId = current.system.container;
    if (!containerId || seen.has(containerId)) return true;
    seen.add(containerId);
    const container = getContainer(containerId);
    if (!container) return true;
    current = container;
  }
};

/**
 * Carried weight by category: the derived totalWeight (own stack weight) of every carried item, summed per category. Weapons, missiles and armor each have their own sum; gear and containers are "miscGear".
 *
 * @param {{filter: Function}} items the actor's items (an array or a collection with filter)
 * @param {(item: object) => boolean} isCarried see gearIsCarried
 * @returns {{weapon: number, missile: number, armor: number, miscGear: number, total: number}} in the stored weight unit
 */
export function gearSummary(items, isCarried) {
  const sumOwn = (types) => items
    .filter(i => types.includes(i.type) && isCarried(i))
    .reduce((sum, i) => sum + (i.system.totalWeight ?? 0), 0);

  const weapon = sumOwn(["weapon"]);
  const missile = sumOwn(["missile"]);
  const armor = sumOwn(["armor"]);
  const miscGear = sumOwn(["gear", "potion", "container"]);
  const total = weapon + missile + armor + miscGear;
  return { weapon, missile, armor, miscGear, total };
}

/**
 * Weight stored in a container and whether it is over the container's capacity: the ACTOR SHEET version (Gear and Containers tabs, the container item sheet's Stored tab).
 *
 * DIFFERS from containerFill below (KNOWN OPEN DECISION, do not unify without a decision): this one sums the contents' derived `totalWeight` and is over only when strictly above the capacity (`>`, no tolerance). containerFill sums ownWeight of the direct children and tolerates float noise (`> capacity + 1e-9`); the chest / inventory view and the item tooltip use that one.
 *
 * Pure: no Foundry globals. `contents` are the items stored in the container (their derived totalWeight, see itemTotals); a missing totalWeight counts as 0.
 *
 * @param {Array<{system: {totalWeight?: number}}>} contents
 * @param {number} maxCapacity the container's maximum stored weight
 * @returns {{contentWeight: number, overCapacity: boolean}}
 */
export function containerLoad(contents, maxCapacity) {
  const contentWeight = contents.reduce((sum, i) => sum + (i.system.totalWeight ?? 0), 0);
  return { contentWeight, overCapacity: contentWeight > maxCapacity };
}

/** Weight of an item's own stack: per-unit weight (with the effects on the item, rules/item-mods.mjs) x quantity, never negative; 0 when either is not a number. */
export function ownWeight(item) {
  const weight = Number(effectiveStat(item?.system, "weight") ?? 0);
  const quantity = Number(item?.system?.quantity ?? 1);
  return Number.isFinite(weight) && Number.isFinite(quantity) ? Math.max(0, weight) * Math.max(0, quantity) : 0;
}

/** A stored value as a number, or null when it is empty or not a number. */
const numeric = (raw) => (raw == null || raw === "" || !Number.isFinite(Number(raw)) ? null : Number(raw));

/** Weight shown for an item: its derived totalWeight when that is a number, else its own stack weight. */
export const itemWeight = (item) => (item ? (numeric(item.system?.totalWeight) ?? ownWeight(item)) : 0);

/** A container's capacity, or null when it has none set (empty, not a number or negative). */
export function containerCapacity(box) {
  const value = numeric(box?.system?.maxCapacity);
  return value === null || value < 0 ? null : value;
}

/** The items stored directly in a container (not the container itself). */
export const directChildren = (items, id) => (id ? items.filter(i => i.id !== id && i.system?.container === id) : []);

/** Everything stored in a container at any depth (not the container itself); a stored reference that loops back is followed once only. */
export function descendantsOf(items, id) {
  const found = [];
  const seen = new Set([id]);
  let level = [id];
  while (level.length) {
    const next = [];
    for (const parent of level) {
      for (const child of items) {
        if (child.system?.container === parent && !seen.has(child.id)) {
          seen.add(child.id);
          found.push(child);
          next.push(child.id);
        }
      }
    }
    level = next;
  }
  return found;
}

/** How many containers deep a container sits: 0 at the top level, 1 inside a top-level container. */
export function containerDepth(items, id) {
  const byId = new Map(items.map(item => [item.id, item]));
  const seen = new Set([id]);
  let depth = 0;
  for (let parent = byId.get(id)?.system?.container; parent && byId.has(parent) && !seen.has(parent); parent = byId.get(parent).system?.container) {
    seen.add(parent);
    depth += 1;
  }
  return depth;
}

/** How many levels of containers lie below a container: 0 when it holds none. */
export function containerHeight(items, id) {
  const seen = new Set([id]);
  let level = [id];
  let height = 0;
  for (;;) {
    const next = items.filter(item => item.type === "container" && level.includes(item.system?.container) && !seen.has(item.id));
    if (!next.length) return height;
    next.forEach(item => seen.add(item.id));
    level = next.map(item => item.id);
    height += 1;
  }
}

/**
 * May something be stored in the container `boxId`? Any item may, but a container only when the levels stay within CONTAINER_NEST_LEVELS: a pouch goes into a backpack (and the pouch's items with it), a purse does not go into the pouch that is in the backpack, and a container never goes into itself or into what it holds. "" (no container, the top level) is always fine.
 *
 * @param {object[]} items the items of the actor that has the container `boxId`
 * @param {string} boxId the container to store in ("" for none)
 * @param {{isContainer?: boolean, height?: number, id?: string}} [moved] what is stored: a container (with the levels of containers it holds, and its own id when it is on this same actor)
 * @returns {boolean}
 */
export function canStoreInto(items, boxId, moved = {}) {
  if (!boxId) return true;
  if (items.find(item => item.id === boxId)?.type !== "container") return false;
  if (!moved.isContainer) return true;
  if (moved.id && moved.id === boxId) return false;
  return containerDepth(items, boxId) + 1 + (moved.height ?? 0) <= CONTAINER_NEST_LEVELS;
}

/** May this container be stored in any container at all? Not when it holds containers itself and that would pass CONTAINER_NEST_LEVELS (a backpack with a pouch in it goes nowhere). */
export const canBeStored = (items, id) => containerHeight(items, id) + 1 <= CONTAINER_NEST_LEVELS;

/**
 * What a move puts into a container, as canStoreInto asks for it: a container with the levels of containers it holds (and its own id when it moves within one actor), anything else as a plain item.
 *
 * @param {object[]} items the items of the actor the moved item is on now
 * @param {object} item the moved item
 * @param {boolean} sameActor whether it stays on this actor
 */
export const movedOf = (items, item, sameActor) => (item.type === "container" ? { isContainer: true, height: containerHeight(items, item.id), id: sameActor ? item.id : "" } : {});

/** Weight of everything stored in a container, the contents of the containers inside it too. */
export const contentsWeight = (items, id) => descendantsOf(items, id).reduce((sum, i) => sum + ownWeight(i), 0);

/** More than a capacity (null: none), past float noise: the over test of containerFill and fullContainer. */
const exceeds = (used, capacity) => capacity !== null && used > capacity + 1e-9;

/**
 * How full a container is: the CHEST VIEW and TOOLTIP version (view/inventory-view.mjs, view/item-tooltip.mjs).
 *
 * DIFFERS from containerLoad above (KNOWN OPEN DECISION, do not unify without a decision): this one sums ownWeight of the items stored directly in the container (per-unit weight x quantity, never negative) and is over only when more than the capacity plus 1e-9 (float tolerance). containerLoad sums derived totalWeight and uses a strict `>`; the actor sheet tabs use that one.
 *
 * @param {object[]} items all the actor's items
 * @param {object} box the container item
 * @returns {{used: number, capacity: number|null, over: boolean}} over = more stored than the capacity (a container without a capacity is never over)
 */
export function containerFill(items, box) {
  const used = contentsWeight(items, box.id);
  const capacity = containerCapacity(box);
  return { used, capacity, over: exceeds(used, capacity) };
}

/**
 * The container that has no room for `added` more weight put into the container `boxId`: that one, or a container it sits in (what is in a pouch weighs on the backpack too). A container that already holds the moved item gets no heavier by it. A container without a capacity takes anything.
 *
 * @param {object[]} items the items of the actor that has the container `boxId`
 * @param {string} boxId the container something goes into
 * @param {number} added the weight that goes in, with the contents of a moved container
 * @param {string} [movedId] the id of the moved item when it is on this same actor
 * @returns {object|null} the first container it does not fit in, or null when it fits
 */
export function fullContainer(items, boxId, added, movedId) {
  const seen = new Set();
  for (let id = boxId; id && !seen.has(id);) {
    seen.add(id);
    const box = items.find(item => item.id === id);
    if (box?.type !== "container") return null;
    const capacity = containerCapacity(box);
    const inside = descendantsOf(items, id);
    const gain = movedId && inside.some(item => item.id === movedId) ? 0 : added;
    if (gain > 0 && exceeds(contentsWeight(items, id) + gain, capacity)) return box;
    id = box.system?.container;
  }
  return null;
}

/**
 * Why `count` pieces of `item` may not lie in the container `boxId`: "kind" (a quiver takes only arrows, a bolt case only bolts), "count" (more than QUIVER_CAPACITY pieces), or null when it may or the container is neither.
 *
 * @param {object[]} items the items of the actor that has the container
 * @param {string} [movedId] the id of the moved or changed item when it is on this same actor: its stored stack is not counted twice
 */
export function quiverRefusal(items, boxId, item, count, movedId) {
  const holds = ammoHeldBy(items.find(i => i.id === boxId));
  if (!holds) return null;
  if (ammoKind(item) !== holds) return "kind";
  const inside = directChildren(items, boxId).filter(i => i.id !== movedId).reduce((sum, i) => sum + Number(i.system?.quantity ?? 1), 0);
  return inside + count > QUIVER_CAPACITY ? "count" : null;
}

/**
 * The chest layout: every container with the non-container items stored in it, in the containers' sort order, plus the "orphans" (items whose container no longer exists).
 *
 * @returns {{boxes: {box: object, children: object[]}[], orphans: object[]}}
 */
export function chestLayout(items) {
  const boxes = items.filter(i => i.type === "container").sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const ids = new Set(boxes.map(b => b.id));
  return {
    boxes: boxes.map(box => ({ box, children: directChildren(items, box.id).filter(i => i.type !== "container") })),
    orphans: items.filter(i => i.type !== "container" && i.system?.container && !ids.has(i.system.container))
  };
}

/**
 * The containers in the order of the Containers section of the Gear tab (and of the store dialog): a container that is not inside another one comes first (by `sort`), the containers stored in it follow, one step in for each level (`depth`). A container whose own container is gone counts as top level.
 *
 * @param {object[]} items all the actor's items
 * @returns {{box: object, depth: number}[]}
 */
export function containerTree(items) {
  const byOrder = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
  const boxes = items.filter(i => i.type === "container");
  const boxIds = new Set(boxes.map(i => i.id));
  const walk = (box, depth, seen) => [{ box, depth }, ...boxes.filter(other => other.system?.container === box.id && !seen.has(other.id)).sort(byOrder).flatMap(inner => {
    seen.add(inner.id);
    return walk(inner, depth + 1, seen);
  })];
  return boxes.filter(box => !boxIds.has(box.system?.container)).sort(byOrder).flatMap(box => walk(box, 0, new Set([box.id])));
}

/** Two sort keys in order: numbers by value, text by name with the digits read as numbers and case ignored. */
export const compareKeys = (a, b) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" }));

/** Can this quantity be split in two? Returns the stack that stays and the stack that moves, or null (needs a whole number of at least 2). */
export function splitQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 2) return null;
  const keep = Math.ceil(quantity / 2);
  return { keep, moved: quantity - keep };
}

/** Can exactly one unit be split off this quantity? Returns the stack that stays (quantity - 1) and the one unit that moves, or null (needs a whole number of at least 2). Unlike splitQuantity (half, rounded up), this always moves exactly one: a change meant for one physical thing (an alteration, a repair) must not land on the whole stack it was picked from. */
export function splitOneQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 2) return null;
  return { keep: quantity - 1, moved: 1 };
}

const IGNORED_KEYS = new Set(["_id", "_stats", "sort", "origin"]);
const QUANTITY_KEYS = ["quantity", "totalWeight", "totalValue"];

/** The data with every object's keys in the same order (the `ignored` keys left out), so two equal values compare equal as text. */
export function canonical(value, ignored = new Set()) {
  if (Array.isArray(value)) return value.map(item => canonical(item, ignored));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).filter(k => !ignored.has(k)).sort().map(k => [k, canonical(value[k], ignored)]));
}

/**
 * A string that is equal for two item data objects that are the same except for their quantity (and sort order, ids and origin).
 *
 * @param {object} data an item's source data (item.toObject())
 */
export function stackSignature({ name, type, img, effects, flags, system: raw }) {
  const system = { ...raw };
  for (const key of QUANTITY_KEYS) delete system[key];
  // Two lumps of one measured substance are the same thing in different amounts: the weight and the value are their amounts.
  if (isMeasuredItem(system.tags)) { delete system.weight; delete system.value; }
  return JSON.stringify(canonical({ name, type, img, system, effects: effects ?? [], flags: flags ?? {} }, IGNORED_KEYS));
}

/**
 * The stacks that merge with an item: stackable items with the same name in the same container and a positive whole quantity ("peers"), of which the ones whose signature is identical ("matches").
 *
 * @param {object[]} items all the actor's items
 * @param {object} item the item that was clicked
 * @param {(item: object) => string} signatureOf the signature of an item (stackSignature of its source data)
 * @returns {{peers: object[], matches: object[]}}
 */
export function mergeCandidates(items, item, signatureOf) {
  const peers = items.filter(i =>
    STACK_TYPES.includes(i.type)
    && i.name === item.name
    && (i.system.container ?? "") === (item.system.container ?? "")
    && Number.isSafeInteger(Number(i.system.quantity))
    && Number(i.system.quantity) > 0);
  const signature = signatureOf(item);
  return { peers, matches: peers.filter(i => signatureOf(i) === signature) };
}

/**
 * The item data to create on the target actor for a transfer: the moved item and, for a container, everything stored directly in it. Every copy gets a fresh id that is not taken on the target, a container reference remapped to the new ids (the moved item itself goes into `place`), carried = true, and no folder, ownership or stats.
 *
 * @param {object[]} originals source data of the moved item (first) and its contents
 * @param {string} rootId id of the moved item
 * @param {string} place id of the container on the target the moved item goes into ("" for none)
 * @param {Set<string>} taken ids already used on the target
 * @param {() => string} randomId id generator
 * @returns {{copies: object[], ids: Map<string, string>}} ids maps source id -> new id
 */
export function buildTransferCopies(originals, rootId, place, taken, randomId) {
  const used = new Set(taken);
  const ids = new Map();
  for (const data of originals) {
    let next;
    do { next = randomId(); } while (used.has(next));
    used.add(next);
    ids.set(data._id, next);
  }
  const copies = originals.map(original => {
    const data = structuredClone(original);
    data._id = ids.get(original._id);
    delete data._stats;
    delete data.folder;
    delete data.ownership;
    data.system.container = original._id === rootId ? place : (ids.get(original.system.container) ?? "");
    data.system.carried = true;
    return data;
  });
  return { copies, ids };
}

/**
 * Whether a stack is used up: an item of a type that stacks (STACK_TYPES) whose quantity is 0 or less. Such an item does not stay in the inventory (money after a purchase, the last arrow).
 *
 * @param {string} type the item type
 * @param {number} quantity the quantity it has (or is about to have)
 * @returns {boolean}
 */
export const isUsedUpStack = (type, quantity) => STACK_TYPES.includes(type) && Number(quantity) <= 0;
