/**
 * Healing by time. A wound keeps ONE number, the days left until it is healed; its Wound Level follows from that number, downwards only. Whatever shortens or prolongs the healing (treatment, a leech, the GM's own edit) changes the number and nothing else.
 *
 * Pure: no Foundry globals; values come from module/config/ (wounds.mjs).
 */
import { wholeCount } from "./money.mjs";
import { HEAL_DAYS, MAX_WOUND_LEVEL, DEVASTATING_HOLD_DAYS, VITAL_MIN_LEVEL, SECONDS_PER_HEAL_DAY, BLEEDING_WL_AT_START } from "../config/index.mjs";

/** Days a fresh wound of this level needs to heal completely; 0 for no wound. A level above the highest counts as the highest. */
export const fullHealDays = (level) => HEAL_DAYS[Math.min(MAX_WOUND_LEVEL, wholeCount(level))] ?? 0;

/** The days left of a wound: the stored number, or those of a fresh wound of its level when none is stored yet. */
export const healDaysLeft = (wound) => wound.healDays ?? fullHealDays(wound.woundLevel);

/**
 * The Wound Level of a wound with this many days left. Never above the level it has now. A Devastating wound stays Devastating while more than DEVASTATING_HOLD_DAYS days are left, then it is as bad as any wound with that many days.
 *
 * @param {number} days days left
 * @param {number} level the level the wound has now
 * @returns {number} 0 = healed
 */
export function levelForDays(days, level) {
  if (days <= 0) return 0;
  if (level >= MAX_WOUND_LEVEL && days > DEVASTATING_HOLD_DAYS) return level;
  let found = 1;
  while (found < MAX_WOUND_LEVEL - 1 && HEAL_DAYS[found] < days) found++;
  return Math.min(level, found);
}

/** Whether a wound heals by days now: only in the days mode (healMode ""), not while it bleeds heavily and not while it leaves its victim dying (or dead). */
export const healingRuns = ({ heavyBleeding, vital, healMode = "" }) => !healMode && !heavyBleeding && vital !== "dying" && vital !== "dead";

/** The Wound Levels heavy bleeding adds to a wound: BLEEDING_WL_AT_START at once and those the combat rounds have added (`bleedWl`); none once it does not bleed. */
export const activeBleedWl = (heavyBleeding, bleedWl) => (heavyBleeding ? BLEEDING_WL_AT_START + Math.max(0, Number(bleedWl) || 0) : 0);

/**
 * What a wound's number of days and level are after the world time moved. Whole days only; the rest of a started day counts the next time. A wound that does not heal now (and one without a start) starts counting at this time, and so does one whose time was turned back.
 *
 * @param {{woundLevel: number, healDays: number|null, healStamp: number|null, vital?: string}} wound
 * @param {number} now world time in seconds
 * @param {boolean} runs see healingRuns
 * @returns {object|null} the fields to change (healStamp, and healDays, woundLevel, vital when days passed); null when nothing changes
 */
export function healingStep(wound, now, runs) {
  const stamp = wound.healStamp;
  if (!runs || stamp === null || stamp === undefined || now < stamp) return stamp === now ? null : { healStamp: now };
  const passed = Math.floor((now - stamp) / SECONDS_PER_HEAL_DAY);
  if (passed < 1) return null;
  const healDays = Math.max(0, healDaysLeft(wound) - passed);
  const woundLevel = levelForDays(healDays, wound.woundLevel);
  return {
    healStamp: stamp + passed * SECONDS_PER_HEAL_DAY,
    healDays,
    woundLevel,
    // A knock-out of a wound that has healed below the vital levels is over.
    ...(wound.vital === "out" && woundLevel < VITAL_MIN_LEVEL ? { vital: "" } : {})
  };
}

/**
 * What else changes when somebody edits a wound, by hand or by an effect of the game: a new Wound Level starts with the full days of that level, a new number of days sets the level (downwards only), a stopped bleeding takes its added Wound Levels away, and healing that starts again counts from now.
 *
 * @param {{woundLevel: number, healDays: number|null, healStamp: number|null, heavyBleeding: boolean, vital: string, devastating: boolean}} wound as it is
 * @param {object} change the changed fields of its system data
 * @param {number|null} now world time in seconds, null when unknown
 * @returns {object} the extra fields
 */
export function woundEdit(wound, change, now) {
  const extra = {};
  const levelChanged = change.woundLevel !== undefined && change.woundLevel !== wound.woundLevel;
  const daysChanged = change.healDays !== undefined && change.healDays !== null && change.healDays !== healDaysLeft(wound);
  if (levelChanged && !daysChanged) {
    extra.healDays = fullHealDays(change.woundLevel);
    if (now !== null) extra.healStamp = now;
  } else if (daysChanged && !levelChanged && wound.woundLevel > 0) {
    extra.woundLevel = levelForDays(change.healDays, wound.woundLevel);
  }
  if (levelChanged && change.woundLevel >= MAX_WOUND_LEVEL) extra.devastating = true;
  if (change.heavyBleeding === false) extra.bleedWl = 0;
  const after = { heavyBleeding: change.heavyBleeding ?? wound.heavyBleeding, vital: change.vital ?? wound.vital };
  if (now !== null && !healingRuns(wound) && healingRuns(after)) extra.healStamp = now;
  return extra;
}

/**
 * How many times a bleed got worse since `stamp`, and the stamp to keep. Without a stamp, or with one ahead of the clock (the time was moved back), counting starts now.
 *
 * @param {number|null} stamp world time the count last reached
 * @param {number} now world time
 * @param {number} interval seconds of one step
 * @returns {{ticks: number, stamp: number}}
 */
export function bleedTicks(stamp, now, interval) {
  if (!Number.isFinite(stamp) || now < stamp) return { ticks: 0, stamp: now };
  const ticks = Math.floor((now - stamp) / interval);
  return { ticks, stamp: stamp + ticks * interval };
}
