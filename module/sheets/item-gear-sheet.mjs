/** Sheet of a gear item: details and effects. */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { itemSheetParts } from "./item-layout.mjs";
import { showHiddenDescription } from "../foundry/settings.mjs";
import { parseUses } from "../rules/index.mjs";

/** Sheet of a gear item: details (weight, value, quantity, consumable, rune, artifact) and effects. */
export default class ScarmarkGearSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["gear"],
    position: { width: 480, height: 660 }
  };

  static PARTS = itemSheetParts("gear/details", ["item-basics", "container-select", "details-tab", "notes-field", "quantity-weight-value", "artifact-fields"]);

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    // Off unless the macro toggle-hidden-description.js switched it on.
    context.showDescription = showHiddenDescription();
    return context;
  }

  /**
   * Uses left is a text field that shows ∞ for unlimited uses (stored as -1): turn what was typed back into the number to store (rules/uses.mjs parseUses). Text that is not a number of uses is ignored, so the field goes back to what it was. This is done here and not in _prepareSubmitData, because Foundry validates the data in there and "∞" is not a number to it.
   * @override
   */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData) ?? foundry.utils.expandObject(formData.object);
    if (data.system && "uses" in data.system) {
      const uses = parseUses(data.system.uses);
      if (uses === null) delete data.system.uses;
      else data.system.uses = uses;
    }
    return data;
  }
}
