import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOON } from "../module/config/index.mjs";
import { seasonOn, moonPhaseAt, darknessAt, dayOfYear, calendarYear } from "../module/rules/index.mjs";

const season = (month, day) => seasonOn(month, day).id;
const DAY = 86400;
const moonOnDay = (day) => moonPhaseAt(day * DAY).id;
const moon = (id) => MOON.phases.find(p => p.id === id);

test("seasonOn: a season begins on its day; January is still winter", () => {
  assert.equal(season(1, 1), "winter");
  assert.equal(season(3, 19), "winter");
  assert.equal(season(3, 20), "spring");
  assert.equal(season(6, 20), "summer");
  assert.equal(season(9, 21), "summer");
  assert.equal(season(9, 22), "autumn");
  assert.equal(season(12, 20), "autumn");
  assert.equal(season(12, 21), "winter");
});

test("moonPhaseAt: new on the anchor day, full half a cycle later, and the same a cycle later", () => {
  assert.equal(moonOnDay(MOON.newMoonDay), "new");
  assert.equal(moonOnDay(MOON.newMoonDay + 1), "waxingCrescent");
  assert.equal(moonOnDay(MOON.newMoonDay + 15), "full");
  assert.equal(moonOnDay(MOON.newMoonDay + 59), "new");
  assert.equal(moonOnDay(MOON.newMoonDay - 10), "waningGibbous");
  assert.equal(moonPhaseAt(MOON.newMoonDay * DAY + DAY - 1).id, "new", "it changes at midnight");
});

test("the phases fill the cycle", () => {
  assert.ok(Math.abs(MOON.phases.reduce((sum, p) => sum + p.days, 0) - MOON.cycleDays) < 0.001);
});

test("darknessAt: night, dawn, day and dusk; the sun is in the middle of twilight", () => {
  const winter = seasonOn(1, 1);   // 8:00 - 17:00
  const dark = moon("new");
  assert.equal(darknessAt(0, winter, dark), 1);
  assert.equal(darknessAt(6, winter, dark), 1);
  assert.equal(darknessAt(8, winter, dark), 0.5);
  assert.equal(darknessAt(10, winter, dark), 0);
  assert.equal(darknessAt(12, winter, dark), 0);
  assert.equal(darknessAt(17, winter, dark), 0.5);
  assert.equal(darknessAt(19, winter, dark), 1);
  assert.equal(darknessAt(23.99, winter, dark), 1);
});

test("darknessAt: the moon lights the night and does not change the day", () => {
  const summer = seasonOn(7, 1);
  assert.equal(darknessAt(0, summer, moon("full")), 0.6);
  assert.equal(darknessAt(0, summer, moon("firstQuarter")), 0.8);
  assert.equal(darknessAt(12, summer, moon("full")), 0);
});

test("dayOfYear: counts from 0 and refuses a day the month does not have", () => {
  const months = [31, 28, 31];
  assert.equal(dayOfYear(months, 1, 1), 0);
  assert.equal(dayOfYear(months, 3, 2), 60);
  for (const [month, day] of [[2, 29], [1, 0], [4, 1], [0, 1], [1, 1.5], [1, NaN]]) assert.equal(dayOfYear(months, month, day), null);
});

test("calendarYear: 31 December of a leap year is still that year, for every day of several cycles", () => {
  const shape = { secondsPerDay: DAY, daysPerYear: 365, daysPerLeapYear: 366, leapInterval: 4 };
  let day = 0;
  for (let year = 0; year < 13; year++) {
    const length = year % 4 === 0 ? 366 : 365;
    for (let dayOfYearNumber = 0; dayOfYearNumber < length; dayOfYearNumber++, day++) {
      const got = calendarYear(day * DAY + 7, shape);
      assert.deepEqual(got, { year, second: dayOfYearNumber * DAY + 7, leapYear: year % 4 === 0 }, `day ${day}`);
    }
  }
  assert.deepEqual(calendarYear(-1, shape), { year: -1, second: 365 * DAY - 1, leapYear: false });
});

test("the time panel and the scene darkness are started, and a combat round takes time", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const main = read("../module/scarmark.mjs");
  assert.match(main, /^registerTimeHooks\(\);/m);
  assert.match(main, /runReadySteps\(\[[^\]]*\bstartTimeKeeping\b/);
  assert.match(main, /CONFIG\.time\.roundTime = COMBAT_ROUND_SECONDS/);
});
