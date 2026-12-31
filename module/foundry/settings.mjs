/** World settings and the values read from them. */
import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { CHALLENGE_FOLDER, CHALLENGE_RESPONSE, VIEW_MODES } from "../config/index.mjs";
import { fitAllSheets } from "../sheets/adaptive-view.mjs";
import { restartDirector } from "./patrol-director.mjs";

/** Register the system's settings (the init hook): the hidden ones, then those of the settings menu. */
export function registerSettings() {
  registerHiddenSettings();
  registerMenuSettings();
}

/** A setting of the settings menu: its name and hint are SCARMARK.Settings.<key>.name and .hint (a key of SETTINGS). */
function menu(key, extra) {
  return { name: `SCARMARK.Settings.${key}.name`, hint: `SCARMARK.Settings.${key}.hint`, config: true, ...extra };
}

/** Settings without a menu entry: flags and remembered values the system keeps for itself. */
function registerHiddenSettings() {
  const hidden = [
    // The units switch. false = legacy world data (weights in "ounces" of 0.5 kg, distances in feet / miles); a one-shot conversion (now only in git history) converted the data to kg / m / km and turned it on. The Load maths reads it (weightUnitsPerKg), so Encumbrance is the same before and after.
    [SETTINGS.metricUnits, "world", Boolean, false],
    // true once scripts/imports/migrate-wounds-1-5-0.js has run: wounds heal by time (helpers/healing.mjs).
    [SETTINGS.woundsMigrated, "world", Boolean, false],
    // true once the GM's client moved the old skill items of the world to the skill list (foundry/skill-migration.mjs). Off: the migration runs at the next start of a GM.
    [SETTINGS.skillsMigrated, "world", Boolean, false],
    // The last day the historical events of the calendar were looked up (foundry/history-events.mjs).
    [SETTINGS.historyAnnounced, "world", String, ""],
    // The last month a random world event was drawn for (foundry/history-events.mjs).
    [SETTINGS.newsMonth, "world", String, ""],
    // The tables of the world news dialog used last, {countries, events} (uuids); the month change draws from them (helpers/world-news.mjs).
    [SETTINGS.newsTables, "world", Object, {}],
    // Whether this client has the compact version of the time panel (sheets/time-panel.mjs).
    [SETTINGS.timePanel, "client", Object, {}],
    // Whether this client has the compact version of the combat panel (sheets/combat-panel.mjs).
    [SETTINGS.combatPanel, "client", Object, {}],
    // The last moves of the world time with the state they changed, for the undo button of the time panel (helpers/time-undo.mjs).
    [SETTINGS.timeUndo, "world", Object, {}]
  ];
  for (const [key, scope, type, initial] of hidden) game.settings.register(SYSTEM_ID, key, { scope, config: false, type, default: initial });
  // Client setting, no menu entry: the macro toggle-hidden-description.js flips it. A gear item stores a description that no sheet shows; while this is on, its sheet shows the editor under the Note.
  game.settings.register(SYSTEM_ID, SETTINGS.showHiddenDescription, { scope: "client", config: false, type: Boolean, default: false, onChange: renderGearSheets });
}

/** The settings menu entries. */
function registerMenuSettings() {
  const { settings } = game;
  // While a combat runs, a player moves a token of it only on its own turn (foundry/turn-movement.mjs). A GM always can.
  settings.register(SYSTEM_ID, SETTINGS.lockMovementOutOfTurn, menu("lockMovementOutOfTurn", { scope: "world", type: Boolean, default: true }));
  // Patrols (docs/PATROLS.md): off stops every patrolling token on the active GM's client; the tokens keep their settings.
  settings.register(SYSTEM_ID, SETTINGS.patrols, menu("patrols", { scope: "world", type: Boolean, default: true, onChange: () => restartDirector() }));
  // For each client: the view of the sheets (sheets/adaptive-view.mjs): each part changes by itself when it stops fitting, or the computer's or the mobile one is kept.
  settings.register(SYSTEM_ID, SETTINGS.viewMode, menu("viewMode", {
    scope: "client",
    type: String,
    choices: Object.fromEntries(VIEW_MODES.map(mode => [mode, `SCARMARK.Settings.viewMode.${mode}`])),
    default: "auto",
    onChange: () => fitAllSheets()
  }));
  // The games of the challenges are the script macros of this world macro folder and its subfolders (helpers/challenges.mjs); and how long an invited player has to answer.
  settings.register(SYSTEM_ID, SETTINGS.challengeFolder, menu("challengeFolder", { scope: "world", type: String, default: CHALLENGE_FOLDER }));
  settings.register(SYSTEM_ID, SETTINGS.challengeResponseTime, menu("challengeResponseTime", {
    scope: "world",
    type: Number,
    range: { min: CHALLENGE_RESPONSE.min, max: CHALLENGE_RESPONSE.max, step: 5 },
    default: CHALLENGE_RESPONSE.initial
  }));
}

/** The hidden Description setting changed: the open gear sheets show or hide the editor. */
function renderGearSheets() {
  for (const app of foundry.applications.instances.values()) {
    if (app.document?.documentName === "Item" && app.document.type === "gear") app.render();
  }
}

/** Whether the hidden Description editor of gear items is switched on (false when the setting is not registered, e.g. in Node tests). */
export function showHiddenDescription() {
  try { return game.settings.get(SYSTEM_ID, SETTINGS.showHiddenDescription) === true; }
  catch { return false; }
}

/**
 * Units of the stored item weights: 1 unit per kg once the world is converted to metric, 2 before (the legacy "ounces" of 0.5 kg). Any error (setting not registered yet, no `game`, e.g. in Node tests) gives 2. CONFIG.SCARMARK.weightUnitsPerKg is this function.
 */
export function weightUnitsPerKg() {
  try { return game.settings.get(SYSTEM_ID, SETTINGS.metricUnits) ? 1 : 2; }
  catch { return 2; }
}
