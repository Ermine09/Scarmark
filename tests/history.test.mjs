import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dateKey, eventsOn, eventDate, monthWeeks, shiftMonth } from "../module/rules/history.mjs";

const events = [
  { name: "capture", year: 413, month: 9, day: 30 },
  { name: "murder", year: 13, month: 9, day: 30 },
  { name: "birth", year: -20, month: 12, day: 24 },
  { name: "edict", year: 1409, month: 8, day: 14 }
];
const names = (date) => eventsOn(events, date).map(e => e.name);

test("eventsOn: the events of the day and month, oldest first", () => {
  assert.deepEqual(names({ year: 1409, month: 9, day: 30 }), ["murder", "capture"]);
  assert.deepEqual(names({ year: 1409, month: 12, day: 24 }), ["birth"]);
  assert.deepEqual(names({ year: 1409, month: 9, day: 29 }), []);
  assert.deepEqual(eventsOn([], { year: 1409, month: 9, day: 30 }), []);
});

test("eventsOn: an event of a later year has not happened yet; the year itself counts", () => {
  assert.deepEqual(names({ year: 1408, month: 8, day: 14 }), []);
  assert.deepEqual(names({ year: 1409, month: 8, day: 14 }), ["edict"]);
  assert.deepEqual(names({ year: 100, month: 9, day: 30 }), ["murder"]);
});

test("eventsOn: an event without a year (year 0) falls on its day in every year", () => {
  const timeless = [{ name: "timeless", year: 0, month: 12, day: 5 }];
  for (const year of [1, 1410, 3000]) assert.equal(eventsOn(timeless, { year, month: 12, day: 5 }).length, 1);
});

test("dateKey tells days apart", () => {
  assert.equal(dateKey({ year: 1409, month: 9, day: 30 }), "1409-9-30");
  assert.notEqual(dateKey({ year: 1409, month: 1, day: 11 }), dateKey({ year: 1409, month: 11, day: 1 }));
});

// The announcer was once lost when another version of the system was copied over the project: its own files stayed, the lines that start it went.
test("the announcer is started in the ready hook and its setting is registered", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("../module/scarmark.mjs"), /runReadySteps\(\[[^\]]*\bstartHistoryEvents\b/);
  assert.match(read("../module/foundry/settings.mjs"), /SETTINGS\.historyAnnounced/);
});

test("eventsOn: an event that does not repeat falls on its own year only", () => {
  const once = [{ name: "once", year: 1410, month: 10, day: 2, yearly: false }];
  assert.equal(eventsOn(once, { year: 1410, month: 10, day: 2 }).length, 1);
  for (const year of [1409, 1411]) assert.equal(eventsOn(once, { year, month: 10, day: 2 }).length, 0);
});

test("eventDate: the system's own date wins; a Simple Calendar note counts months and days from 0", () => {
  const note = { startDate: { year: 1407, month: 8, day: 28 }, repeats: 3 };
  assert.deepEqual(eventDate(undefined, note), { year: 1407, month: 9, day: 29, yearly: true });
  assert.deepEqual(eventDate(undefined, { ...note, repeats: 0 }), { year: 1407, month: 9, day: 29, yearly: false });
  assert.deepEqual(eventDate({ year: 5, month: 1, day: 2, yearly: false }, note), { year: 5, month: 1, day: 2, yearly: false });
  assert.equal(eventDate(undefined, undefined), null);
  assert.equal(eventDate(undefined, {}), null);
});

test("monthWeeks: whole weeks, empty cells before the 1st and after the last day", () => {
  const weeks = monthWeeks(30, 4, 7);
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0], [null, null, null, null, 1, 2, 3]);
  assert.deepEqual(weeks[4], [25, 26, 27, 28, 29, 30, null]);
  assert.equal(monthWeeks(28, 0, 7).length, 4);
});

test("shiftMonth: over the turn of a year, and not before January of year 1", () => {
  assert.deepEqual(shiftMonth({ year: 1410, month: 12 }, 1), { year: 1411, month: 1 });
  assert.deepEqual(shiftMonth({ year: 1410, month: 1 }, -1), { year: 1409, month: 12 });
  assert.deepEqual(shiftMonth({ year: 1410, month: 9 }, -12), { year: 1409, month: 9 });
  assert.deepEqual(shiftMonth({ year: 1, month: 1 }, -1), { year: 1, month: 1 });
});

test("nothing of the system asks Simple Calendar for anything", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  for (const path of ["../module/foundry/history-events.mjs", "../module/foundry/effect-expiry.mjs"]) {
    assert.doesNotMatch(read(path), /SimpleCalendar/, path);
  }
  assert.doesNotMatch(read("../system.json"), /simple-calendar|smalltime/);
});
