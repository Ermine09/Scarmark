/** World-time values. Pure data. */

/** Seconds per unit of an effect duration (the same table Foundry uses for ActiveEffect durations). Rounds and turns are combat time and have no entry. */
export const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600, days: 86400, weeks: 604800 };

/** World-time seconds one combat round takes (CONFIG.time.roundTime). */
export const COMBAT_ROUND_SECONDS = 60;

/** The seasons in the order of the year: the day each begins (month 1-12, day of the month) and the hour of its sunrise and sunset. Fixed (owner, 2026-11-29); weather is to build on them. */
export const SEASONS = [
  { id: "spring", month: 3, day: 20, sunrise: 6, sunset: 19 },
  { id: "summer", month: 6, day: 20, sunrise: 5, sunset: 21 },
  { id: "autumn", month: 9, day: 22, sunrise: 7, sunset: 19 },
  { id: "winter", month: 12, day: 21, sunrise: 8, sunset: 17 }
];

/** Hours dawn and dusk take, with the sunrise and the sunset in their middle. */
export const TWILIGHT_HOURS = 4;

/** Scene darkness (0 light - 1 dark) in full day and in a night without a moon, how much of the night darkness a full moon takes away, and the step the darkness is rounded to. */
export const DAY_DARKNESS = 0;
export const NIGHT_DARKNESS = 1;
export const MOONLIGHT = 0.4;
export const DARKNESS_STEP = 0.1;

/**
 * The moon. Its age counts from a new moon on day `newMoonDay` (days of world time: 5 February 2000 in the calendar of foundry/calendar.mjs), shifted by `shiftDays`; a cycle lasts `cycleDays`. The phases in order: how many days of the cycle each takes and how much of the full moon's light it gives. The numbers are the moon the campaign had in Simple Calendar, so the phases go on without a jump.
 */
export const MOON = {
  newMoonDay: 730535,
  shiftDays: 0.5,
  cycleDays: 29.53059,
  phases: [
    { id: "new", days: 1, light: 0 },
    { id: "waxingCrescent", days: 6.38265, light: 0.25 },
    { id: "firstQuarter", days: 1, light: 0.5 },
    { id: "waxingGibbous", days: 6.38265, light: 0.75 },
    { id: "full", days: 1, light: 1 },
    { id: "waningGibbous", days: 6.38265, light: 0.75 },
    { id: "lastQuarter", days: 1, light: 0.5 },
    { id: "waningCrescent", days: 6.38265, light: 0.25 }
  ]
};

/** The buttons of the time panel that move the time, in seconds, in the order shown; a negative one goes back. */
export const TIME_STEPS = [-86400, -3600, -600, 600, 3600, 86400];

/** How many moves of the time the undo button of the time panel keeps. */
export const TIME_UNDO_STEPS = 3;

/** Real milliseconds after a move of the time in which a new effect counts as made by the move (the follower the end of an effect puts on), so that undoing the move takes it away. */
export const TIME_UNDO_WINDOW_MS = 10000;

/** Real milliseconds the sweeps by time stay off after an undo: longer than their delay (250 to 500 ms), so that none runs on the state the undo has just put back. */
export const TIME_UNDO_QUIET_MS = 2000;

/** The fields of a wound (`system.<field>`) that healing by time changes. */
export const WOUND_TIME_FIELDS = ["woundLevel", "healDays", "healStamp", "vital"];
