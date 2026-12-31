/**
 * The calendar window: a month with the events the reader may see, the moon and the beginnings of the seasons, and under it the events of the selected day. A GM adds, changes and deletes events there and can move the world to the selected day; the text of an event is written in its journal entry, which a click on its name opens.
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { eventsOn, shiftMonth } from "../rules/index.mjs";
import { monthCells } from "../view/calendar-view.mjs";
import { moonGlyph } from "../view/time-view.mjs";
import { worldNow, monthInfo, isDate, setWorldDate, yearText } from "../helpers/world-time.mjs";
import { calendarEvents, eventsTooltip, playersMayRead, saveEvent } from "../helpers/calendar-events.mjs";
import { esc, escAttr } from "../helpers/escape.mjs";
import { fieldValue, fieldNumber, fieldChecked } from "../helpers/form-fields.mjs";
import { warn } from "../helpers/notify.mjs";
import { runWorldNews } from "./world-news-dialog.mjs";
import { askYesNo } from "../helpers/confirm.mjs";
import { makeAccessible } from "./a11y.mjs";
import { localize as L } from "../helpers/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;


class CalendarWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "scarmark-calendar",
    classes: ["scarmark", "sm-calendar"],
    position: { width: 900, height: "auto" },
    window: { title: "SCARMARK.Calendar.title", icon: "fa-solid fa-calendar", resizable: true },
    actions: {
      shift: CalendarWindow.#onShift,
      today: CalendarWindow.#onToday,
      select: CalendarWindow.#onSelect,
      open: CalendarWindow.#onOpen,
      add: CalendarWindow.#onAdd,
      edit: CalendarWindow.#onEdit,
      remove: CalendarWindow.#onRemove,
      goTo: CalendarWindow.#onGoTo,
      news: () => runWorldNews()
    }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/calendar.hbs` } };

  /** The month shown and its selected day: { year, month, day }. */
  #shown = null;

  /** Show today. */
  showToday() {
    const { year, month, day } = worldNow();
    this.#shown = { year: Math.max(1, year), month, day };
  }

  /** Show a month with its 1st selected, or today when it is the month of today. */
  #showMonth({ year, month }) {
    const today = worldNow();
    this.#shown = { year, month, day: today.year === year && today.month === month ? today.day : 1 };
  }

  /** The events the user may read. */
  #events() {
    return calendarEvents()
      .filter(e => e.journal.testUserPermission(game.user, "OBSERVER"))
      .map(e => ({ ...e, name: e.journal.name }));
  }

  /** @override */
  async _prepareContext() {
    if (!this.#shown) this.showToday();
    const { year, month, day } = this.#shown;
    const info = monthInfo(year, month);
    const events = this.#events();
    const { moon, season } = info.days[day - 1];
    const weekday = ((info.firstWeekday + day - 1) % info.weekLength) + 1;
    const weeks = monthCells({ year, month, info, events, today: worldNow(), selected: day }).map(week => week.map(cell => cell && {
      ...cell,
      tooltip: eventsTooltip(cell.tooltip),
      moonLabel: cell.moonGlyph ? L(`SCARMARK.Time.moon.${cell.moonId}`) : "",
      season: cell.seasonId ? L(`SCARMARK.Time.season.${cell.seasonId}`) : ""
    }));
    return {
      year,
      monthName: L(`SCARMARK.Calendar.month.${month}`),
      weekdays: Array.from({ length: info.weekLength }, (_, index) => L(`SCARMARK.Calendar.weekdayShort.${index + 1}`)),
      weeks,
      date: L("SCARMARK.Time.date", { weekday: L(`SCARMARK.Time.weekday.${weekday}`), day, month: L(`SCARMARK.History.MonthOf.${month}`), year }),
      moonGlyph: moonGlyph(moon),
      moon: L(`SCARMARK.Time.moon.${moon.id}`),
      seasonBegins: season ? L("SCARMARK.Calendar.seasonBegins", { season: L(`SCARMARK.Time.season.${season.id}`) }) : "",
      events: eventsOn(events, this.#shown).map(e => ({
        id: e.journal.id,
        name: e.name,
        year: !e.yearly || e.year === 0 ? "" : L("SCARMARK.Calendar.ofYear", { year: yearText(e.year) }),
        hidden: !playersMayRead(e.journal)
      })),
      isGM: game.user.isGM
    };
  }

  /** @override */
  _onRender() {
    this.element.querySelector("input[name=year]")?.addEventListener("change", event => {
      const year = Number(event.target.value);
      if (Number.isInteger(year) && year >= 1) this.#showMonth({ year, month: this.#shown.month });
      this.render();
    });
    makeAccessible(this.element);
  }

  static #onShift(event, target) {
    this.#showMonth(shiftMonth(this.#shown, Number(target.dataset.months)));
    this.render();
  }

  static #onToday() {
    this.showToday();
    this.render();
  }

  static #onSelect(event, target) {
    this.#shown = { ...this.#shown, day: Number(target.dataset.day) };
    this.render();
  }

  static #onOpen(event, target) {
    game.journal.get(target.dataset.id)?.sheet.render({ force: true });
  }

  static async #onAdd() {
    const event = await askEvent(L("SCARMARK.Calendar.add"), { name: "", ...this.#shown, yearly: false, visible: false });
    if (!event) return;
    const journal = await saveEvent(null, event);
    this.#shown = { year: Math.max(1, event.year), month: event.month, day: event.day };
    this.render();
    journal?.sheet.render({ force: true });
  }

  static async #onEdit(clicked, target) {
    const entry = calendarEvents().find(e => e.journal.id === target.dataset.id);
    if (!entry) return;
    const { journal, year, month, day, yearly } = entry;
    const event = await askEvent(L("SCARMARK.Calendar.edit"), { name: journal.name, year, month, day, yearly, visible: playersMayRead(journal) });
    if (event) await saveEvent(journal, event);
  }

  static async #onRemove(event, target) {
    const journal = game.journal.get(target.dataset.id);
    if (!journal) return;
    const sure = await askYesNo({ title: L("SCARMARK.Calendar.remove"), text: L("SCARMARK.Calendar.removeAsk", { name: journal.name }) });
    if (sure) await journal.delete();
  }

  static async #onGoTo() {
    const { hour, minute } = worldNow();
    await setWorldDate({ ...this.#shown, hour, minute });
  }
}

/** The dialog of an event's name, date and the two switches. Null when it was closed or the answer is not an event (the user is told why). */
async function askEvent(title, event) {
  const row = (name, control) => `<div class="form-group"><label>${esc(L(`SCARMARK.Calendar.field.${name}`))}</label>${control}</div>`;
  const number = (name) => `<input type="number" name="${name}" step="1" value="${escAttr(event[name])}">`;
  const box = (name) => `<input type="checkbox" name="${name}" ${event[name] ? "checked" : ""}>`;
  const content = [
    row("name", `<input type="text" name="name" value="${escAttr(event.name)}" autofocus>`),
    row("day", number("day")), row("month", number("month")), row("year", number("year")),
    row("yearly", box("yearly")), row("visible", box("visible"))
  ].join("");
  const answer = await DialogV2.prompt({
    window: { title },
    content,
    ok: {
      label: L("SCARMARK.Calendar.save"),
      callback: (clicked, button) => ({
        name: fieldValue(button.form, "name", "").trim(),
        day: fieldNumber(button.form, "day", NaN),
        month: fieldNumber(button.form, "month", NaN),
        year: fieldNumber(button.form, "year", 0),
        yearly: fieldChecked(button.form, "yearly"),
        visible: fieldChecked(button.form, "visible")
      })
    },
    rejectClose: false
  });
  if (!answer) return null;
  if (!answer.name) {
    warn("SCARMARK.Calendar.noName");
    return null;
  }
  // An event that does not repeat needs a year the calendar can show.
  if (!isDate(answer.year, answer.month, answer.day) || (!answer.yearly && answer.year < 1)) {
    warn("SCARMARK.Time.badDate");
    return null;
  }
  return answer;
}

let calendar = null;

/** Open the calendar on today; one that is open comes to the front as it is. */
export async function openCalendar() {
  calendar ??= new CalendarWindow();
  if (!calendar.rendered) calendar.showToday();
  // A first opening fits the screen: a window taller than the viewport cannot be dragged (its content scrolls instead).
  await calendar.render({ force: true });
}

/** Draw the calendar again, when it is open. */
export function refreshCalendar() {
  if (calendar?.rendered) calendar.render();
}
