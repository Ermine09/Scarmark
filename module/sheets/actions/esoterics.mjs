/** Sheet actions of the Esoterics tab: adding and rolling spells, invocations and psionic talents. Called by ApplicationV2 with the sheet as `this`. */
import { rollInvocation, rollSpell, rollPsionic } from "../../helpers/dice.mjs";
import { postEsotericCard } from "../../helpers/esoteric-card.mjs";
import { addItem, rowAction, rowItemAction } from "./item-rows.mjs";

/** The data-action handlers of the Esoterics tab, by action name. */
export const ESOTERICS_ACTIONS = {
  addSpell: addItem("SCARMARK.Spell.new", { type: "spell" }),
  addInvocation: addItem("SCARMARK.Invocation.new", { type: "invocation" }),
  addPsionic: addItem("SCARMARK.Psionic.new", { type: "psionic" }),
  castSpell: rowAction(rollSpell),
  invokeInvocation: rowAction(rollInvocation),
  usePsionic: rowAction(rollPsionic),
  /** Share the Description of the row's esoteric item in chat, whispered to the GMs and the actor's owners. */
  postEsoteric: rowItemAction(postEsotericCard)
};
