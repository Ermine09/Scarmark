/**
 * Effect durations in world-time seconds.
 *
 * Pure: no Foundry globals. The seconds per unit are config/time.mjs UNIT_SECONDS; rounds and turns are combat time and have no entry, so they give null.
 */
import { UNIT_SECONDS } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { effectFlags } from "./effect-flags.mjs";


/**
 * Length of a timed duration in seconds, or null when it has no world-time length (no duration, rounds/turns, or a value of 0 or less).
 *
 * @param {{value?: number, units?: string}|undefined} duration an ActiveEffect duration
 * @returns {number|null}
 */
export function durationSeconds(duration) {
  if (duration && UNIT_SECONDS[duration.units] && duration.value > 0) return duration.value * UNIT_SECONDS[duration.units];
  return null;
}

/** The units a length is shown in, the largest first (no weeks: 14 days reads better than 2 weeks). */
const WHOLE_UNITS = ["days", "hours", "minutes", "seconds"];

/**
 * A length in seconds in the largest unit it is a whole number of: a day and 2 hours is 26 hours, 90 minutes stays 90 minutes, 3 hours is 3 hours. With `toMinute` a length of a minute or more is rounded to the minute first (what is left of a running effect: 2 h 59 min 53 s is 3 hours).
 *
 * @param {number} seconds
 * @param {{toMinute?: boolean}} [o]
 * @returns {{value: number, units: string}}
 */
export function wholeLength(seconds, { toMinute = false } = {}) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const length = toMinute && total >= UNIT_SECONDS.minutes ? Math.round(total / UNIT_SECONDS.minutes) * UNIT_SECONDS.minutes : total;
  const units = WHOLE_UNITS.find(unit => length >= UNIT_SECONDS[unit] && length % UNIT_SECONDS[unit] === 0) ?? "seconds";
  return { value: length / UNIT_SECONDS[units], units };
}

/**
 * A duration as it is shown and edited: one in world time in its largest whole unit (10800 seconds is 3 hours, the same length); combat rounds and turns, and no duration, as they are.
 *
 * @param {{value?: number, units?: string}|undefined} duration an ActiveEffect duration
 * @returns {{value: number|null, units: string}}
 */
export function shownDuration(duration) {
  const seconds = durationSeconds(duration);
  return seconds === null ? { value: duration?.value ?? null, units: duration?.units ?? "seconds" } : wholeLength(seconds);
}

/**
 * The world time an effect ends at, from its raw data: the end stamp of a consumed one, else its start plus its duration. Null when it has none (permanent, combat time, not started).
 *
 * @param {object} source the raw data of the effect (`effect._source`)
 * @returns {number|null}
 */
export function effectEndTime(source) {
  const stamp = effectFlags(source)[FLAGS.expireWorldTime];
  if (Number.isFinite(stamp)) return stamp;
  const seconds = durationSeconds(source?.duration);
  const start = source?.start?.time;
  return seconds !== null && Number.isFinite(start) ? start + seconds : null;
}

/**
 * The year a world time falls in, in a calendar whose every `leapInterval`th year is a leap year, year 0 included (leapStart 0, foundry/calendar.mjs). Foundry's own split shows the last day of a leap year as 1 January of the next one, which is why the system has its own.
 *
 * @returns {{year: number, second: number, leapYear: boolean}} the year, the seconds since it began, and whether it is a leap year
 */
export function calendarYear(time, { secondsPerDay, daysPerYear, daysPerLeapYear, leapInterval }) {
  const cycleDays = daysPerLeapYear + (leapInterval - 1) * daysPerYear;
  const day = Math.floor(time / secondsPerDay);
  const cycle = Math.floor(day / cycleDays);
  const inCycle = day - cycle * cycleDays;
  const afterLeap = inCycle < daysPerLeapYear ? 0 : 1 + Math.floor((inCycle - daysPerLeapYear) / daysPerYear);
  const daysBefore = cycle * cycleDays + (afterLeap ? daysPerLeapYear + (afterLeap - 1) * daysPerYear : 0);
  return { year: cycle * leapInterval + afterLeap, second: time - daysBefore * secondsPerDay, leapYear: afterLeap === 0 };
}

/** The day of the year (0 = 1 January) of a month (1-12) and a day of it, or null when the month has no such day. `monthDays` is the length of each month in that year. */
export function dayOfYear(monthDays, month, day) {
  const length = monthDays[month - 1];
  if (!Number.isInteger(day) || !length || day < 1 || day > length) return null;
  return monthDays.slice(0, month - 1).reduce((sum, days) => sum + days, 0) + day - 1;
}

/** Whether an effect duration is a timed one (world time, or combat rounds and turns) as opposed to permanent. */
export function isTimedDuration(duration) {
  return Boolean(duration?.rounds > 0 || duration?.turns > 0 || (duration?.value > 0 && duration?.units));
}

/**
 * The way back from clockDateText: "hh:mm dd.mm.yyyy", or just "dd.mm.yyyy" (the time then is 00:00). Null when it is not written so; whether the day exists is for the calendar to say.
 *
 * @param {string} text
 * @returns {{year: number, month: number, day: number, hour: number, minute: number}|null}
 */
export function parseClockDate(text) {
  const match = /^\s*(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})\.(\d{1,2})\.(-?\d{1,6})\s*$/.exec(String(text ?? ""));
  if (!match) return null;
  const [hour, minute, day, month, year] = [match[1] ?? 0, match[2] ?? 0, match[3], match[4], match[5]].map(Number);
  return hour > 23 || minute > 59 ? null : { year, month, day, hour, minute };
}

const pad = (value, length = 2) => String(value).padStart(length, "0");

/**
 * A moment as the sheets write it: "hh:mm dd.mm.yyyy" (a year before the era has a minus sign).
 *
 * @param {{year: number, month: number, day: number, hour: number, minute: number}} moment month and day from 1
 * @returns {string}
 */
export const clockDateText = ({ year, month, day, hour, minute }) => `${pad(hour)}:${pad(minute)} ${pad(day)}.${pad(month)}.${year < 0 ? "-" : ""}${pad(Math.abs(year), 4)}`;
