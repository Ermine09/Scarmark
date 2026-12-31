/**
 * What the time panel shows (sheets/time-panel.mjs). Pure: it gets the date and the sky and returns texts or the lang keys and numbers to make them from.
 */

import { UNIT_SECONDS } from "../config/index.mjs";
import { wholeLength } from "../rules/index.mjs";

/** The picture of each moon phase. */
const MOON_GLYPHS = { new: "🌑", waxingCrescent: "🌒", firstQuarter: "🌓", waxingGibbous: "🌔", full: "🌕", waningGibbous: "🌖", lastQuarter: "🌗", waningCrescent: "🌘" };

/** The units a step is labelled in, the largest first. */
const STEP_UNITS = ["days", "hours", "minutes"];

const twoDigits = (value) => String(value).padStart(2, "0");

/** A time of day, "7:05". */
const clockText = (hour, minute) => `${hour}:${twoDigits(minute)}`;

/** The label of a button that moves the time: the largest unit that divides the step, with its sign. */
export function stepLabel(seconds) {
  const unit = STEP_UNITS.find(name => seconds % UNIT_SECONDS[name] === 0) ?? "minutes";
  const size = UNIT_SECONDS[unit];
  return { key: `SCARMARK.Time.step.${unit}`, amount: `${seconds < 0 ? "-" : "+"}${Math.abs(seconds) / size}` };
}

/** What is left of a length of time in the largest unit it is a whole number of, rounded to the minute (2 hours, not 120 minutes; a day and 2 hours is 26 hours; 90 minutes stays 90 minutes): the lang key SCARMARK.Time.step.<unit> and the amount. */
export function lengthLabel(seconds) {
  const { value, units } = wholeLength(seconds, { toMinute: true });
  return { key: `SCARMARK.Time.step.${units}`, amount: `${value}` };
}

/** The picture of a moon phase. */
export const moonGlyph = (moon) => MOON_GLYPHS[moon.id];

/**
 * @param {object} now helpers/world-time.mjs worldNow(): hour, minute, season, moon
 */
export function skyView({ hour, minute, season, moon }) {
  return {
    clock: clockText(hour, minute),
    seasonKey: `SCARMARK.Time.season.${season.id}`,
    sunrise: clockText(season.sunrise, 0),
    sunset: clockText(season.sunset, 0),
    moonGlyph: moonGlyph(moon),
    moonKey: `SCARMARK.Time.moon.${moon.id}`
  };
}
