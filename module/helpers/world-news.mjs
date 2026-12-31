/**
 * World news: for each country of a table of countries an event of a table of events. A table result is read as text (table-attachments.mjs resultText). The dialog (sheets/world-news-dialog.mjs) draws one event for every country; the month change draws an event for every country from the tables chosen last.
 */
import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { cardHtml, cardLine, speak } from "./chat.mjs";
import { esc } from "./escape.mjs";
import { pickWeighted } from "../rules/index.mjs";
import { resultText } from "./table-attachments.mjs";

/** One result of a table as text: picked at random by the weights of its results, whatever their ranges, the formula or what was drawn before, so every call can give another result. */
export const drawText = (table) => resultText(table.results.contents[pickWeighted(table.results.map(result => result.weight ?? 1), Math.random())]) || "-";

/** The line of an event as HTML: the country in bold, then what happens there. */
const newsHtml = ({ country, event }) => `<b>${esc(country)}</b>: ${esc(event)}`;

/** The events to tell: for every country of the table of countries, one event of the table of events. @returns {{country: string, event: string}[]} */
export const drawWorldNews = (countries, events) => countries.results.map(resultText).filter(Boolean).map(country => ({ country, event: drawText(events) }));

/** Tell the events in the chat, in one card. */
export const postWorldNews = (news) => speak(null, cardHtml({ cls: "history-card", title: esc(game.i18n.localize("SCARMARK.News.title")), body: news.map(item => cardLine(newsHtml(item))).join("") }), { alias: game.i18n.localize("SCARMARK.History.Speaker") });

/** The month changed: an event for every country, from the tables the dialog used last (nothing before it was used, or when a table is gone). */
export async function announceWorldNews() {
  const { countries, events } = game.settings.get(SYSTEM_ID, SETTINGS.newsTables);
  const tables = await Promise.all([countries, events].map(uuid => (uuid ? fromUuid(uuid) : null)));
  if (tables.every(Boolean)) await postWorldNews(drawWorldNews(...tables));
}
