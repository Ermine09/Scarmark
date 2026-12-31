/** Parts of an item: what a destroyed item falls into, by the way it is destroyed ("Destroy" is the plain one, "" here). Pure: no Foundry globals. */
import { ACTION_TRIGGER_DESTROYED } from "../config/index.mjs";
import { setOf } from "./actions.mjs";
import { isMeasuredItem, roundAmount } from "./tags.mjs";
import { wholeValue, lumpOf } from "./measured.mjs";

/** The ways an item can be destroyed, in order: the plain one ("") first, then the types its parts name, then the sets of its "when destroyed" actions (finished or not: the button is there as soon as the action has its text); each once. */
export function destroyTypesOf({ parts = [], actions = [] } = {}) {
  const named = [...parts.map(part => String(part.type ?? "").trim()), ...actions.filter(action => action.when === ACTION_TRIGGER_DESTROYED && !action.disabled).map(setOf)].filter(Boolean);
  return ["", ...new Set(named)];
}

/**
 * The ways an item can be destroyed with the name each is shown by (the menu of the trash icon, the buttons of the Parts tab): the name of the first "when destroyed" action of the way, else the text of the way itself; "" for the plain way with no name of its own (the interface says Destroy).
 *
 * @returns {{type: string, label: string}[]}
 */
export function destroyWaysOf({ parts = [], actions = [] } = {}) {
  const named = actions.filter(action => action.when === ACTION_TRIGGER_DESTROYED && !action.disabled);
  return destroyTypesOf({ parts, actions }).map(type => ({ type, label: String(named.find(action => setOf(action) === type && String(action.name ?? "").trim())?.name ?? "").trim() || type }));
}

/** Whether destroying the item is more than deleting it: it has parts, or a "when destroyed" action that is switched on. Without either, the trash icon just deletes it. */
export const hasDestroyContent = ({ parts = [], actions = [] } = {}) => parts.length > 0 || actions.some(action => action.when === ACTION_TRIGGER_DESTROYED && !action.disabled);

/** The parts that a way of destroying gives. */
export const partsOfType = (parts, type) => (parts ?? []).filter(part => String(part.type ?? "").trim() === String(type ?? "").trim());

/**
 * The data of the item a part becomes on a character: the snapshot of the item it was made from (`snapshot`), or a blank gear item for a part with none; the part's name and quantity, the container and the carried state of the destroyed item.
 *
 * @param {{name: string, quantity: number}} part
 * @param {object|undefined} snapshot the item data kept for the part
 * @param {{container: string, carried: boolean}} place where the destroyed item was
 */
export function partItemData(part, snapshot, { container = "", carried = true } = {}) {
  const base = snapshot && snapshot.type ? foundry_clone(snapshot) : { name: part.name, type: "gear", system: {} };
  for (const key of ["_id", "_stats", "folder", "ownership", "sort"]) delete base[key];
  base.name = part.name || base.name;
  const system = { ...(base.system ?? {}), quantity: Math.max(1, Math.round(Number(part.quantity)) || 1), container: container || "", carried };
  // A measured part (oil, wax ...) is one lump: the quantity of the part is its amount in kg, and its value is in proportion to the weight the library item had.
  if (isMeasuredItem(system.tags) && Number(part.quantity) > 0) {
    const whole = Number(base.system?.weight) > 0 ? Number(base.system.weight) : Number(part.quantity);
    system.weight = roundAmount(Number(part.quantity));
    system.value = wholeValue(Number(base.system?.value ?? 0) * (system.weight / whole));
    system.quantity = 1;
  }
  base.system = system;
  return base;
}

/** A deep copy that needs no Foundry (the rules are tested in Node). */
const foundry_clone = (value) => JSON.parse(JSON.stringify(value));

/**
 * The item a GM makes out of the items a player put together for a request: named by the player, its parts are what was used (each with the data of the item it was made from, so it can be taken apart again), its weight is the weight of them all and its value their value, rounded down to a whole number.
 *
 * @param {string} name what the player called it
 * @param {{id: string, name: string, quantity: number, weight: number, value: number, measured?: boolean, snapshot: object, source?: string}[]} entries the items used: `quantity` is the units on the bench (a lump of a measured item is one unit)
 * @returns {{name: string, type: "gear", system: object}}
 */
export function madeItemData(name, entries) {
  const parts = [];
  const partData = {};
  let weight = 0;
  let value = 0;
  for (const entry of entries) {
    const lump = lumpOf({ quantity: entry.quantity, weight: entry.weight, value: entry.value });
    weight += lump.amount;
    value += lump.value;
    parts.push({ id: entry.id, name: entry.name, type: "", quantity: entry.measured ? lump.amount : entry.quantity, source: entry.source ?? "" });
    partData[entry.id] = entry.snapshot;
  }
  return { name: String(name ?? "").trim() || entries[0]?.name || "", type: "gear", system: { quantity: 1, weight: roundAmount(weight), value: wholeValue(value), carried: true, container: "", parts, partData } };
}
