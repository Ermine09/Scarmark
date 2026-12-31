/** Sheet of a gear item: details and effects, and the Trap tab of a gear item with Trap ticked. */
import { TEMPLATE_DIR } from "../constants.mjs";
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { itemSheetParts, itemTabs, effectsPart, actionsPart } from "./item-layout.mjs";
import { TrapTabMixin, TRAP_TAB_TEMPLATE, TRAP_FORM_TEMPLATES } from "./trap-form.mjs";
import { showHiddenDescription } from "../foundry/settings.mjs";
import { parseUses } from "../rules/index.mjs";
import { partsContext, PARTS_ACTIONS } from "./gear-parts.mjs";

/** The tabs only the GM sees (the player does not see what an item falls into). */
const GM_ONLY = ["parts"];

/** Sheet of a gear item: details (weight, value, quantity, consumable, rune, artifact, trap) and effects; with Trap ticked, the Trap tab (sheets/trap-form.mjs). */
export default class ScarmarkGearSheet extends TrapTabMixin(ScarmarkItemSheetBase, { gmOnly: GM_ONLY }) {

  static DEFAULT_OPTIONS = {
    classes: ["gear"],
    position: { width: 480, height: 660 },
    actions: { ...PARTS_ACTIONS }
  };

  static TABS = (() => {
    const tabs = itemTabs("details");
    tabs.primary.tabs.push({ id: "parts", label: "SCARMARK.Tabs.parts" }, { id: "trap", label: "SCARMARK.Tabs.trap" });
    return tabs;
  })();

  static PARTS = itemSheetParts("gear/details", ["item-basics", "container-select", "details-tab", "notes-field", "description-field", "key-field", "quantity-weight-value", "artifact-fields"], { effects: effectsPart(), actions: actionsPart(), parts: { template: `${TEMPLATE_DIR}item/gear/parts.hbs` }, trap: { template: TRAP_TAB_TEMPLATE, templates: TRAP_FORM_TEMPLATES } });

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    // Off unless the macro toggle-hidden-description.js switched it on.
    context.showDescription = showHiddenDescription();
    Object.assign(context, partsContext(this.document, this.isEditable));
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
