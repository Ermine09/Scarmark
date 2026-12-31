/** Modifiers on the stats of an item (gear, weapon, armor, wound): an Active Effect on the item (not transferring to the owner) with changes on ITEM_MOD_KEY_PREFIX keys adds to a stat, multiplies it or sets it. The stored fields are never touched; the item exposes the result as system.effective and combat, the load and the wounds read that. The same changes, read by applyItemMods, are what a character's derived stats (Condition, Move, Burden ...) and the rewrites of immediate effects apply. Pure. */
import { ITEM_MOD_KEY_PREFIX, ITEM_MOD_DEFAULT_PRIORITY, CHANGE_MODE_TYPES, DAMAGE_ASPECTS, WOUND_MOD_KEY_PREFIX, WOUND_MOD_STATS } from "../config/index.mjs";
import { getPath } from "./path.mjs";
import { changesOf } from "./effect-flags.mjs";

/** The kind of a change: "add", "multiply", "upgrade" (at least), "downgrade" (at most) or "override" (shown as "set"); null for any other (custom), which the rules ignore. A V14 `type`, or the older numeric `mode`; neither stated means add. */
function changeType(change) {
  if (change.type) return change.type in ITEM_MOD_DEFAULT_PRIORITY ? change.type : null;
  return change.mode === undefined ? "add" : CHANGE_MODE_TYPES[change.mode] ?? null;
}

/** The priority of a change: the one it states, else the default of its type (add before set, so a set wins). */
const priorityOf = (change, type) => (change.priority === null || change.priority === undefined || change.priority === "" || !Number.isFinite(Number(change.priority)) ? ITEM_MOD_DEFAULT_PRIORITY[type] : Number(change.priority));

/**
 * A change as the rules read it: { key, type: "add"|"override", value: number, priority }, or null when it is another kind of change or has no number.
 *
 * @param {{key?: string, type?: string, mode?: number, value?: *, priority?: *}} change one change of an effect
 */
export function changeOf(change) {
  const type = changeType(change);
  const value = Number(change.value);
  return type && Number.isFinite(value) && change.value !== "" && change.value !== null ? { key: String(change.key ?? ""), type, value, priority: priorityOf(change, type) } : null;
}

/** A change of an effect that is a stat of an item (its key starts with the item-mod prefix), as the rules read it; null for any other. */
const itemChangeOf = (change) => (String(change.key ?? "").startsWith(ITEM_MOD_KEY_PREFIX) ? changeOf(change) : null);

/**
 * The item-stat changes of the effects of an item, per stat.
 *
 * @param {Array<{disabled?: boolean, transfer?: boolean, system?: {changes?: object[]}, changes?: object[]}>} effects the item's effects (those that are disabled or that transfer to the owner count for nothing)
 * @returns {Object<string, {type: "add"|"override", value: number, priority: number}[]>} stat -> changes, e.g. { "impact.edged": [{ type: "add", value: 2, priority: 20 }] }
 */
export function itemModsOf(effects) {
  const mods = {};
  for (const effect of effects ?? []) {
    if (effect.disabled || effect.transfer) continue;
    for (const change of changesOf(effect)) {
      const read = itemChangeOf(change);
      if (read) (mods[read.key.slice(ITEM_MOD_KEY_PREFIX.length)] ??= []).push({ type: read.type, value: read.value, priority: read.priority });
    }
  }
  return mods;
}

/**
 * The wound rules of a character's effects that hit a wound of one cause: the changes on `system.mods.wound.<cause>.<stat>` and on `system.mods.wound.any.<stat>`, per stat (the same shape as itemModsOf, so injuryEffective applies them).
 *
 * @param {Array<{disabled?: boolean, system?: {changes?: object[]}, changes?: object[]}>} effects the effects that apply to the character (the disabled ones count for nothing)
 * @param {string} aspect the cause of the wound ("" for a wound made by hand: only the "any" rules hit it)
 * @returns {Object<string, {type: string, value: number, priority: number}[]>}
 */
export function woundRuleMods(effects, aspect) {
  const mods = {};
  for (const effect of effects ?? []) {
    if (effect.disabled) continue;
    for (const change of changesOf(effect)) {
      const key = String(change.key ?? "");
      if (!key.startsWith(WOUND_MOD_KEY_PREFIX)) continue;
      const [cause, stat] = key.slice(WOUND_MOD_KEY_PREFIX.length).split(".");
      if (!WOUND_MOD_STATS.includes(stat) || (cause !== "any" && cause !== aspect)) continue;
      const read = changeOf(change);
      if (read) (mods[stat] ??= []).push({ type: read.type, value: read.value, priority: read.priority });
    }
  }
  return mods;
}

/** Two sets of changes per stat as one (the changes of the first, then of the second). */
export const mergeMods = (first, second) => Object.fromEntries([...new Set([...Object.keys(first), ...Object.keys(second)])].map(stat => [stat, [...(first[stat] ?? []), ...(second[stat] ?? [])]]));

/** What one change does to the value so far. */
const APPLY = {
  add: (value, by) => value + by,
  multiply: (value, by) => value * by,
  upgrade: (value, by) => Math.max(value, by),
  downgrade: (value, by) => Math.min(value, by),
  override: (value, by) => by
};

/** A stat with its changes applied in priority order (equal priorities in the order the effects are on the item): an add adds, a multiply multiplies, at least and at most bound it, a set replaces the value so far. */
export function applyItemMods(base, changes = []) {
  return [...changes].sort((a, b) => a.priority - b.priority).reduce((value, change) => (APPLY[change.type] ?? APPLY.add)(value, change.value), base);
}

/** A whole-number stat with its changes applied, rounded (a multiply can leave a fraction). */
const applyWhole = (base, changes) => Math.round(applyItemMods(base, changes));

/**
 * The changes of a character's effects, per change key, as the rules read them (see changeOf): what the derived stats that are worked out after the effects (Condition, Endurance, Move, Burden, the ESL of a skill) apply themselves, because a multiply or a set cannot be summed into an accumulator as an add can.
 *
 * @param {Array<{system?: {changes?: object[]}, changes?: object[]}>} effects the effects that apply (an actor's appliedEffects)
 * @returns {Object<string, {type: string, value: number, priority: number}[]>} key -> changes
 */
export function statChangesOf(effects) {
  const byKey = {};
  for (const effect of effects ?? []) {
    for (const change of changesOf(effect)) {
      const read = changeOf(change);
      if (read) (byKey[read.key] ??= []).push({ type: read.type, value: read.value, priority: read.priority });
    }
  }
  return byKey;
}

/** The stats of a gear item, a missile or a container with the modifiers applied: the weight and value of one unit, never below 0 (not rounded: a weight can be 0.5). Weapons and armor add theirs to it. */
export const gearEffective = (item, mods) => ({
  weight: Math.max(0, applyItemMods(item.weight ?? 0, mods.weight)),
  value: Math.max(0, applyItemMods(item.value ?? 0, mods.value))
});

/** The stats of an injury with the modifiers applied: the Wound Level (never below 0) and Heavy Bleeding (yes when the result is above 0). */
export function injuryEffective(injury, mods) {
  return {
    woundLevel: Math.max(0, applyWhole(injury.woundLevel ?? 0, mods.woundLevel)),
    heavyBleeding: applyItemMods(injury.heavyBleeding ? 1 : 0, mods.heavyBleeding) > 0
  };
}

/** The weapon stats with the modifiers applied. An impact of -1 ("this weapon lacks the aspect") and a durability of 0 ("not a breakable weapon", natural weapons) stay as they are. */
export function weaponEffective(weapon, mods) {
  const impact = {};
  for (const aspect of Object.keys(DAMAGE_ASPECTS)) {
    const base = weapon.impact?.[aspect] ?? 0;
    impact[aspect] = base < 0 ? base : applyWhole(base, mods[`impact.${aspect}`]);
  }
  const quality = weapon.quality ?? 0;
  return {
    quality: quality > 0 ? applyWhole(quality, mods.quality) : quality,
    attack: applyWhole(weapon.attack ?? 0, mods.attack),
    defense: applyWhole(weapon.defense ?? 0, mods.defense),
    specialization: applyWhole(weapon.specialization ?? 0, mods.specialization),
    impact,
    ...gearEffective(weapon, mods)
  };
}

/** The armor protection with the modifiers applied, its durability with the durability modifiers applied (never below 0; a worn-out piece, 0, and Natural Armor, -1, stay as they are), and its weight and value. The stored durability is what wear lowers. */
export function armorEffective(armor, mods) {
  const protection = {};
  for (const aspect of Object.keys(DAMAGE_ASPECTS)) protection[aspect] = applyWhole(armor.protection?.[aspect] ?? 0, mods[`protection.${aspect}`]);
  const quality = armor.quality ?? 0;
  return { protection, quality: quality > 0 ? Math.max(0, applyWhole(quality, mods.quality)) : quality, ...gearEffective(armor, mods) };
}

/**
 * A stat of an item as the rules see it: the effective value (modifiers applied) when the item has one, else the stored one.
 *
 * @param {object} system the item's system data
 * @param {string} path e.g. "attack", "impact.edged", "protection.blunt", "quality", "weight", "woundLevel"
 */
export function effectiveStat(system, path) {
  return getPath(system?.effective, path) ?? getPath(system, path);
}
