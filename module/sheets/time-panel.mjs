/**
 * The time panel, docked at the top right beside the sidebar. Compact (a click anywhere on it expands it; a click anywhere on the full one makes it compact): the time and the date, and for a GM the buttons that move the time and, in the top left corner, the one that undoes the last moves (helpers/time-undo.mjs, docs/TIME-UNDO.md). Full: also the season and the moon, the button of the calendar (sheets/calendar-window.mjs) and, for a GM, the dialog that sets the time and the switch that makes the viewed scene follow the time of day. It is always shown (the compact one is the way to make it small); which of the two is remembered by each client.
 *
 * It can be moved: drag it by the clock or the date and it floats where it is let go (the place is remembered by each client, and kept inside the window); a double click on the clock puts it back in its dock.
 */
import { SETTINGS, TEMPLATE_DIR } from "../constants.mjs";
import { TIME_STEPS } from "../config/index.mjs";
import { skyView, stepLabel } from "../view/time-view.mjs";
import { worldNow, advanceTime, setWorldDate, sceneFollowsTime, setSceneFollowsTime, smallTimeActive, applySceneDarkness, yearText } from "../helpers/world-time.mjs";
import { openCalendar } from "./calendar-window.mjs";
import { eventsOn } from "../rules/index.mjs";
import { calendarEvents, eventsTooltip } from "../helpers/calendar-events.mjs";
import { esc } from "../helpers/escape.mjs";
import { fieldNumber } from "../helpers/form-fields.mjs";
import { paintToolIcon } from "../helpers/token-tools.mjs";
import { bleeders } from "../helpers/bleeding.mjs";
import { placePanel, dockPanel, dragPanel, sideColumn, panelMemory } from "./floating-panel.mjs";
import { followWindowTheme } from "./panel-theme.mjs";
import { undoDepth, undoTimeMove } from "../helpers/time-undo.mjs";
import { localize as L } from "../helpers/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;


/** The fields of the dialog that sets the time, in the order shown. */
const DATE_FIELDS = ["day", "month", "year", "hour", "minute"];

class TimePanel extends HandlebarsApplicationMixin(ApplicationV2) {
  /** Whether the last press on the panel moved it (then the click that follows is the end of a drag), and the wait for a second click (a double click docks the panel instead of opening it). */
  #moved = false;
  #openTimer = null;

  static DEFAULT_OPTIONS = {
    id: "scarmark-time",
    classes: ["scarmark", "sm-time"],
    window: { frame: false, positioned: false },
    actions: { step: TimePanel.#onStep, undo: TimePanel.#onUndo, setDate: TimePanel.#onSetDate, calendar: () => openCalendar(), size: TimePanel.#onSize }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/time-panel.hbs` } };

  /** @override */
  async _prepareContext() {
    const now = worldNow();
    const sky = skyView(now);
    const scene = canvas.scene;
    const todays = eventsOn(calendarEvents().filter(e => e.journal.testUserPermission(game.user, "OBSERVER")), now).map(e => e.journal.name);
    return {
      ...sky,
      date: L("SCARMARK.Time.date", { weekday: L(`SCARMARK.Time.weekday.${now.weekday}`), day: now.day, month: L(`SCARMARK.History.MonthOf.${now.month}`), year: yearText(now.year) }),
      eventsTooltip: eventsTooltip(todays),
      season: L(sky.seasonKey),
      moon: L(sky.moonKey),
      isGM: game.user.isGM,
      undoCount: undoDepth(),
      undoLabel: L("SCARMARK.Time.undo", { count: undoDepth() }),
      // Back and forward: the two groups stand over the two buttons (Calendar, Set date and time) of the full panel.
      stepGroups: [TIME_STEPS.filter(seconds => seconds < 0), TIME_STEPS.filter(seconds => seconds > 0)].map(group => group.map(seconds => {
        const { key, amount } = stepLabel(seconds);
        return { seconds, label: L(key, { amount }) };
      })),
      compact: panelState().compact === true,
      smallTime: smallTimeActive(),
      // The GM is warned before moving the clock: it makes a heavy bleed worse (helpers/bleeding.mjs).
      bleeding: game.user.isGM ? bleeders().map(actor => actor.name).join(", ") : "",
      hasScene: Boolean(scene),
      follows: Boolean(scene) && sceneFollowsTime(scene)
    };
  }

  /**
   * @override The panel sits at the top of the column Foundry keeps beside the sidebar (the chat notifications are below it), so it moves with the sidebar when that is expanded or collapsed.
   */
  _insertElement(element) {
    document.getElementById(element.id)?.remove();
    if (panelState().pos) document.body.append(element);
    else sideColumn().prepend(element);
  }

  /** @override */
  _onRender() {
    followWindowTheme(this.element);
    placePanel(this.element, panelState().pos);
    if (!this.element.dataset.movable) {
      this.element.dataset.movable = "true";
      this.element.addEventListener("pointerdown", event => this.#startDrag(event));
      // A click on the panel (not on a control, not the end of a drag) makes the small one full and the full one small, the same as the arrow.
      this.element.addEventListener("click", event => {
        if (event.target.closest("button, input, label, select, a") || this.#moved) return;
        globalThis.clearTimeout(this.#openTimer);
        this.#openTimer = globalThis.setTimeout(() => void TimePanel.#onSize.call(this), 250);
      });
      this.element.addEventListener("dblclick", event => {
        globalThis.clearTimeout(this.#openTimer);
        if (event.target.closest(".sm-time-clock")) void this.#dock();
      });
    }
    this.element.querySelector("input[name=follows]")?.addEventListener("change", async event => {
      if (!canvas.scene) return;
      await setSceneFollowsTime(canvas.scene, event.target.checked);
      await applySceneDarkness();
    });
  }

  /** Drag the panel (floating-panel.mjs) and remember where it is let go. */
  #startDrag(event) {
    dragPanel(event, this.element, (pos, moved) => {
      this.#moved = moved;
      if (pos) void rememberPanel({ pos });
    });
  }

  /** Back to the dock beside the sidebar. */
  async #dock() {
    await rememberPanel({ pos: null });
    dockPanel(this.element, element => sideColumn().prepend(element));
  }

  static async #onSize() {
    await rememberPanel({ compact: panelState().compact !== true });
    this.render();
  }

  static #onStep(event, target) {
    return advanceTime(Number(target.dataset.seconds));
  }

  /** The button in the top left corner: the last move of the time is taken back. */
  static async #onUndo() {
    await undoTimeMove();
    this.render();
  }

  static async #onSetDate() {
    const now = worldNow();
    const content = DATE_FIELDS.map(name => `<div class="form-group"><label>${esc(L(`SCARMARK.Time.field.${name}`))}</label><input type="number" name="${name}" step="1" value="${now[name]}"></div>`).join("");
    const date = await DialogV2.prompt({
      window: { title: L("SCARMARK.Time.setTitle") },
      content,
      ok: { label: L("SCARMARK.Time.set"), callback: (event, button) => Object.fromEntries(DATE_FIELDS.map(name => [name, fieldNumber(button.form, name, NaN)])) },
      rejectClose: false
    });
    if (date) await setWorldDate(date);
  }
}

let panel = null;

const { read: panelState, remember: rememberPanel } = panelMemory(SETTINGS.timePanel);

/** Show the panel: at the start, and at the start (the clock button among the token controls toggles it, see toggleTimePanel). */
export async function showTimePanel() {
  panel ??= new TimePanel();
  await panel.render({ force: true });
  paintTimeIcon();
}

/** The clock button among the token controls: the clock while the panel is hidden, the crossed-out clock while it is shown (a click hides it). */
export function paintTimeIcon() {
  paintToolIcon("scarmarkTime", { icon: "fa-clock", crossed: Boolean(panel?.rendered) });
}

/** The clock button among the token controls: closes the panel when it is shown, shows it when it is not. */
export async function toggleTimePanel() {
  if (panel?.rendered) {
    await panel.close({ animate: false });
    paintTimeIcon();
  } else await showTimePanel();
}

/** Draw the panel again, when it is shown. */
export function refreshTimePanel() {
  if (panel?.rendered) panel.render();
}
