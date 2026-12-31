/**
 * The trap form on a sheet (templates/trap/trap-form.hbs): its context, its message lines and Add menus, and the Trap tab (TrapTabMixin). The settings are at `system.trap` of an item or container, at `system` of a trap actor (trapBase).
 */
import { SYSTEM_ID, TEMPLATE_DIR } from "../constants.mjs";
import { getPath } from "../rules/index.mjs";
import { buildTrapForm } from "../view/trap-view.mjs";
import { ACTION_DEFAULTS, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_EFFECT, trapMessageId } from "../config/index.mjs";
import { BEHAVIOR_SELECTS_TEMPLATE, visibleFor } from "./sheet-layout.mjs";
import { inUnlockedPack } from "../helpers/packs.mjs";
import { openEffectMenu } from "./effect-menu.mjs";
import { addTrapEffect } from "./actions/trap-effects.mjs";
import { storedActions } from "./actions/stored-actions.mjs";
import { fail } from "../helpers/notify.mjs";
import { offTheForm } from "../helpers/form-fields.mjs";
import { prepareActionsPanel, actionLists, settleActions, blankAction } from "./actions/action-panel.mjs";

/** The template of the Trap tab of a gear item and a container actor (TrapTabMixin). */
export const TRAP_TAB_TEMPLATE = `${TEMPLATE_DIR}trap/tab.hbs`;

/** The templates a sheet part with the trap settings needs loaded. */
export const TRAP_FORM_TEMPLATES = [`${TEMPLATE_DIR}trap/trap-form.hbs`, `${TEMPLATE_DIR}trap/test-select.hbs`, BEHAVIOR_SELECTS_TEMPLATE];

/** The path of the Actions panel of one behavior. */
const rowPath = (base, id) => `${base}.behaviors.${id}.actions`;

/** What a sheet has unfolded in the form: kept by the sheet, because every change draws the form again. */
const unfolded = (sheet) => (sheet.unfoldedTrapParts ??= new Set());

/** The view model of the trap settings of a sheet's document at `base` ("system.trap" on a gear item, "system" on a trap actor; view/trap-view.mjs buildTrapForm). */
export async function trapFormContext(sheet, base) {
  const { document } = sheet;
  const lists = await actionLists();
  return buildTrapForm(getPath(document, base), base, {
    localize: (key) => game.i18n.localize(key),
    tests: lists.tests,
    panelOf: (id) => prepareActionsPanel(document, rowPath(base, id), lists),
    storedOf: (id) => storedActions(document, rowPath(base, id)),
    editable: sheet.isEditable,
    open: unfolded(sheet),
    container: isContainerActor(document)
  });
}

/** Whether a document is a container actor (a chest): its trap is set off only by opening it. */
const isContainerActor = (document) => document.documentName === "Actor" && document.type === "container";

/** Write the choices of every behavior's actions into the actions that have none, as on every Actions panel (sheets/actions/action-panel.mjs settleActions). */
async function settleTrapActions(document, base) {
  const lists = await actionLists();
  for (const id of Object.keys(getPath(document._source, base)?.behaviors ?? {})) await settleActions(document, rowPath(base, id), lists);
}

/** Put what the user typed as the message of a result: the message action of that result (made when there is text, taken away when there is none). */
async function setResultMessage(document, path, slot, text) {
  const id = trapMessageId(slot);
  const actions = storedActions(document, path);
  const at = actions.findIndex(action => action.id === id);
  if (text && at >= 0) actions[at].message = text;
  else if (text) actions.push({ ...structuredClone(ACTION_DEFAULTS), id, name: game.i18n.localize("SCARMARK.Trap.messageName"), kind: ACTION_KIND_MESSAGE, when: slot, message: text });
  else if (at >= 0) actions.splice(at, 1);
  else return;
  await document.update({ [path]: actions });
}

/** Add a blank action of a kind to a result (its trigger is the slot of the result); it is edited by clicking it. */
async function addResultAction(document, path, slot, kind) {
  const actions = storedActions(document, path);
  // A new injury starts as a blunt one with a name, so that it works as it is.
  const injury = kind === ACTION_KIND_INJURY ? { injuryName: game.i18n.localize("SCARMARK.Injury.new"), injuryCause: "blunt" } : {};
  actions.push({ ...blankAction(document, foundry.utils.randomID(), path), ...injury, kind, when: slot });
  await document.update({ [path]: actions });
}

/** Add an effect to a result: the usual effect menu (a blank effect or a copy from the library), and the sheet of a blank one opens to fill it in. */
function addResultEffect(sheet, target, path, slot, failed) {
  const { document } = sheet;
  const add = (uuid) => addTrapEffect(document, path, slot, blankAction(document, foundry.utils.randomID(), path), uuid);
  return openEffectMenu(sheet, target, {
    blank: () => add().then(effect => effect?.sheet.render({ force: true })).catch(failed),
    apply: (uuid) => add(uuid).catch(failed)
  });
}

/** Wire the parts of the form that are not plain fields: the message line of each result and the menu that adds an action to it. */
function wireTrapForm(sheet) {
  const { element, document } = sheet;
  const pathOf = (field) => field.closest("[data-actions-path]").dataset.actionsPath;
  const failed = (error) => fail("changing a trap", "SCARMARK.Trap.saveFailed", error);
  for (const input of element.querySelectorAll("input[data-result-message]")) {
    offTheForm(input, () => setResultMessage(document, pathOf(input), input.dataset.resultMessage, input.value.trim()).catch(failed));
  }
  for (const select of element.querySelectorAll("select[data-add-result]")) {
    offTheForm(select, () => {
      const kind = select.value;
      select.value = "";
      if (kind === ACTION_KIND_EFFECT) addResultEffect(sheet, select, pathOf(select), select.dataset.addResult, failed).catch(failed);
      else if (kind) addResultAction(document, pathOf(select), select.dataset.addResult, kind).catch(failed);
    });
  }
}

/** Remember what is folded and unfolded in the form, for the next time it is drawn. */
function wireFolds(sheet) {
  const open = unfolded(sheet);
  for (const fold of sheet.element.querySelectorAll("details[data-fold]")) {
    fold.addEventListener("toggle", () => open[fold.open ? "add" : "delete"](fold.dataset.fold));
  }
}

/** On a render of a sheet that shows the trap: remember the folds, wire the form, and write the choices of the actions (settleTrapActions), when the sheet may write (and not in a locked compendium), without holding up the render. */
export function onTrapRender(sheet, base) {
  wireFolds(sheet);
  if (!sheet.isEditable || !inUnlockedPack(sheet.document)) return;
  wireTrapForm(sheet);
  settleTrapActions(sheet.document, base).catch(error => console.warn("Scarmark | could not fill in the choices of the actions of a trap", error));
}

/** The Trap tab and the settings it edits on a sheet of a document that can be rigged (system.isTrap, system.trap: a gear item, a container actor). */
const TRAP_TAB = "trap";
const TRAP_SETTINGS = "system.trap";

/**
 * The Trap tab of a sheet: there only while Trap (Rigged) is ticked, and for the GM alone when "trap" is in `gmOnly`.
 *
 * @param {typeof foundry.applications.api.ApplicationV2} Base
 * @param {{ gmOnly?: string[] }} [options]
 */
export const TrapTabMixin = (Base, { gmOnly = [] } = {}) => class extends Base {
  /** The tabs only the GM sees; the Trap tab is not one of them on a document opened to players for debugging (scripts/tools/debug-trap-editing.js). */
  get hiddenFromPlayers() {
    const debug = this.document.flags?.[SYSTEM_ID]?.trapDebug !== undefined;
    return debug ? gmOnly.filter(id => id !== TRAP_TAB) : gmOnly;
  }

  /** Whether this user sees the Trap tab now. */
  get trapShown() {
    return this.document.system.isTrap === true && (!this.hiddenFromPlayers.includes(TRAP_TAB) || game.user.isGM);
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (this.trapShown) context.trap = await trapFormContext(this, TRAP_SETTINGS);
    return context;
  }

  /** @override */
  _prepareTabs(group) {
    const tabs = super._prepareTabs(group);
    if (!this.trapShown && tabs[TRAP_TAB]?.active) this.tabGroups[group] = this.constructor.TABS.primary.initial;
    return visibleFor(tabs, this.hiddenFromPlayers, this.trapShown ? [] : [TRAP_TAB]);
  }

  /** @override */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (options.parts) options.parts = visibleFor(options.parts, this.hiddenFromPlayers, this.trapShown ? [] : [TRAP_TAB]);
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    if (this.trapShown) onTrapRender(this, TRAP_SETTINGS);
  }
};
