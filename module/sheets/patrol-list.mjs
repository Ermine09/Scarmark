/**
 * The list of the guards of the current scene (docs/PATROLS.md "UI"): every token of a creature, NPC or animal. A click on a name pans to the token, the walking man switches its patrol (lit while it patrols, crossed while it stands), the slider sets its speed (the same value as the speed slider of the patrol tab), the route icon switches between wandering and the token's locations (only when it has some), the alert icon goes to the next alert level, the gear opens the actor's Hlídkování tab, a right click on a row opens the patrol style of that token (sheets/patrol-token-editor.mjs; the actor's style is its default), the bar above the list has "all stop" and the eye that shows or hides the cones and the path markers; the roster below it lists every creature of the scene with a checkbox: only a ticked one is a guard above, has the tab and the HUD button. Opened from the token controls (foundry/patrols.mjs). One window at a time; it redraws when a token or actor changes.
 */
import { SYSTEM_ID, FLAGS, TEMPLATE_DIR } from "../constants.mjs";
import { patrolListContext, SPEED_SLIDER, speedText } from "../view/patrol-view.mjs";
import { patrolTokens, isPatrolActive, setPatrolActive, setPatrolEnabled, showCones, conesShown } from "../foundry/patrol-director.mjs";
import { patrolEnabled, patrolSettings, ownPatrolSettings, patrolSpeedOf, setPatrolSpeed, setPatrolSpeedRange, patrolAwarenessOf, setPatrolAwareness } from "../helpers/patrol-settings.mjs";
import { pathOf, setPathOptions } from "../helpers/patrol-path.mjs";
import { setPathMarkersShown } from "../helpers/patrol-path-markers.mjs";
import { routeMode } from "../rules/patrol-path.mjs";
import { nextAwareness } from "../rules/patrol-settings.mjs";
import { openPatrolTokenEditor } from "./patrol-token-editor.mjs";
import { openPatrolSheet } from "./patrol-tab.mjs";
import { makeAccessible } from "./a11y.mjs";
import ScrollKeeper from "./scroll-keeper.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The open list (one at a time). */
let win = null;

/** Open the list, or bring it to the front. */
export function openPatrolList() {
  // A window that is still drawing for the first time counts as open too: a quick second click does not open another.
  if (win) {
    if (win.rendered) win.bringToFront();
    return;
  }
  const created = new PatrolListWindow();
  win = created;
  Promise.resolve(created.render({ force: true })).catch(err => {
    console.error("Scarmark | the list of patrols could not be opened", err);
    if (win === created) win = null;
  });
}

/** The token of a clicked row (looked up on the scene the list shows). */
const rowToken = target => canvas.scene?.tokens.get(target.closest("[data-token-id]")?.dataset.tokenId ?? "") ?? null;

/** A click handler that reports what went wrong instead of failing silently. */
const reported = handler => async function (event, target) {
  try {
    await handler.call(this, event, target);
  } catch (err) {
    console.error("Scarmark | the list of patrols failed", err);
    ui.notifications.error(game.i18n.localize("SCARMARK.Patrol.listFailed"));
  }
};

class PatrolListWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "scarmark-patrol-list",
    classes: ["scarmark", "patrol-list"],
    window: { title: "SCARMARK.Patrol.listTitle", icon: "fa-solid fa-person-walking-arrow-loop-left", resizable: true },
    position: { width: 460, height: "auto" },
    actions: {
      panTo: reported(PatrolListWindow.#panTo),
      togglePatrol: reported(PatrolListWindow.#togglePatrol),
      toggleRoute: reported(PatrolListWindow.#toggleRoute),
      cycleAlert: reported(PatrolListWindow.#cycleAlert),
      stopAll: reported(PatrolListWindow.#stopAll),
      openTab: reported(PatrolListWindow.#openTab),
      toggleCones: reported(PatrolListWindow.#toggleCones)
    }
  };

  // The row shell is a partial of the actor sheets: the part asks Foundry to load it, else the list drawn before any sheet was opened has no grid (the rows stand under each other).
  static PARTS = { list: { template: `${TEMPLATE_DIR}dialogs/patrol-list.hbs`, templates: [`${TEMPLATE_DIR}actor/partials/list.hbs`] } };

  /** Hook ids that redraw the list. */
  #hooks = [];

  /** Every redraw replaces the list: the keeper puts the scroll position back. */
  #scroll = new ScrollKeeper(this);

  /** @override */
  async _preRender(context, options) {
    await super._preRender(context, options);
    this.#scroll.capture();
  }

  /** @override */
  async _prepareContext() {
    const tokens = canvas.scene ? patrolTokens(canvas.scene) : [];
    // The guards (rows) are the ticked ones; the roster below lists every creature of the scene with its tick.
    const roster = tokens.map(token => ({ id: token.id, name: token.name, img: token.texture?.src || token.actor?.img, enabled: patrolEnabled(token) }));
    return { roster, rows: patrolListContext(tokens.filter(patrolEnabled).map(token => ({ id: token.id, name: token.name, img: token.texture?.src || token.actor?.img, active: isPatrolActive(token), speed: patrolSpeedOf(token), path: pathOf(token), awareness: patrolAwarenessOf(token), speedRandom: patrolSettings(token).movement.speedRandom, speedMin: patrolSettings(token).movement.speedMin, speedMax: patrolSettings(token).movement.speedMax, own: ownPatrolSettings(token) !== null }))), conesShown: conesShown(), speedSlider: SPEED_SLIDER };
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // The routes of the guards are on the map, and can be dragged, only while this window is open.
    setPathMarkersShown(true);
    this.#scroll.listen();
    const redraw = () => this.rendered && this.render();
    // A patrolling token updates its position all the time: only a change the list shows redraws it.
    const listed = (doc, changes) => ["name", "texture", `flags.${SYSTEM_ID}.${FLAGS.patrol}`, "delta.system.patrol", `delta.flags.${SYSTEM_ID}.${FLAGS.patrolEnabled}`].some(path => foundry.utils.hasProperty(changes, path)) && redraw();
    // The speed lives in the style of the actor (the patrol tab shows the same value): a change there moves the slider here.
    const styled = (actor, changes) => ["system.patrol", `flags.${SYSTEM_ID}.${FLAGS.patrolEnabled}`].some(path => foundry.utils.hasProperty(changes, path)) && redraw();
    this.#hooks = [["updateToken", listed], ["updateActor", styled], ["createToken", redraw], ["deleteToken", redraw], ["canvasReady", redraw]].map(([name, fn]) => [name, Hooks.on(name, fn)]);
    this.element.addEventListener("contextmenu", event => {
      const token = rowToken(event.target);
      if (!token) return;
      event.preventDefault();
      openPatrolTokenEditor(token);
    });
  }

  /** @override The slider of a row shows its value while it is dragged and writes it when it is let go (every step would redraw the window under the pointer). */
  _onRender(context, options) {
    super._onRender(context, options);
    // The tick of a creature in the roster (bound on every render: a redraw replaces the checkboxes, so listeners of the first render would be gone after the first tick): it may patrol (the list, the tab, the HUD) or not; unticking stops it.
    for (const input of this.element.querySelectorAll("[data-patrol-enable]")) {
      input.addEventListener("change", () => {
        const token = rowToken(input);
        if (token) setPatrolEnabled(token.actor, input.checked).catch(err => {
          console.error("Scarmark | Hlídkuje could not be changed", err);
          ui.notifications.error(game.i18n.localize("SCARMARK.Patrol.listFailed"));
        });
      });
    }
    // A token with a random speed shows its range, from - to: either end written on a change, the lower one always first.
    for (const input of this.element.querySelectorAll("[data-patrol-speed-min], [data-patrol-speed-max]")) {
      input.addEventListener("change", () => {
        const token = rowToken(input);
        const row = input.closest(".gear-entry");
        if (!token || !row) return;
        const read = selector => Number(row.querySelector(selector)?.value);
        setPatrolSpeedRange(token, read("[data-patrol-speed-min]"), read("[data-patrol-speed-max]")).catch(err => {
          console.error("Scarmark | the speed range of a patrol could not be set", err);
          ui.notifications.error(game.i18n.localize("SCARMARK.Patrol.listFailed"));
        });
      });
    }
    for (const input of this.element.querySelectorAll("[data-patrol-speed]")) {
      const hint = input.title.split(":")[0];
      input.addEventListener("input", () => { input.title = `${hint}: ${speedText(input.value)}`; });
      input.addEventListener("change", () => {
        const token = rowToken(input);
        if (!token) return;
        setPatrolSpeed(token, Number(input.value)).catch(err => {
          console.error("Scarmark | the speed of a patrol could not be set", err);
          ui.notifications.error(game.i18n.localize("SCARMARK.Patrol.listFailed"));
        });
      });
    }
    makeAccessible(this.element);
    this.#scroll.afterRender();
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
    this.#hooks = [];
    setPathMarkersShown(false);
    win = null;
  }

  static async #panTo(event, target) {
    const token = rowToken(target);
    if (token) await canvas.animatePan({ x: token.x + token.width * canvas.dimensions.size / 2, y: token.y + token.height * canvas.dimensions.size / 2, duration: 250 });
  }

  static async #togglePatrol(event, target) {
    const token = rowToken(target);
    if (!token) return;
    await setPatrolActive(token, !isPatrolActive(token));
    this.render();
  }

  /** The actor's sheet on its Hlídkování tab (a token that is not linked: its own actor). */
  static async #openTab(event, target) {
    const token = rowToken(target);
    if (token?.actor) await openPatrolSheet(token.actor);
  }

  /** Walk or stand: the route icon switches between wandering and following the locations (a click does nothing without locations; the template does not offer one). */
  static async #toggleRoute(event, target) {
    const token = rowToken(target);
    if (!token) return;
    await setPathOptions(token, { random: routeMode(pathOf(token)) === "path" });
  }

  /** The alert level goes to the next one (lazy, diligent, zealous, lazy ...). */
  static async #cycleAlert(event, target) {
    const token = rowToken(target);
    if (token) await setPatrolAwareness(token, nextAwareness(patrolAwarenessOf(token)));
  }

  /** Every guard that patrols stops (a moving token is hard to select, so this one does not need a selection). */
  static async #stopAll() {
    await Promise.all(patrolTokens(canvas.scene).filter(isPatrolActive).map(token => setPatrolActive(token, false)));
    this.render();
  }

  static #toggleCones() {
    showCones(!conesShown());
    this.render();
  }
}
