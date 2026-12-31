/** The time of the world in play: the time panel with its button among the token controls, the calendar window that follows the time and the events, and the scenes that follow the time of day. */
import { applySceneDarkness } from "../helpers/world-time.mjs";
import { onBleedingChange } from "../helpers/bleeding.mjs";
import { showTimePanel, toggleTimePanel, refreshTimePanel, paintTimeIcon } from "../sheets/time-panel.mjs";
import { refreshCalendar } from "../sheets/calendar-window.mjs";
import { tidyCalendarFolder } from "../helpers/calendar-events.mjs";
import { addTokenTool } from "../helpers/token-tools.mjs";

const darken = () => applySceneDarkness().catch(err => console.error("Scarmark | the darkness of a scene could not be set", err));

/** Registered when the module loads. */
export function registerTimeHooks() {
  Hooks.on("updateWorldTime", () => {
    refreshTimePanel();
    refreshCalendar();
    darken();
  });
  for (const hook of ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry"]) Hooks.on(hook, () => { refreshCalendar(); refreshTimePanel(); });
  // The panel names who bleeds: draw it again when a wound or its bearer changes.
  onBleedingChange(refreshTimePanel);
  Hooks.on("canvasReady", () => {
    refreshTimePanel();
    darken();
  });
  // A scene that is activated while the GM looks at another one, or a change of what it follows.
  Hooks.on("updateScene", (scene, changed) => {
    if (changed.active) darken();
    if (changed.flags) refreshTimePanel();
  });
  Hooks.on("renderSceneControls", paintTimeIcon);
  Hooks.on("getSceneControlButtons", controls => {
    addTokenTool(controls, { name: "scarmarkTime", title: "SCARMARK.Time.title", icon: "fa-clock", onChange: () => toggleTimePanel() });
  });
}

/** The ready hook: show the panel, give the scene the darkness of now and tidy the folder of the events. */
export async function startTimeKeeping() {
  await showTimePanel();
  await tidyCalendarFolder();
  await applySceneDarkness();
}
