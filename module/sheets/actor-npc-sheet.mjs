/** The NPC sheet: the character sheet without the Journal tab and the birth block. */
import ScarmarkActorSheetBase, { RACE_SUBTITLE } from "./actor-sheet-base.mjs";
import { tabsConfig, partsConfig } from "./sheet-layout.mjs";
import { genderChoices } from "../view/actor-view.mjs";
import { PatrolTabMixin, PATROL_SHEET_TABS } from "./patrol-tab.mjs";

/**
 * Sheet for the "npc" Actor type: a simplified Character sheet for generic NPCs.
 * Same body as Character (the 9 attributes of the base sheet, Race subtitle, all the play tabs)
 * but drops the Journal tab and the birth block (Sunsign / date of birth /
 * Birthplace) - see showBirthInfo, consumed by the shared profile.hbs.
 * Includes the optional Patrol tab for the GM.
 */
export default class ScarmarkNpcSheet extends PatrolTabMixin(ScarmarkActorSheetBase) {

  static DEFAULT_OPTIONS = {
    classes: ["npc"]
  };

  static TABS = tabsConfig(PATROL_SHEET_TABS);

  static PARTS = partsConfig(PATROL_SHEET_TABS);

  /** @override */
  get subtitleField() {
    return RACE_SUBTITLE;
  }

  /** @override - NPCs have no birth block (Sunsign / DoB / Birthplace). */
  get showBirthInfo() {
    return false;
  }

  /** @override The gender roll-down in the header (no nature: an NPC has no Personality). */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.genders = genderChoices();
    return context;
  }
}
