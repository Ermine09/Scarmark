/**
 * What a month of the calendar window shows (sheets/calendar-window.mjs). Pure: it gets the month, the events the reader may see, today and the selected day.
 */
import { eventsOn, monthWeeks } from "../rules/index.mjs";
import { moonGlyph } from "./time-view.mjs";

/** How many events a day of the grid names; the rest is a number. */
const NAMES_PER_DAY = 3;

/**
 * @param {object} month
 * @param {number} month.year
 * @param {number} month.month 1-12
 * @param {object} month.info helpers/world-time.mjs monthInfo
 * @param {{name: string, year: number, month: number, day: number, yearly: boolean}[]} month.events
 * @param {{year: number, month: number, day: number}} month.today
 * @param {number} month.selected the selected day of this month
 * @returns {(object|null)[][]} the weeks: a cell per column, null outside the month. The moon is drawn on the days of the new, full and quarter moon only.
 */
export function monthCells({ year, month, info, events, today, selected }) {
  const isThisMonth = today.year === year && today.month === month;
  return monthWeeks(info.days.length, info.firstWeekday, info.weekLength).map(week => week.map(day => {
    if (day === null) return null;
    const { moon, season } = info.days[day - 1];
    const names = eventsOn(events, { year, month, day }).map(e => e.name);
    return {
      day,
      selected: day === selected,
      today: isThisMonth && today.day === day,
      moonGlyph: moon.days === 1 ? moonGlyph(moon) : "",
      moonId: moon.id,
      seasonId: season?.id ?? "",
      names: names.slice(0, NAMES_PER_DAY),
      more: Math.max(0, names.length - NAMES_PER_DAY),
      tooltip: names
    };
  }));
}
