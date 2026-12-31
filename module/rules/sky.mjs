/**
 * The sky over the world: the season, the moon and how dark it is. Pure: the world time and the date are parameters; the values are in config/time.mjs.
 */
import { SEASONS, TWILIGHT_HOURS, DAY_DARKNESS, NIGHT_DARKNESS, MOONLIGHT, DARKNESS_STEP, MOON, UNIT_SECONDS } from "../config/index.mjs";

/** The season of a date (month 1-12): the last one that has begun, and before the first of the year still the last one (winter). */
export function seasonOn(month, day) {
  return SEASONS.findLast(s => month > s.month || (month === s.month && day >= s.day)) ?? SEASONS.at(-1);
}

/** The moon phase of a world time: it changes at midnight. */
export function moonPhaseAt(worldTime) {
  const day = Math.floor(worldTime / UNIT_SECONDS.days);
  const cycles = (day - MOON.newMoonDay) / MOON.cycleDays;
  let age = (cycles - Math.floor(cycles)) * MOON.cycleDays + MOON.shiftDays;
  for (const phase of MOON.phases) {
    if (age < phase.days) return phase;
    age -= phase.days;
  }
  return MOON.phases[0];
}

/** How much of the day there is at an hour (0 night, 1 day): it rises through dawn and falls through dusk. */
function daylightAt(hour, { sunrise, sunset }) {
  const half = TWILIGHT_HOURS / 2;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  return Math.min(clamp((hour - (sunrise - half)) / TWILIGHT_HOURS), clamp((sunset + half - hour) / TWILIGHT_HOURS));
}

/**
 * The darkness of a scene that follows the time of day.
 *
 * @param {number} hour the time of day in hours, with the minutes as a fraction (0 - 24)
 * @param {{sunrise: number, sunset: number}} season
 * @param {{light: number}} moon the phase: the more light, the less dark the night
 */
export function darknessAt(hour, season, moon) {
  const night = NIGHT_DARKNESS - MOONLIGHT * moon.light;
  const darkness = night + (DAY_DARKNESS - night) * daylightAt(hour, season);
  return Number((Math.round(darkness / DARKNESS_STEP) * DARKNESS_STEP).toFixed(2));
}
