/**
 * "Today in history": when the day changes, the active GM's client posts a chat card with the events of the calendar on that date (helpers/calendar-events.mjs). Editing or deleting the event in the calendar is enough.
 * The card is public for the historical events (flag historicalEvent), also for the ones only the GM may read, and for every event the players may read; any other event only the GM may read is told to the GM alone.
 */
import { FLAGS, SETTINGS, SYSTEM_ID } from "../constants.mjs";
import { cardHtml, cardLine, speak } from "../helpers/chat.mjs";
import { esc } from "../helpers/escape.mjs";
import { calendarEvents, playersMayRead } from "../helpers/calendar-events.mjs";
import { worldNow, yearText } from "../helpers/world-time.mjs";
import { dateKey, eventsOn } from "../rules/index.mjs";
import { isActiveGM, gmIds } from "../helpers/gm-relay.mjs";
import { announceWorldNews } from "../helpers/world-news.mjs";
import { isUndoingTime } from "../helpers/time-undo.mjs";

function agoText(years) {
  if (years === 0) return game.i18n.localize("SCARMARK.History.ThisYear");
  return years === 1 ? game.i18n.localize("SCARMARK.History.OneYearAgo") : game.i18n.format("SCARMARK.History.YearsAgo", { years });
}

/** One event on the card. An event that does not repeat, or has no year (year 0), has no line about its year. The link to the entry is given only when everybody who sees the card may read it. */
function eventLine(event, today, forGM) {
  const { journal } = event;
  const when = !event.yearly || event.year === 0 ? "" : game.i18n.format("SCARMARK.History.EventYear", { year: yearText(event.year), ago: agoText(today.year - event.year) });
  const link = forGM || playersMayRead(journal) ? `@UUID[${journal.uuid}]{${game.i18n.localize("SCARMARK.History.More")}}` : "";
  const under = [esc(when), link].filter(Boolean).join(" ");
  return cardLine(`<b>${esc(journal.name)}</b>${under ? `<br>${under}` : ""}`);
}

async function postCard(events, today, whisper) {
  if (!events.length) return;
  const title = game.i18n.format("SCARMARK.History.Today", { day: today.day, month: game.i18n.localize(`SCARMARK.History.MonthOf.${today.month}`), year: yearText(today.year) });
  const body = events.map(e => eventLine(e, today, Boolean(whisper))).join("");
  await speak(null, cardHtml({ cls: "history-card", title: esc(title), body }), { alias: game.i18n.localize("SCARMARK.History.Speaker"), ...(whisper ? { whisper } : {}) });
}

/** When a month passes (the first look only remembers the month), an event for every country is told in the chat. */
async function announceMonth(today) {
  const key = `${today.year}-${today.month}`;
  const last = game.settings.get(SYSTEM_ID, SETTINGS.newsMonth);
  if (last === key) return;
  await game.settings.set(SYSTEM_ID, SETTINGS.newsMonth, key);
  if (last) await announceWorldNews();
}

async function announceToday() {
  if (!isActiveGM() || isUndoingTime()) return;
  const today = worldNow();
  await announceMonth(today);
  const key = dateKey(today);
  if (game.settings.get(SYSTEM_ID, SETTINGS.historyAnnounced) === key) return;
  await game.settings.set(SYSTEM_ID, SETTINGS.historyAnnounced, key);
  const events = eventsOn(calendarEvents(), today);
  const isPublic = (e) => Boolean(e.journal.flags?.[SYSTEM_ID]?.[FLAGS.historicalEvent]) || playersMayRead(e.journal);
  await postCard(events.filter(isPublic), today);
  await postCard(events.filter(e => !isPublic(e)), today, gmIds());
}

/** The ready hook: watch the time of the world. Debounced, so that several steps in a row look once. */
export function startHistoryEvents() {
  const check = foundry.utils.debounce(() => announceToday().catch(err => console.error("Scarmark | historical events failed", err)), 500);
  Hooks.on("updateWorldTime", check);
}
