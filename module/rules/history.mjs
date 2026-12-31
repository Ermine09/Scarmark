/**
 * The events of the calendar and the shape of its months. An event is { year, month (1-12), day (1-31), yearly }; a year before the era (PE) is negative. An event repeats every year unless `yearly` is false; for a repeating one year 0 (the era has none) means it has no year.
 */

/** The repeat code Simple Calendar stored on a note that repeats every year. */
const SIMPLE_CALENDAR_YEARLY = 3;

/**
 * The date of a calendar event as its journal entry holds it: the system's own date, or else the one of a Simple Calendar note (which counts months and days from 0, and whose data stay on the entry when the module is off). Null when the entry is no event.
 *
 * @param {object|undefined} own the flag calendarDate
 * @param {object|undefined} note the Simple Calendar flag noteData
 */
export function eventDate(own, note) {
  if (own) return { year: own.year, month: own.month, day: own.day, yearly: own.yearly !== false };
  const start = note?.startDate;
  return start ? { year: start.year, month: start.month + 1, day: start.day + 1, yearly: note.repeats === SIMPLE_CALENDAR_YEARLY } : null;
}

/** The events that fall on this date, oldest first. A repeating event of a later year than the date has not happened yet; one that does not repeat falls on its own year only. */
export const eventsOn = (events, date) => events
  .filter(e => e.month === date.month && e.day === date.day && (e.yearly === false ? e.year === date.year : e.year <= date.year))
  .sort((a, b) => a.year - b.year);

/** The text a date is remembered by, to tell a new day from another change of the time. */
export const dateKey = ({ year, month, day }) => `${year}-${month}-${day}`;

/** The days of a month laid out in weeks: rows of `weekLength` cells, a day of the month (from 1) or null before the first and after the last. `firstWeekday` is the column of the 1st, from 0. */
export function monthWeeks(length, firstWeekday, weekLength) {
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length }, (_, index) => index + 1)];
  while (cells.length % weekLength) cells.push(null);
  return Array.from({ length: cells.length / weekLength }, (_, week) => cells.slice(week * weekLength, (week + 1) * weekLength));
}

/** The month `delta` months from a month (1-12); it stops at January of year 1, the first the calendar can show. */
export function shiftMonth({ year, month }, delta) {
  const index = Math.max(12, year * 12 + (month - 1) + delta);
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
