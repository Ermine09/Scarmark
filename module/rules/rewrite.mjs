/** Immediate effects: what applying one writes into the stored values of a character or an item (it rewrites the value in the sheet once, and nothing stays in Effects). Pure. */
import { applyItemMods } from "./item-mods.mjs";
import { getPath } from "./path.mjs";
import { QUALITY_MAX, SKILL_MOD_KEY_PREFIX, PICK_REF, FRACTIONAL_ITEM_STATS, BOOLEAN_ITEM_STATS } from "../config/index.mjs";

/** An attribute base, or the attribute of the player's choice (config/actions.mjs PICK_REF, replaced before the rewrite). */
const ATTRIBUTE_BASE = new RegExp(`^system\\.attributes\\.([a-z]+|${PICK_REF})\\.base$`);

/** The stored resources of a character an immediate effect can rewrite: Fatigue, and Nerves (Vyklidňovač takes them away at once). */
const REWRITABLE_RESOURCES = ["system.resources.fatigue", "system.resources.stress"];

/**
 * The stored value a character effect key rewrites, or null when the key is not a stored value (the mods of `system.mods.*` only exist while an effect is on).
 *
 * @param {string} key the change key
 * @returns {{kind: "actor", path: string}|{kind: "skill", name: string}|null} an attribute base, the fatigue or the nerves of the actor, or the level of the character's skill of that name
 */
export function rewriteTarget(key) {
  if (ATTRIBUTE_BASE.test(key) || REWRITABLE_RESOURCES.includes(key)) return { kind: "actor", path: key };
  return key.startsWith(SKILL_MOD_KEY_PREFIX) && key.length > SKILL_MOD_KEY_PREFIX.length ? { kind: "skill", name: key.slice(SKILL_MOD_KEY_PREFIX.length) } : null;
}

/**
 * The new stored values after the changes: per key, the changes applied in priority order to its current value, never below 0.
 *
 * @param {Object<string, number>} current key -> the stored value now
 * @param {{key: string, type: "add"|"override", value: number, priority: number}[]} changes see item-mods.mjs changeOf
 * @returns {Object<string, number>} key -> new value, for the keys that have a current value
 */
export function rewrittenValues(current, changes) {
  const result = {};
  for (const key of Object.keys(current)) {
    const own = changes.filter(change => change.key === key);
    if (own.length) result[key] = Math.max(0, Math.round(applyItemMods(current[key], own)));
  }
  return result;
}

/** The lowest value a rewritten item stat may get (none: any number). */
const ITEM_STAT_FLOOR = { weight: 0, value: 0, woundLevel: 0 };

/**
 * The fields of an item an immediate effect rewrites, as an update ({ "system.attack": 7, ... }). A weapon's impact of -1 ("lacks the aspect") and durability of 0 (natural weapon) are left alone; weapon durability stops at the schema maximum; weight, value and Wound Level never go below 0; a whole-number stat is rounded; a yes-or-no stat (Heavy Bleeding) is yes when the result is above 0. Stats the item does not have are ignored.
 *
 * @param {string} type the item type
 * @param {object} system the item's stored system data
 * @param {Object<string, {type: string, value: number, priority: number}[]>} mods the changes per stat, see item-mods.mjs itemModsOf
 */
export function rewrittenItem(type, system, mods) {
  const update = {};
  for (const [stat, changes] of Object.entries(mods)) {
    const stored = getPath(system, stat);
    if (BOOLEAN_ITEM_STATS.includes(stat)) {
      if (typeof stored === "boolean") update[`system.${stat}`] = applyItemMods(stored ? 1 : 0, changes) > 0;
      continue;
    }
    if (!Number.isFinite(stored) || (stat.startsWith("impact.") && stored < 0) || (stat === "quality" && stored <= 0)) continue;
    const raw = applyItemMods(stored, changes);
    const value = Math.max(stat.startsWith("impact.") ? 0 : (ITEM_STAT_FLOOR[stat] ?? -Infinity), FRACTIONAL_ITEM_STATS.includes(stat) ? raw : Math.round(raw));
    update[`system.${stat}`] = stat === "quality" ? Math.min(type === "weapon" ? QUALITY_MAX : Infinity, Math.max(1, value)) : value;
  }
  return update;
}
