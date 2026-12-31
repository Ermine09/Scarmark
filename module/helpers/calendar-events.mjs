/**
 * The events of the calendar as documents: each is a journal entry with its date in a flag. Its name, text and who may read it are the entry's own. The notes Simple Calendar made are events too (rules/history.mjs eventDate).
 */
import { SYSTEM_ID, FLAGS, CALENDAR_FOLDER_NAME, SIMPLE_CALENDAR } from "../constants.mjs";
import { eventDate } from "../rules/index.mjs";
import { isActiveGM } from "./gm-relay.mjs";
import { ensureFolder } from "./folders.mjs";
import { esc } from "./escape.mjs";

/** The events of the world: their date and their journal entry. */
export function calendarEvents() {
  const events = [];
  for (const journal of game.journal) {
    const date = eventDate(journal.flags?.[SYSTEM_ID]?.[FLAGS.calendarDate], journal.flags?.[SIMPLE_CALENDAR.id]?.noteData);
    if (date) events.push({ ...date, journal });
  }
  return events;
}

/** The tooltip of a day with events: one event per line, as a list. Empty without events. The names are escaped, the tooltip is HTML. */
export const eventsTooltip = (names) => (names.length ? `<ul class="sm-cal-tip">${names.map(name => `<li>${esc(name)}</li>`).join("")}</ul>` : "");

/** Whether every player may read an event. */
export const playersMayRead = (journal) => journal.ownership.default >= CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;

/**
 * Make an event, or change one (GM only).
 *
 * @param {JournalEntry|null} journal the event to change; null makes a new one with an empty text page
 * @param {{name: string, year: number, month: number, day: number, yearly: boolean, visible: boolean}} event
 * @returns {Promise<JournalEntry>}
 */
export async function saveEvent(journal, { name, year, month, day, yearly, visible }) {
  const { OBSERVER, NONE } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const flag = `flags.${SYSTEM_ID}.${FLAGS.calendarDate}`;
  const date = { year, month, day, yearly };
  if (!journal) {
    const folder = await ensureFolder("JournalEntry", CALENDAR_FOLDER_NAME);
    return JournalEntry.create({
      name, folder: folder.id, ownership: { default: visible ? OBSERVER : NONE },
      pages: [{ name, type: "text", title: { show: false } }],
      flags: { [SYSTEM_ID]: { [FLAGS.calendarDate]: date } }
    });
  }
  const changes = { name, [flag]: date };
  // Who may read it is touched only when the answer changed: the rights given to single players stay otherwise.
  if (visible !== playersMayRead(journal)) {
    const level = visible ? OBSERVER : NONE;
    changes.ownership = { ...journal.ownership, default: level };
    // The rights Simple Calendar wrote for each player would keep overriding the new answer.
    for (const user of game.users) if (!user.isGM && user.id in journal.ownership) changes.ownership[user.id] = level;
  }
  return journal.update(changes);
}

/** Give the folder Simple Calendar hid its notes in a readable name, once the module is off (the active GM's client). */
export async function tidyCalendarFolder() {
  if (!isActiveGM() || game.modules.get(SIMPLE_CALENDAR.id)?.active) return;
  const folder = game.folders.find(f => f.type === "JournalEntry" && f.name === SIMPLE_CALENDAR.folderName);
  await folder?.update({ name: CALENDAR_FOLDER_NAME });
}
