/** Sheet actions of the Combat tab: rolls, injuries and attack declarations. Called by ApplicationV2 with the sheet as `this`. */
import { rollAttributeTest, rollSkillTest, rollShock, rollMendRate, rollOtherDamage } from "../../helpers/dice.mjs";
import { declareMeleeAttack, declareRangeAttack, rollInjury } from "../../helpers/combat.mjs";
import { addItem, rowAction, rowItemAction } from "./item-rows.mjs";

/** The data-action handlers of the Combat tab, by action name. */
export const COMBAT_ACTIONS = {
  /** A combat skill (Initiative, Dodge) by the skill id in data-skill-id. */
  rollCombatSkill(event, target) {
    const skillId = target.dataset.skillId;
    if (skillId) rollSkillTest(this.document, skillId);
  },
  rollShock() {
    rollShock(this.document);
  },
  /** A located wound from non-combat damage (trap, fall, extra damage). */
  rollInjury() {
    rollInjury(this.document);
  },
  rollMend: rowItemAction(rollMendRate),
  rollStumble() {
    rollAttributeTest(this.document, "agl");
  },
  rollFumble() {
    rollAttributeTest(this.document, "dex");
  },
  /** Damage from another source. */
  rollDamage() {
    rollOtherDamage(this.document);
  },
  addArmorLocation: addItem("SCARMARK.ArmorLocation.new", { type: "armorLocation" }),
  addInjury: addItem("SCARMARK.Injury.new", { type: "injury" }),
  declareAttack: rowAction(declareMeleeAttack),
  declareRangeAttack: rowAction(declareRangeAttack)
};
