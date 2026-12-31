/**
 * Patrols (docs/PATROLS.md): the hooks of the runtime (foundry/patrol-director.mjs), the token HUD button and the token control that opens the list. The world setting is registered with the others (foundry/settings.mjs); `patrolsApi` is `game.scarmark.patrols`. GM only throughout; the director itself only runs on the active GM.
 */
import { restartDirector, stopDirector, canPatrol, patrolEnabled, setPatrolEnabled, setPatrolActive, isPatrolActive, patrolTokens, showCones, conesShown, patrolStatus, patrolSpeedOf, setPatrolSpeed } from "./patrol-director.mjs";
import { patrolSettings } from "../helpers/patrol-settings.mjs";
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { addTokenTool } from "../helpers/token-tools.mjs";
import { openPatrolList } from "../sheets/patrol-list.mjs";
import { refreshPathMarkers, setListOpener } from "../helpers/patrol-path-markers.mjs";

/** `game.scarmark.patrols` (docs/CONTRACT.md). */
export const patrolsApi = { canPatrol, patrolEnabled, setPatrolEnabled, patrolSettings, patrolTokens, isPatrolActive, setPatrolActive, showCones, conesShown, status: patrolStatus, speed: patrolSpeedOf, setSpeed: setPatrolSpeed };

/** renderTokenHUD (GM, a token whose actor is ticked Hlídkuje): a button that switches the token's patrol on and off (lit while it patrols). */
function addHudButton(hud, html) {
  const token = hud.document;
  if (!game.user.isGM || !patrolEnabled(token)) return;
  const column = html.querySelector(".col.right");
  if (!column) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  button.classList.toggle("active", isPatrolActive(token));
  button.dataset.tooltip = game.i18n.localize("SCARMARK.Patrol.toggleHint");
  button.setAttribute("aria-label", button.dataset.tooltip);
  button.innerHTML = '<i class="fa-solid fa-person-walking-arrow-loop-left" inert></i>';
  button.addEventListener("click", event => {
    event.preventDefault();
    const on = !isPatrolActive(token);
    void setPatrolActive(token, on).then(() => button.classList.toggle("active", on));
  });
  column.append(button);
}

/** Register the hooks of patrols. Each one is wrapped so a failure only warns and never breaks another feature. */
export function registerPatrols() {
  const safe = (name, fn) => (...args) => {
    try {
      const result = fn(...args);
      if (result instanceof Promise) result.catch(err => console.warn(`Scarmark | patrols: ${name} failed`, err));
    } catch (err) {
      console.warn(`Scarmark | patrols: ${name} failed`, err);
    }
  };
  Hooks.on("canvasReady", safe("canvasReady", () => restartDirector()));
  setListOpener(openPatrolList);
  Hooks.on("canvasReady", safe("pathMarkers", () => refreshPathMarkers()));
  Hooks.on("deleteToken", safe("deleteToken", () => refreshPathMarkers()));
  Hooks.on("canvasTearDown", safe("canvasTearDown", () => stopDirector()));
  Hooks.on("renderTokenHUD", safe("renderTokenHUD", addHudButton));
  // Hlídkuje on an open sheet follows the switch of its token from the list or the HUD.
  Hooks.on("updateToken", safe("updateToken", (token, changes) => {
    if (!foundry.utils.hasProperty(changes, `flags.${SYSTEM_ID}.${FLAGS.patrol}`)) return;
    refreshPathMarkers();
    const sheet = token.actor?.sheet;
    if (sheet?.rendered) sheet.render();
  }));
  Hooks.on("getSceneControlButtons", safe("getSceneControlButtons", controls => {
    if (!game.user.isGM) return;
    addTokenTool(controls, { name: "smPatrols", title: "SCARMARK.Patrol.toolTitle", icon: "fa-person-walking-arrow-loop-left", order: 93, onChange: () => openPatrolList() });
  }));
}
