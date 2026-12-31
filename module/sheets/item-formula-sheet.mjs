/** Sheet of a formula (blueprint, recipe): tier, ingredients by tag, the result, on one page (sheets/formula-form.mjs). */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { bodyParts } from "./item-layout.mjs";
import { formulaContext, normalizedIngredients, normalizedTools, normalizedElements, wireTagPickers, FORMULA_ACTIONS } from "./formula-form.mjs";

export default class ScarmarkFormulaSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["formula"],
    position: { width: 480, height: 680 },
    actions: FORMULA_ACTIONS
  };

  // No tab group - everything lives on a single page.
  static TABS = {};

  static PARTS = bodyParts("formula/body", ["notes-field", "description-field", "key-field", "portrait", "name-input"]);

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, formulaContext(this.document, this.isEditable));
  }

  /** @override The tag field of a row opens the menu of tags and items on a click. */
  _onRender(context, options) {
    super._onRender(context, options);
    if (this.isEditable) wireTagPickers(this);
  }

  /** @override The tags of the ingredients are stored normalized (rules/tags.mjs), so "Cord " and "cord" are one tag. */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData) ?? foundry.utils.expandObject(formData.object);
    if (data.system?.ingredients) data.system.ingredients = normalizedIngredients(data.system.ingredients);
    if (data.system?.tools) data.system.tools = normalizedTools(data.system.tools);
    if (data.system?.atHand) data.system.atHand = normalizedElements(data.system.atHand);
    return data;
  }
}
