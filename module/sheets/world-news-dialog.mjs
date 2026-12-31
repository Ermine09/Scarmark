/**
 * The world news dialog: choose the table of countries and the table of events, draw an event for every country, look at them (a click on a country or an event draws that part again) and tell them in the chat when "Send to chat" is ticked.
 */
import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { listRollTables } from "../helpers/roll-tables.mjs";
import { drawWorldNews, drawText, postWorldNews } from "../helpers/world-news.mjs";
import { esc, escAttr } from "../helpers/escape.mjs";
import { fieldValue, fieldChecked } from "../helpers/form-fields.mjs";
import { warn } from "../helpers/notify.mjs";
import { localizer } from "../helpers/i18n.mjs";

const { DialogV2 } = foundry.applications.api;
const T = localizer("SCARMARK.News");

const row = (label, control) => `<div class="form-group"><label>${esc(label)}</label>${control}</div>`;
const select = (name, tables, chosen) => `<select name="${name}">${tables.map(t => `<option value="${escAttr(t.uuid)}"${t.uuid === chosen ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>`;

/** The tables the dialogs offer: those of the world and of the compendium, whose results are all plain text (no item, actor or other document). */
async function textTables() {
  const compendium = await Promise.all((await listRollTables()).map(({ uuid }) => fromUuid(uuid)));
  return [...game.tables, ...compendium].filter(table => table?.results.size && table.results.every(result => result.type === CONST.TABLE_RESULT_TYPES.TEXT));
}

/** The first dialog: the two tables (the ones used last are shown first) and whether to tell it in the chat. Null when closed. */
const askTables = (tables, last) => DialogV2.prompt({
  window: { title: T("title") },
  content: row(T("countries"), select("countries", tables, last.countries)) + row(T("events"), select("events", tables, last.events)) + row(T("chat"), `<input type="checkbox" name="chat" checked>`),
  ok: { label: T("generate"), callback: (clicked, button) => ({ countries: fieldValue(button.form, "countries", ""), events: fieldValue(button.form, "events", ""), chat: fieldChecked(button.form, "chat") }) },
  rejectClose: false
});

/** A part of a line: a link that draws it again. */
const part = (item, index, name) => `<a data-index="${index}" data-part="${name}" data-tooltip="${escAttr(T("redraw"))}">${esc(item[name])}</a>`;

/** The second dialog: the events drawn. A click on a country or on an event draws that part again (on the table it came from; `news` is changed in place). */
const showNews = (news, tables) => DialogV2.prompt({
  classes: ["scarmark", "sm-news"],
  window: { title: T("title"), icon: "fa-solid fa-earth-europe" },
  position: { width: 520 },
  content: `<ul class="sm-news-list">${news.map((item, index) => `<li><b>${part(item, index, "country")}</b>: ${part(item, index, "event")}</li>`).join("")}</ul>`,
  render: (event, dialog) => dialog.element.querySelectorAll("a[data-part]").forEach(link => link.addEventListener("click", async () => {
    const { index, part } = link.dataset;
    news[index][part] = await drawText(tables[part]);
    link.textContent = news[index][part];
  })),
  rejectClose: false
});

/** The button of the calendar: the whole flow. */
export async function runWorldNews() {
  const tables = await textTables();
  if (!tables.length) return warn("SCARMARK.News.noTables");
  const answer = await askTables(tables, game.settings.get(SYSTEM_ID, SETTINGS.newsTables));
  if (!answer) return;
  await game.settings.set(SYSTEM_ID, SETTINGS.newsTables, { countries: answer.countries, events: answer.events });
  const [countries, events] = await Promise.all([fromUuid(answer.countries), fromUuid(answer.events)]);
  const news = await drawWorldNews(countries, events);
  if (!news.length) return warn("SCARMARK.News.noCountries");
  await showNews(news, { country: countries, event: events });
  if (answer.chat) await postWorldNews(news);
}
