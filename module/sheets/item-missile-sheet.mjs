/** Sheet of a missile weapon: properties, ranges and effects. */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { propertiesTabs, itemSheetParts } from "./item-layout.mjs";
import { FLAGS } from "../constants.mjs";
import { isArmorPiercing } from "../rules/index.mjs";

export default class ScarmarkMissileSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["missile"],
    position: { width: 520, height: 520 }
  };

  static TABS = propertiesTabs();

  static PARTS = itemSheetParts("missile/properties", ["item-basics", "skill-row", "weapon-durability", "container-select", "details-tab", "notes-field", "key-field", "quantity-weight-value"]);

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.damageAspects = CONFIG.SCARMARK.damageAspects;
    context.combatSkills = CONFIG.SCARMARK.combatSkills;
    context.missileVelocities = CONFIG.SCARMARK.missileVelocities;
    // The Bodkin box: the flag the rules read (an arrow named Bodkin counts too, so the box shows what the rules use now and saving the sheet changes nothing).
    context.bodkin = { name: `flags.${FLAGS.scope}.${FLAGS.armorPiercing}`, checked: isArmorPiercing(this.document) };
    return context;
  }
}
