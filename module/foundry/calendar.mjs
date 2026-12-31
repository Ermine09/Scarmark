import { calendarYear } from "../rules/index.mjs";

/**
 * Core calendar fix (the init hook). Two faults of the default Simplified Gregorian calendar:
 * - its leapStart is 8, but core's _decomposeTimeYears starts the leap cycles at leapStart-1 (year 7), so the date drifts. leapStart 0 is self-consistent (leap years 0, 4, 8 ...) and matches the calendar the campaign was started with.
 * - with any leapStart, core shows the last day of a leap year as 1 January of the next year. The system's calendar class splits off the year itself (rules/time.mjs calendarYear).
 */
export function alignCoreCalendar() {
  const worldCal = foundry.utils.deepClone(CONFIG.time.worldCalendarConfig);
  if (!worldCal?.years?.leapYear) return;
  worldCal.years.leapYear.leapStart = 0;
  CONFIG.time.worldCalendarConfig = worldCal;
  CONFIG.time.worldCalendarClass = class ScarmarkCalendar extends CONFIG.time.worldCalendarClass {
    /** @override */
    _decomposeTimeYears(time) {
      const { secondsPerMinute, minutesPerHour, hoursPerDay, daysPerYear, daysPerLeapYear } = this.days;
      if (!this.years.leapYear) return super._decomposeTimeYears(time);
      return calendarYear(time, { secondsPerDay: secondsPerMinute * minutesPerHour * hoursPerDay, daysPerYear, daysPerLeapYear, leapInterval: this.years.leapYear.leapInterval });
    }
  };
}
