/**
 * Penalty model (reworked in 1.5.6, the owner's decisions of 2026-12-02). Each source lowers ATTRIBUTES (attribute rolls, Move), and a skill feels them through its one attribute: every point its attribute is lowered (or raised) by an effect, fatigue, a wound or the load moves its ESL by ATTRIBUTE_SKILL_STEP (config/skills.mjs, rules/derived.mjs attributeSkillShift). A manual change of the stored attribute moves no skill. The psionic talents still take the fixed SKILL_PENALTY_PER_POINT per fatigue and wound point instead (rules/derived.mjs skillPenaltyOf).
 *  - Fatigue: -1 to every attribute per FATIGUE_STEP points.
 *  - Load: carrying capacity = STR + STA in kg (the stored values: no effect on an attribute and no penalty changes it, an effect on the capacity itself does);
 *    -1 AGL per started LOAD_STEP (20 %) above it, at most the actor's base AGL; more
 *    than LOAD_MAX_FACTOR x capacity cannot be carried at all.
 *  - Wounds: Condition = Endurance - WL; at or below a band's share of Endurance
 *    the WOUND_ATTRIBUTES (DEX, AGL, PER) lose the band's points. Bands are checked in
 *    order, the lowest share first.
 * Endurance, the carrying capacity and Vitality come from the stored attributes only (no effect on an attribute and no fatigue changes them, an effect on the value itself does), so they stay easy to work out at a table.
 */
export const FATIGUE_STEP = 2;
export const LOAD_STEP = 0.2;
export const LOAD_MAX_FACTOR = 2;
/** The most Load steps that count: the steps between the capacity and LOAD_MAX_FACTOR x capacity (5). */
export const LOAD_MAX_STEPS = Math.round((LOAD_MAX_FACTOR - 1) / LOAD_STEP);
export const WOUND_ATTRIBUTES = ["dex", "agl", "per"];

/** The attribute that loses one point per Load step (carrying more than the capacity). */
export const LOAD_PENALTY_ATTRIBUTE = "agl";
export const CONDITION_BANDS = [
  { max: 0.25, penalty: 2, key: "critical" },
  { max: 0.5, penalty: 1, key: "wounded" }
];

/** At or below this share of Endurance every new wound calls for a Shock Roll: the share of the heaviest Condition band (0.25). Macros may read it as SCARMARK.SHOCK_THRESHOLD. */
export const SHOCK_THRESHOLD = CONDITION_BANDS[0].max;

/**
 * Mastery cap for d100 success tests. A skill/attribute/esoteric/combat target (ESL/EML, after all modifiers) is capped at this value, so even ESL >= 100 keeps a ~5% failure chance (rolls 96-00), of which 1% (a rolled 00/100) is a Critical Failure. Applied via capTarget() in rules/d100.mjs; also used by the d100 Shock Roll.
 */
export const ESL_CAP = 95;

/** Attributes that make up Endurance (the average of their stored values). */
export const ENDURANCE_ATTRIBUTES = ["str", "sta", "wil"];

/** Carrying capacity in kg = the sum of these attributes (their stored values), then the effects on system.mods.capacity. */
export const LOAD_CAPACITY_ATTRIBUTES = ["str", "sta"];

/** Load % shown when the actor can carry nothing (capacity 0) but carries something. */
export const LOAD_PCT_OVERLOADED = 999;

/** ESL a psionic talent loses per penalty point (fatigue steps + wound band points); the skills feel these through their attribute instead (ATTRIBUTE_SKILL_STEP). Macros may read it as SCARMARK.SKILL_PENALTY_PER_POINT. */
export const SKILL_PENALTY_PER_POINT = 5;

/** A new actor's Condition starts at (and is at most) this value until Endurance is derived. */
export const CONDITION_INITIAL = 100;

/** The lowest Condition maximum a token bar shows (Endurance 0 still gives a bar of 1). */
export const CONDITION_MAX_FLOOR = 1;

/** Factor between a share (0.25) and the percent shown (25). */
export const PERCENT = 100;

/** Nerve (the owner's decision of 2026-12-02): this attribute's stored value minus the stress points the GM gives (system.resources.stress), never below 0. A test of nerve in a frightening or stressful situation rolls against it instead of the attribute; the attribute itself and what comes from it (Initiative, Endurance) stay as they are. */
export const NERVE_ATTRIBUTE = "wil";
