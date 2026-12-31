// Making and changing a calendar event (helpers/calendar-events.mjs saveEvent): the folder, the date flag and who may read it. Fake documents only.
import "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { saveEvent } from "../module/helpers/calendar-events.mjs";
import { CALENDAR_FOLDER_NAME } from "../module/constants.mjs";

const OBSERVER = 2;
const created = [];
const saved = {};

beforeEach(() => {
  saved.CONST = globalThis.CONST;
  saved.JournalEntry = globalThis.JournalEntry;
  saved.folders = globalThis.game.folders;
  saved.users = globalThis.game.users;
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER, OWNER: 3 } };
  globalThis.JournalEntry = { create: async (data) => { created.push(data); return data; } };
  globalThis.game.folders = [];
  globalThis.game.users = [{ id: "gm", isGM: true }, { id: "p1", isGM: false }];
  globalThis.foundry.documents = { Folder: { implementation: { create: async (data) => ({ id: "newfolder", ...data }) } } };
  created.length = 0;
});

afterEach(() => {
  Object.assign(globalThis, { CONST: saved.CONST, JournalEntry: saved.JournalEntry });
  globalThis.game.folders = saved.folders;
  globalThis.game.users = saved.users;
});

const event = { name: "Harvest", year: 3, month: 9, day: 21, yearly: true, visible: true };

test("saveEvent: a new event is a journal entry in the calendar folder, made once, with the date in its flag", async () => {
  await saveEvent(null, event);
  assert.strictEqual(created[0].folder, "newfolder");
  assert.deepStrictEqual(created[0].flags.scarmark.calendarDate, { year: 3, month: 9, day: 21, yearly: true });
  assert.strictEqual(created[0].ownership.default, OBSERVER);
  globalThis.game.folders = [{ type: "JournalEntry", name: CALENDAR_FOLDER_NAME, id: "old" }];
  await saveEvent(null, { ...event, visible: false });
  assert.strictEqual(created[1].folder, "old", "the folder that is there is used");
  assert.strictEqual(created[1].ownership.default, 0);
});

test("saveEvent: a changed event keeps the rights of single players unless the answer to who may read it changed", async () => {
  const updates = [];
  const journal = { ownership: { default: OBSERVER, p1: 3 }, update: async (changes) => { updates.push(changes); } };
  await saveEvent(journal, event);
  assert.strictEqual(updates[0].ownership, undefined, "still readable by everybody: ownership is left alone");
  assert.strictEqual(updates[0].name, "Harvest");
  await saveEvent(journal, { ...event, visible: false });
  assert.deepStrictEqual(updates[1].ownership, { default: 0, p1: 0 }, "the right written for a player is overridden too; the GM is not touched");
});
