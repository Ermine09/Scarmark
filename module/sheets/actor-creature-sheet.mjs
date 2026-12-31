/** The creature sheet (Species subtitle, Special Abilities, no religion skills) on top of the shared actor sheet. */
import { SCARMARK } from "../config.mjs";
import ScarmarkActorSheetBase from "./actor-sheet-base.mjs";
import { tabsConfig, partsConfig } from "./sheet-layout.mjs";
import { PatrolTabMixin, PATROL_SHEET_TABS } from "./patrol-tab.mjs";

/** The creature sheet: the base actor sheet without the Religion skills, with an optional Patrol tab for the GM. */
export default class ScarmarkCreatureSheet extends PatrolTabMixin(ScarmarkActorSheetBase) {

  static DEFAULT_OPTIONS = {
    classes: ["creature"]
  };

  static TABS = tabsConfig(PATROL_SHEET_TABS);

  static PARTS = partsConfig(PATROL_SHEET_TABS);

  /** @override */
  get attributeKeys() {
    return SCARMARK.creatureAttributeKeys;
  }

  /** @override */
  get subtitleField() {
    return { path: "species", label: "SCARMARK.Species" };
  }

  /** @override - creatures have no birth block (Sunsign / date of birth / Birthplace). */
  get showBirthInfo() {
    return false;
  }

  /** @override - creatures list their Special Abilities on the Profile tab. */
  get showSpecialAbilities() {
    return true;
  }

  /** @override - a creature has no Religion skills. */
  showSkill(skill) {
    return skill.system.esotericKind !== "religion";
  }
}
