/** Sheet actions of the Combat tab: rolls, injuries and attack declarations. Called by ApplicationV2 with the sheet as `this`. */
import { rollShock, rollOtherDamage } from "../../helpers/dice.mjs";
import { rollFumbleStumble } from "../../helpers/combat/forced-tests.mjs";
import { declareMeleeAttack, declareRangeAttack, rollInjury } from "../../helpers/combat.mjs";
import { addItem, rowAction, rowItemAction } from "./item-rows.mjs";
import { toggleBleeding, stabiliseWound, treatWound, leechWound } from "../../helpers/treatment.mjs";

/** The data-action handlers of the Combat tab, by action name. */
export const COMBAT_ACTIONS = {
  /** The drop of an injury row. It changes one wound, so only the header and the open tab are drawn again (ScarmarkActorSheetBase.quietly). */
  toggleBleeding(event, target) {
    const item = this.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (!item) return undefined;
    const run = () => toggleBleeding(this.document, item);
    return this.quietly ? this.quietly(run) : run();
  },
  stabiliseWound: rowItemAction(stabiliseWound),
  treatWound: rowItemAction(treatWound),
  leechWound: rowItemAction(leechWound),
  rollShock() {
    rollShock(this.document);
  },
  /** A located wound from non-combat damage (trap, fall, extra damage). */
  rollInjury() {
    rollInjury(this.document);
  },
  /** The real Stumble and Fumble tests (AGL or DEX x 5, with the roll modifiers and forced outcomes of "stumble" and "fumble"), the same as the button of a wound card. */
  rollStumble() {
    rollFumbleStumble(this.document, "stumble");
  },
  rollFumble() {
    rollFumbleStumble(this.document, "fumble");
  },
  /** Damage from another source. */
  rollDamage() {
    rollOtherDamage(this.document);
  },
  addInjury: addItem("SCARMARK.Injury.new", { type: "injury" }),
  declareAttack: rowAction(declareMeleeAttack),
  declareRangeAttack: rowAction(declareRangeAttack)
};
