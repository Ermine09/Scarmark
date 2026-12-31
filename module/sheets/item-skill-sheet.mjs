/** Sheet of a skill: category, level, attributes and sunsign bonuses. */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { bodyParts } from "./item-layout.mjs";
import { showHiddenDescription } from "../foundry/settings.mjs";

export default class ScarmarkSkillSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["skill"],
    position: { width: 460, height: 680 },
    actions: {
      addSunsignBonus: ScarmarkSkillSheet.#onAddSunsignBonus,
      deleteSunsignBonus: ScarmarkSkillSheet.#onDeleteSunsignBonus
    }
  };

  // No tab group - single page, same pattern as Trait.
  static TABS = {};

  static PARTS = bodyParts("skill/body", ["notes-field", "description-field", "key-field", "portrait", "name-input", "skill-attributes", "level-fields", "sunsign-bonuses"]);

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.attributeOptions = CONFIG.SCARMARK.attributes;
    context.sunsignOptions = CONFIG.SCARMARK.sunsigns;
    // The description of a skill is hidden unless the macro toggle-hidden-description.js switched it on (a psionic talent keeps its own).
    context.showDescription = showHiddenDescription();
    return context;
  }

  /** Save a changed copy of the sunsign bonuses: `edit` changes the copied list in place. */
  static #editBonuses(sheet, edit) {
    const bonuses = sheet.document.system.sunsignBonuses.map(b => ({ ...b }));
    edit(bonuses);
    sheet.document.update({ "system.sunsignBonuses": bonuses });
  }

  static #onAddSunsignBonus() {
    ScarmarkSkillSheet.#editBonuses(this, bonuses => bonuses.push({ sunsign: "", bonus: 1 }));
  }

  static #onDeleteSunsignBonus(event, target) {
    const index = Number(target.closest("[data-index]")?.dataset.index);
    if (!Number.isInteger(index)) return;   // splice(NaN) would delete the first bonus
    ScarmarkSkillSheet.#editBonuses(this, bonuses => bonuses.splice(index, 1));
  }
}
