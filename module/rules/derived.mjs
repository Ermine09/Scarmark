/**
 * Derived actor stats: Skill Base, Endurance, Load, Condition band, the fixed skill penalty and the skill ESL.
 *
 * Pure: no Foundry globals. data/base-actor-schema.mjs applyDerivedCombat reads the actor and calls these; the numbers (steps, factors, bands) come from module/config/.
 */
import { LOAD_STEP, LOAD_MAX_FACTOR, LOAD_PCT_OVERLOADED, PERCENT, CONDITION_BANDS, CONDITION_MAX_FLOOR, SKILL_PENALTY_PER_POINT, LEGACY_SKILL_CATEGORIES, SKILL_MOD_KEY_PREFIX, FATIGUE_STEP, WOUND_ATTRIBUTES, LOAD_PENALTY_ATTRIBUTE, VITAL_RANK, ATTRIBUTE_SKILL_STEP, SKILL_CAP_MULTIPLIER } from "../config/index.mjs";
import { applyItemMods } from "./item-mods.mjs";

/**
 * Skill Base (SB): the rounded average of the base values of the attributes a skill or psionic talent is built on (a skill has one since 1.5.6, so its SB is that attribute; a psionic talent and an old skill item still have three). Built before the Active Effects apply, so it is the stored value.
 *
 * `attributes` is the actor's system.attributes object (each entry has a `base`), or undefined when the item is not embedded on an actor (compendium), which gives 0. A key missing from `attributes` counts as 0.
 *
 * @param {Object<string, {base?: number}>|undefined} attributes
 * @param {string[]} keys the attribute keys (attribute1, attribute2, attribute3)
 * @returns {number}
 */
export function skillBase(attributes, keys) {
  if (!attributes) return 0;
  const values = keys.map(key => attributes[key]?.base ?? 0);
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/**
 * The most a stored skill level should be: the Skill Base (the stored attribute) x SKILL_CAP_MULTIPLIER. The sheet marks a level above it; equipment, specialization and effects still add above it.
 *
 * @param {number} sb
 * @returns {number}
 */
export const skillCapOf = (sb) => sb * SKILL_CAP_MULTIPLIER;

/**
 * What the ESL of a skill gains (or loses, negative) from its attributes being changed by effects and penalties: the rounded average of (effective - stored) over its attributes, x ATTRIBUTE_SKILL_STEP. A lowered DEX by 2 costs a DEX skill 10; a manual change of the stored value moves nothing. An attribute with no `stored` value counts as unchanged by effects (the difference is then only the penalties).
 *
 * @param {Object<string, {base?: number, stored?: number, effective?: number}>} attributes the prepared system.attributes
 * @param {string[]} keys the skill's attribute keys
 * @returns {number}
 */
export function attributeSkillShift(attributes, keys) {
  const known = keys.filter(key => attributes?.[key]);
  if (!known.length) return 0;
  const diffs = known.map(key => {
    const attr = attributes[key];
    return (attr.effective ?? attr.base ?? 0) - (attr.stored ?? attr.base ?? 0);
  });
  return (Math.round(diffs.reduce((sum, d) => sum + d, 0) / diffs.length) * ATTRIBUTE_SKILL_STEP) || 0;
}

/**
 * Nerve: the stored attribute (WIL, config/penalties.mjs NERVE_ATTRIBUTE) minus the stress points, never below 0, with the share shown on the sheet.
 *
 * @param {number} stored the stored attribute
 * @param {number|undefined} stress system.resources.stress
 * @returns {{value: number, max: number, stress: number, pct: number}}
 */
export function nerveOf(stored, stress) {
  const max = Math.max(0, stored ?? 0);
  const points = Math.max(0, stress ?? 0);
  const value = Math.max(0, max - points);
  return { value, max, stress: points, pct: max > 0 ? Math.round((value / max) * PERCENT) : 0 };
}

/**
 * Endurance = round(average of the endurance attributes) + the Endurance mod, never below 0.
 *
 * @param {number[]} scores the stored endurance attributes
 * @param {number} [modEndurance] mods.endurance
 * @returns {number}
 */
export function enduranceOf(scores, modEndurance = 0) {
  const sum = scores.reduce((s, v) => s + v, 0);
  return Math.max(0, Math.round(sum / scores.length) + modEndurance);
}

/**
 * Load against capacity: share (Infinity when capacity is 0 and something is carried), the AGL steps lost (1 per started LOAD_STEP above capacity, at most maxSteps, the actor's base AGL), the shown percent and whether the actor carries more than LOAD_MAX_FACTOR x capacity.
 *
 * @param {number} loadKg carried weight in kg
 * @param {number} capacityKg carrying capacity in kg
 * @param {number} [maxSteps] the most steps (the actor's base AGL; no cap when left out)
 * @returns {{share: number, steps: number, pct: number, max: number, overMax: boolean}} `pct` is LOAD_PCT_OVERLOADED when the share is infinite; `max` is the most the actor can carry in kg
 */
export function loadState(loadKg, capacityKg, maxSteps = Infinity) {
  const share = capacityKg > 0 ? loadKg / capacityKg : (loadKg > 0 ? Infinity : 0);
  const over = Math.round((share - 1) * 1000) / 1000;   // drop float noise (36 / 30 - 1 = 0.2)
  const steps = over > 0 ? Math.min(maxSteps, Math.ceil(over / LOAD_STEP - 1e-9)) : 0;
  return {
    share,
    steps,
    pct: Number.isFinite(share) ? Math.round(share * PERCENT) : LOAD_PCT_OVERLOADED,
    max: capacityKg * LOAD_MAX_FACTOR,
    overMax: loadKg > capacityKg * LOAD_MAX_FACTOR
  };
}

/** A weight in kg rounded up to 0.1 kg, after the float noise of a subtraction is rounded off to the gram. */
const tenthsUp = (kg) => Math.ceil(Math.round(kg * 1000) / 100) / 10;

/** A weight in kg rounded down to 0.1 kg, after the float noise of a subtraction is rounded off to the gram. */
const tenthsDown = (kg) => Math.floor(Math.round(kg * 1000) / 100) / 10;

/**
 * How many kg an actor has to put down for its burden to drop one level (the Burden tooltip of the sheet header): down to the load where the level below begins (capacity x (1 + (steps - 1) x LOAD_STEP)), rounded up to 0.1 kg so that putting down the amount shown is enough. 0 when the load costs no step.
 *
 * @param {number} loadKg carried weight in kg
 * @param {number} capacityKg carrying capacity in kg
 * @returns {number}
 */
export function loadToShed(loadKg, capacityKg) {
  const { steps } = loadState(loadKg, capacityKg);
  if (!steps) return 0;
  const lighter = capacityKg > 0 ? capacityKg * (1 + (steps - 1) * LOAD_STEP) : 0;   // no capacity: all of it has to go
  return Math.max(0, tenthsUp(loadKg - lighter));
}

/**
 * How many kg more an actor can carry before the load costs a step (the Burden tooltip of a sheet header when there is no burden): the room under the capacity, rounded down to 0.1 kg so that taking the amount shown is safe. 0 at or over the capacity.
 *
 * @param {number} loadKg carried weight in kg
 * @param {number} capacityKg carrying capacity in kg
 * @returns {number}
 */
export const loadRoom = (loadKg, capacityKg) => tenthsDown(Math.max(0, capacityKg - loadKg));

/**
 * Condition band from the current Condition and Endurance. At 0 or below the band is "out" (or "dying" for a dying vital wound) with the first (heaviest) band's penalty; above 0 the first CONDITION_BANDS entry whose share the Condition is at or below applies, else "ok".
 *
 * @param {number} condition
 * @param {number} endurance
 * @param {""|"out"|"dying"} vital
 * @returns {{share: number, band: string, penalty: number}}
 */
export function conditionState(condition, endurance, vital) {
  const share = endurance > 0 ? condition / endurance : 0;
  if (condition <= 0) return { share, band: vital === "dying" ? "dying" : "out", penalty: CONDITION_BANDS[0].penalty };
  const hit = CONDITION_BANDS.find(b => share <= b.max);
  return hit ? { share, band: hit.key, penalty: hit.penalty } : { share, band: "ok", penalty: 0 };
}

/**
 * The Condition percent shown on the sheet: the share of Endurance x PERCENT, rounded.
 *
 * @param {number} share Condition / Endurance, see conditionState
 * @returns {number}
 */
export const conditionPctOf = (share) => Math.round(share * PERCENT);

/**
 * The Condition resource (token bar) for the derived Condition: its maximum is Endurance but never below CONDITION_MAX_FLOOR.
 *
 * @param {number} condition current Condition
 * @param {number} endurance
 * @returns {{value: number, max: number}}
 */
export const conditionResourceOf = (condition, endurance) => ({ value: condition, max: Math.max(CONDITION_MAX_FLOOR, endurance) });

/**
 * Move = the effective AGL (its own fatigue/load/wound penalties already applied) + the Move mod, never below 0.
 *
 * @param {number} aglEffective attributes.agl.effective
 * @param {number} [modMove] mods.move
 * @returns {number}
 */
export const moveOf = (aglEffective, modMove = 0) => Math.max(0, (aglEffective ?? 0) + modMove);

/**
 * A derived stat with the changes of the character's effects on its key (Condition, Endurance, Move, Burden): Foundry sums the adds into the `system.mods.*` accumulator, which is the add as long as the key has only adds; a multiply, at least, at most or set on the key changes the accumulator itself, so then every change of the key applies to the stat here, in priority order as on an item (rules/item-mods.mjs applyItemMods: by default a multiply first, then the adds, a set last). Not rounded.
 *
 * @param {number} base the stat before any effect
 * @param {number} accumulated the `system.mods.*` accumulator of the key
 * @param {{type: string, value: number, priority: number}[]} [changes] the changes on the key (rules/item-mods.mjs statChangesOf)
 * @returns {number}
 */
export function derivedStatOf(base, accumulated, changes) {
  if (!(changes ?? []).some(change => change.type !== "add")) return base + (Number.isFinite(accumulated) ? accumulated : 0);
  return applyItemMods(base, changes);
}

/**
 * The Move resource (token bar): value and maximum are both the Move in metres.
 *
 * @param {number} move
 * @returns {{value: number, max: number}}
 */
export const moveResourceOf = (move) => ({ value: move, max: move });

/**
 * The fixed ESL penalty of a psionic talent: (fatigue steps + wound band points) x SKILL_PENALTY_PER_POINT, whatever its attributes. Load is not part of it. Since 1.5.6 the skills no longer take it: they feel fatigue, wounds, load and effects through their one attribute (attributeSkillShift).
 *
 * @param {{fatiguePenalty: number, woundPenalty: number}} penalties the same points that lower the attributes
 * @returns {number} ESL points lost (0 or more)
 */
export const skillPenaltyOf = ({ fatiguePenalty, woundPenalty }) => (fatiguePenalty + woundPenalty) * SKILL_PENALTY_PER_POINT;

/**
 * Per-skill ESL OVERRIDES from the actor's applied Active Effects. A change `system.mods.skill.<Skill Name>` of type override SETS that skill's ESL to the value outright (e.g. Antidote: Vitality = 50); type add stays a plain bonus and is not collected here. When several overrides hit one skill, the highest priority wins (Foundry's own override order, default priority 50). A non-numeric value is ignored.
 *
 * @param {Array<{system?: {changes?: Array<{key?: string, type?: string, value?: *, priority?: number}>}}>} effects the actor's applied effects
 * @returns {Object<string, number>} lower-cased skill name -> ESL
 */
export function skillOverridesOf(effects) {
  const found = [];
  for (const effect of effects) {
    for (const change of effect.system?.changes ?? []) {
      if (change.type !== "override" || !change.key?.startsWith(SKILL_MOD_KEY_PREFIX)) continue;
      const value = Number(change.value);
      if (!Number.isFinite(value)) continue;
      found.push({ name: change.key.slice(SKILL_MOD_KEY_PREFIX.length).toLowerCase(), value, priority: change.priority ?? 50 });
    }
  }
  found.sort((a, b) => a.priority - b.priority);
  const byName = {};
  for (const o of found) byName[o.name] = o.value;
  return byName;
}

/**
 * The Zodiac Sign bonus of a skill or psionic talent for an actor's sunsign (0 when none matches or the actor has no sunsign).
 *
 * @param {Array<{sunsign?: string, bonus?: number}>|undefined} bonuses the item's sunsignBonuses
 * @param {string|undefined} sunsign the actor's sunsign
 * @returns {number}
 */
export const sunsignBonusOf = (bonuses, sunsign) => bonuses?.find(entry => entry.sunsign && entry.sunsign === sunsign)?.bonus ?? 0;

/**
 * The category mod that applies to a skill or psionic talent: a talent takes the psionic mod, a skill the mod of its category plus its legacy keys. Transitional: an old effect (Hangover III) lists the same value on every pre-1.0.51 key (physical, communication, craft ...), which now fold into ONE category, so the legacy keys are not summed; the one with the largest absolute value counts once (an old effect on a pre-1.0.51 category key still reaches it). A one-off migration (now only in git history) merged such keys in the data of the worlds it ran on.
 *
 * @param {string} itemType "skill" or "psionic"
 * @param {string} category the skill's category
 * @param {Object<string, number>} categoryMods the actor's mods.skills
 * @returns {number}
 */
export function skillCategoryMod(itemType, category, categoryMods) {
  if (itemType === "psionic") return categoryMods.psionic;
  const legacy = Object.entries(LEGACY_SKILL_CATEGORIES)
    .filter(([, current]) => current === category)
    .map(([old]) => categoryMods[old] ?? 0)
    .reduce((best, v) => (Math.abs(v) > Math.abs(best) ? v : best), 0);
  return (categoryMods[category] ?? 0) + legacy;
}

/**
 * The Fatigue penalty: 1 point per FATIGUE_STEP of Fatigue (a negative Fatigue counts as 0).
 *
 * @param {number|undefined} fatigue
 * @returns {number}
 */
export const fatiguePenaltyOf = (fatigue) => Math.floor(Math.max(0, fatigue ?? 0) / FATIGUE_STEP);

/**
 * Carried weight in kg from the stored weight units, to a gram.
 *
 * @param {number} storedTotal carried weight in the stored unit
 * @param {number} unitsPerKg stored units per kg (foundry/settings.mjs weightUnitsPerKg)
 * @returns {number}
 */
export const loadKgOf = (storedTotal, unitsPerKg) => Math.round(storedTotal / unitsPerKg * 1000) / 1000;

/**
 * Total Wound Level: the injuries' levels plus the Injury mod, never below 0.
 *
 * @param {Array<number|undefined>} levels the injuries' woundLevel
 * @param {number} [modInjury] mods.injury
 * @returns {number}
 */
export const woundLevelOf = (levels, modInjury = 0) => Math.max(0, levels.reduce((sum, l) => sum + (l ?? 0), 0) + (modInjury ?? 0));

/**
 * The worst vital state of a list.
 *
 * @param {Array<""|"out"|"dying"|undefined>} vitals
 * @returns {""|"out"|"dying"} "" when none is vital
 */
export const worstVital = (vitals) => vitals.reduce((worst, v) => ((VITAL_RANK[v ?? ""] ?? 0) > (VITAL_RANK[worst] ?? 0) ? (v ?? "") : worst), "");

/**
 * Current Condition: 0 with a vital wound, else Endurance minus the Wound Level, never below 0.
 *
 * @param {number} endurance
 * @param {number} wl total Wound Level
 * @param {""|"out"|"dying"} vital
 * @returns {number}
 */
export const conditionOf = (endurance, wl, vital) => (vital ? 0 : Math.max(0, endurance - wl));

/**
 * An attribute after the penalties: Fatigue hits all of them, Load steps one attribute (AGL), the Condition band's wound penalty the WOUND_ATTRIBUTES (DEX, AGL). Never below 0.
 *
 * @param {string} key
 * @param {number} base
 * @param {{fatiguePenalty: number, loadSteps: number, woundPenalty: number}} penalties
 * @returns {number}
 */
export function effectiveAttribute(key, base, { fatiguePenalty, loadSteps, woundPenalty }) {
  let penalty = fatiguePenalty;
  if (key === LOAD_PENALTY_ATTRIBUTE) penalty += loadSteps;
  if (WOUND_ATTRIBUTES.includes(key)) penalty += woundPenalty;
  return Math.max(0, base - penalty);
}

/**
 * Skill ESL: an Override replaces the result; otherwise level + sunsign bonus + category mod + skill mod - the fixed skill penalty, never below 0.
 *
 * @param {{level?: number, sunsignBonus: number, categoryMod: number, skillMod: number, penalty: number, override?: number}} parts
 * @returns {number}
 */
export const skillEslOf = ({ level, sunsignBonus, categoryMod, skillMod, penalty, override }) =>
  Math.max(0, override ?? ((level ?? 0) + sunsignBonus + categoryMod + skillMod - penalty));

/**
 * ESL of a skill or psionic talent that is not (yet) prepared by an actor, e.g. one in a compendium: its level, never below 0. The actor's applyDerivedCombat replaces it with skillEslOf. A missing level gives NaN (pinned by the golden skill-base cases).
 *
 * @param {number} level
 * @returns {number}
 */
export const standaloneEslOf = (level) => Math.max(0, level);
