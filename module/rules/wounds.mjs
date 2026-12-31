/**
 * Wound calculations: vital wounds, severity, the injury catalog lookup, the Shock Roll target and the Stun Test bonus.
 *
 * Pure: no Foundry globals; values come from module/config/ (wounds.mjs, combat.mjs).
 */
import { DAMAGE_ASPECTS, VITAL_STATES, VITAL_STATES_FEMALE, VITAL_WOUNDS, VITAL_MIN_LEVEL, VITAL_MAX_LEVEL, INJURY_TYPES, MIN_WOUND_LEVEL, MAX_WOUND_LEVEL, SEVERITY_BY_LEVEL, SEVERITY_TOP, SHOCK_TARGET_FACTOR } from "../config/index.mjs";
import { locationKey } from "./locations.mjs";
import { capTarget } from "./d100.mjs";

/**
 * Vital state of a Wound Level at a location type: Dire and Devastating wounds to a vital location take the victim out or leave them dying.
 *
 * @param {string} locType a location type (an old key is read as the type it became)
 * @param {number} woundLevel
 * @returns {""|"out"|"dying"} "" when the location is not vital or the level is too low
 */
export function vitalWoundFor(locType, woundLevel) {
  const entry = VITAL_WOUNDS[locationKey(locType)];
  if (!entry || woundLevel < VITAL_MIN_LEVEL) return "";
  return entry[Math.min(VITAL_MAX_LEVEL, woundLevel)] ?? "";
}

/**
 * Severity for a Wound Level: 1 Superficial, 2 Light, 3 Moderate, 4 Severe, 5 Dire, 6+ Devastating (SEVERITY_BY_LEVEL). A level that is not a number counts as 0 (Superficial).
 *
 * @param {number} level
 * @returns {string} a key of INJURY_SEVERITIES
 */
export function severityKey(level) {
  const lvl = Number(level) || 0;
  return SEVERITY_BY_LEVEL.find(row => lvl <= row.max)?.key ?? SEVERITY_TOP;
}

/** A Wound Level kept between MIN_WOUND_LEVEL and MAX_WOUND_LEVEL (a level that is not a number stays not a number: the caller decides what that means). */
export const clampWoundLevel = (level) => Math.max(MIN_WOUND_LEVEL, Math.min(MAX_WOUND_LEVEL, level));

/**
 * Which special fields the injury sheet shows for a kind of injury: the place, fatal wound and treatment of a wound from a blow, a cut, a stab or fire (`physical`); heavy bleeding for a cut and a stab; the arrowhead for a stab; the Contagion text (Nákaza) for a disease. A tick that is set stays visible whatever the kind, so a wound never carries a hidden bleeding or arrowhead nobody can take off.
 *
 * @param {string} aspect the kind of injury (a key of INJURY_CAUSES, "" when none)
 * @param {{heavyBleeding?: boolean, arrowhead?: boolean, contagion?: string, symptoms?: string}} [now] what is ticked or written now
 * @returns {{physical: boolean, bleeding: boolean, arrowhead: boolean, contagion: boolean, symptoms: boolean}}
 */
export const woundFields = (aspect, { heavyBleeding = false, arrowhead = false, contagion = "", symptoms = "" } = {}) => ({
  physical: Object.hasOwn(DAMAGE_ASPECTS, aspect),
  bleeding: aspect === "edged" || aspect === "piercing" || heavyBleeding === true,
  arrowhead: aspect === "piercing" || arrowhead === true,
  contagion: aspect === "disease" || String(contagion ?? "").trim() !== "",
  symptoms: aspect === "disease" || String(symptoms ?? "").trim() !== ""
});

/**
 * Look up the injury type entry for an aspect and a Wound Level (the level is clamped to MIN_WOUND_LEVEL..MAX_WOUND_LEVEL).
 *
 * @param {string} aspect a damage aspect (blunt, edged, piercing, fire)
 * @param {number} level
 * @returns {{name: string, heavyBleeding: boolean, amputation: boolean}|null} null for an unknown aspect
 */
export function injuryFor(aspect, level) {
  const lvl = clampWoundLevel(level);
  return INJURY_TYPES[aspect]?.[lvl] ?? null;
}

/**
 * Shock Roll target: d100 against SHOCK_TARGET_FACTOR (2) x Condition %, capped with capTarget (rules/d100.mjs). Condition 25 % gives 50, every point closer to 0 makes it harder.
 *
 * Pure: no Foundry globals. A percent that is not a number counts as 0. The cap is capTarget's.
 *
 * @param {number} pct Condition percentage (system.condition.pct, never negative)
 * @returns {number}
 */
export function shockTarget(pct) {
  return capTarget(Math.max(0, SHOCK_TARGET_FACTOR * (Number(pct) || 0)));
}

/**
 * The choices of the fatal wound of an injury (the state it leaves the victim in): nothing, knocked out, dying, beheaded. The label keys are SCARMARK.Injury.*; a woman gets the female forms ("vyřazena z boje", "mrtva").
 *
 * @param {boolean} female whether the wounded character is a woman
 * @returns {{key: string, label: string}[]}
 */
export const vitalChoices = (female = false) => [
  { key: "", label: "SCARMARK.Injury.vitalNone" },
  { key: "out", label: female ? "SCARMARK.Injury.vitalChoiceOutF" : "SCARMARK.Injury.vitalChoiceOut" },
  { key: "dying", label: "SCARMARK.Injury.vitalChoiceDying" },
  { key: "dead", label: female ? "SCARMARK.Injury.vitalChoiceDeadF" : "SCARMARK.Injury.vitalChoiceDead" }
];

/** The label key of a fatal wound state ("out", "dying", "dead") for a man or a woman; "" for no state. */
export const vitalStateKey = (vital, female = false) => (female ? VITAL_STATES_FEMALE : VITAL_STATES)[vital] ?? "";
