/**
 * The sheet of a saved region (an entry of the regions compendium): its picture and name, its colour, its shapes in words, and each behavior with when, for whom, how often and its actions (the Actions panel of that behavior). The shapes are changed on the scene: "Edit the region" puts a working copy there (helpers/regions.mjs editRegionEntry). A behavior of Foundry that is not of the system is shown and kept as it was.
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { REGION_BEHAVIOR_STEP } from "../config/index.mjs";
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { headerPart } from "./item-layout.mjs";
import { ACTIONS_PANEL_TEMPLATES } from "./actions/action-templates.mjs";
import { BEHAVIOR_SELECTS_TEMPLATE } from "./sheet-layout.mjs";
import { prepareActionsPanel, actionLists, settleActions } from "./actions/action-panel.mjs";
import { buildRegionSheet } from "../view/region-sheet-view.mjs";
import { editRegionEntry } from "../helpers/regions.mjs";
import { inUnlockedPack } from "../helpers/packs.mjs";

/** The Edit the region button: a working copy of the region on the scene that is shown. */
function onEditOnScene() {
  return editRegionEntry(this.document);
}

export default class ScarmarkRegionItemSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["region"],
    position: { width: 640, height: 680 },
    actions: { editOnScene: onEditOnScene }
  };

  static TABS = {};

  static PARTS = { header: headerPart(), body: { template: `${TEMPLATE_DIR}item/region/body.hbs`, templates: [BEHAVIOR_SELECTS_TEMPLATE, ...ACTIONS_PANEL_TEMPLATES] } };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const lists = await actionLists();
    context.region = buildRegionSheet(this.document, {
      localize: (key) => game.i18n.localize(key),
      format: (key, data) => game.i18n.format(key, data),
      panelOf: (index) => prepareActionsPanel(this.document, `system.behaviors.${index}.actions`, lists)
    });
    context.canEditOnScene = game.user.isGM;
    return context;
  }

  /** @override The choices of every behavior's actions are written into the actions that have none, as on every Actions panel. */
  _onRender(context, options) {
    super._onRender(context, options);
    if (!this.isEditable || !inUnlockedPack(this.document)) return;
    actionLists().then(async (lists) => {
      for (const [index, behavior] of this.document.system.behaviors.entries()) {
        if (behavior.type === REGION_BEHAVIOR_STEP) await settleActions(this.document, `system.behaviors.${index}.actions`, lists);
      }
    }).catch(error => console.warn("Scarmark | could not fill in the choices of the actions of a region", error));
  }
}
