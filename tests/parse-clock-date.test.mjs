// parseClockDate: the way back from clockDateText.
import { test } from "node:test";
import assert from "node:assert";
import { parseClockDate, clockDateText } from "../module/rules/index.mjs";

test("parseClockDate reads what clockDateText writes, with or without the time", () => {
  const moment = { year: 1492, month: 3, day: 7, hour: 9, minute: 5 };
  assert.deepStrictEqual(parseClockDate(clockDateText(moment)), moment);
  assert.deepStrictEqual(parseClockDate("7.3.1492"), { ...moment, hour: 0, minute: 0 });
  assert.deepStrictEqual(parseClockDate(clockDateText({ ...moment, year: -12 })).year, -12);
});

test("parseClockDate refuses what is not a date", () => {
  for (const text of ["", "yesterday", "25:00 1.1.1492", "10:61 1.1.1492", "1.1", null]) assert.strictEqual(parseClockDate(text), null);
});
