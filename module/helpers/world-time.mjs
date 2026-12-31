/**
 * The time of the world as the system reads and moves it: the date and the sky now, moving the time, and the darkness of the scenes that follow it. The time itself is Foundry's world time; the calendar is foundry/calendar.mjs.
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { SEASONS } from "../config/index.mjs";
import { seasonOn, moonPhaseAt, darknessAt, dayOfYear, clockDateText, parseClockDate, durationSeconds, effectEndTime } from "../rules/index.mjs";
import { lengthLabel } from "../view/time-view.mjs";
import { warn } from "./notify.mjs";
import { isActiveGM } from "./gm-relay.mjs";
import { recordTimeMove } from "./time-undo.mjs";

/** How long a scene takes to fade to its new darkness, in milliseconds. */
const DARKNESS_FADE_MS = 3000;

/** The current world time, or null when the time module makes the getter throw. */
export function currentWorldTime() {
  try { return game.time?.worldTime ?? null; } catch { return null; }
}

/** The date, time, season and moon of the world now. Month, day and weekday (1 = Monday) count from 1. */
export function worldNow() {
  const c = game.time.components;
  const date = { year: c.year, month: c.month + 1, day: c.dayOfMonth + 1, weekday: c.dayOfWeek + 1, hour: c.hour, minute: c.minute };
  return { ...date, season: seasonOn(date.month, date.day), moon: moonPhaseAt(game.time.worldTime) };
}

/** A moment of the world time (seconds) as "hh:mm dd.mm.yyyy" in the calendar of the world; "" for none. */
export function worldTimeText(time) {
  if (!Number.isFinite(time)) return "";
  const c = game.time.calendar.timeToComponents(time);
  return clockDateText({ year: c.year, month: c.month + 1, day: c.dayOfMonth + 1, hour: c.hour, minute: c.minute });
}

/** The world time (seconds) of a date written "hh:mm dd.mm.yyyy" or "dd.mm.yyyy"; null when it is not written so or the calendar has no such day. */
export function worldTimeFromText(text) {
  const moment = parseClockDate(text);
  if (!moment || !isDate(moment.year, moment.month, moment.day)) return null;
  const day = dayOfYear(monthDaysOf(moment.year), moment.month, moment.day);
  return game.time.calendar.componentsToTime({ year: moment.year, day, hour: moment.hour, minute: moment.minute });
}

/** A year as it is read: a year before the era has its mark. */
export const yearText = (year) => (year < 0 ? game.i18n.format("SCARMARK.History.YearBeforeEra", { year: -year }) : String(year));

/** The length of each month of a year. The calendar has no leap years before year 0; such a year gets the long February, so that no event of 29 February is refused. */
function monthDaysOf(year) {
  const calendar = game.time.calendar;
  const leap = year < 0 || calendar.isLeapYear(year);
  return calendar.months.values.map(m => (leap ? m.leapDays ?? m.days : m.days));
}

/** Whether there is such a day: a whole year, a month from 1 and a day that month has. */
export const isDate = (year, month, day) => Number.isInteger(year) && dayOfYear(monthDaysOf(year), month, day) !== null;

/**
 * A month of a year from 1 on, as the calendar window shows it: how long its week is, the column of its 1st (from 0), and each day with its moon phase and the season that begins on it, if one does.
 */
export function monthInfo(year, month) {
  const calendar = game.time.calendar;
  const monthDays = monthDaysOf(year);
  const times = Array.from({ length: monthDays[month - 1] }, (_, index) => calendar.componentsToTime({ year, day: dayOfYear(monthDays, month, index + 1) }));
  return {
    weekLength: calendar.days.values.length,
    firstWeekday: calendar.timeToComponents(times[0]).dayOfWeek,
    days: times.map((time, index) => ({ day: index + 1, moon: moonPhaseAt(time), season: SEASONS.find(s => s.month === month && s.day === index + 1) ?? null }))
  };
}

/** What an effect still lasts, in the largest unit that fits (2 h, 30 min; a switched-off one shows its whole length); Foundry's own label when the effect has no length in world time (permanent, combat rounds). */
export function effectDurationText(effect) {
  const source = { ...effect._source, flags: effect.flags };
  const now = currentWorldTime();
  const end = effectEndTime(source);
  const seconds = effect.disabled ? durationSeconds(source.duration) : end !== null && now !== null ? end - now : null;
  if (seconds === null) return effect.duration?.label ?? "";
  const { key, amount } = lengthLabel(seconds);
  return game.i18n.format(key, { amount });
}

/** Move the time of the world by a number of seconds, back when it is negative (GM only). */
export async function advanceTime(seconds) {
  if (!game.user.isGM || !seconds) return;
  await recordTimeMove();
  await game.time.advance(seconds);
}

/**
 * Set the date and the time of the world (GM only). A date that does not exist is refused with a warning.
 *
 * @param {{year: number, month: number, day: number, hour: number, minute: number}} date month and day count from 1
 * @returns {Promise<boolean>} whether the time was set
 */
export async function setWorldDate({ year, month, day, hour, minute }) {
  if (!game.user.isGM) return false;
  const calendar = game.time.calendar;
  const inRange = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
  // Core counts the leap years before a year only from year 1 on.
  const valid = Number.isInteger(year) && year >= 1 && inRange(hour, calendar.days.hoursPerDay - 1) && inRange(minute, calendar.days.minutesPerHour - 1);
  const ofYear = valid ? dayOfYear(monthDaysOf(year), month, day) : null;
  if (ofYear === null) {
    warn("SCARMARK.Time.badDate");
    return false;
  }
  await recordTimeMove();
  await game.time.set({ year, day: ofYear, hour, minute, second: 0 });
  return true;
}

/** Whether SmallTime is active: while it is, it sets the darkness of the scenes, so the system leaves it alone. */
export const smallTimeActive = () => game.modules.get("smalltime")?.active === true;

/** Whether the darkness of a scene follows the time of day. A scene that was never set takes over what it was set to in SmallTime (its data stays on the scene when the module is off). */
export function sceneFollowsTime(scene) {
  return (scene.flags?.[SYSTEM_ID]?.[FLAGS.timeDarkness] ?? scene.flags?.smalltime?.["darkness-link"]) === true;
}

export async function setSceneFollowsTime(scene, follows) {
  await scene.setFlag(SYSTEM_ID, FLAGS.timeDarkness, follows === true);
}

/** The darkness a scene that follows the time has now. */
function darknessNow() {
  const { hour, minute, season, moon } = worldNow();
  return darknessAt(hour + minute / game.time.calendar.days.minutesPerHour, season, moon);
}

/**
 * Give the active scene and the scene the GM looks at the darkness of the time of day, where they follow it (the active GM's client only). A scene whose darkness is locked keeps it.
 */
export async function applySceneDarkness() {
  if (!isActiveGM() || smallTimeActive()) return;
  const scenes = new Set([game.scenes.active, canvas.scene].filter(Boolean));
  const darkness = darknessNow();
  for (const scene of scenes) {
    if (!sceneFollowsTime(scene) || scene.environment.darknessLock || scene.environment.darknessLevel === darkness) continue;
    await scene.update({ "environment.darknessLevel": darkness }, { animateDarkness: DARKNESS_FADE_MS });
  }
}
