/** Sheet actions of the Esoterics tab: adding and rolling invocations and psionic talents. Called by ApplicationV2 with the sheet as `this`. */
import { rollInvocation, rollPsionic } from "../../helpers/dice.mjs";
import { postEsotericCard } from "../../helpers/esoteric-card.mjs";
import { skillsOf } from "../../helpers/skills.mjs";
import { warn } from "../../helpers/notify.mjs";
import { invocationOpenTo } from "../../rules/index.mjs";
import { addItem, rowAction, rowItemAction } from "./item-rows.mjs";

/** The religion skills of an actor. */
const faithsOf = (actor) => skillsOf(actor).filter(skill => skill.system.esotericKind === "religion");

const addInvocationItem = addItem("SCARMARK.Invocation.new", { type: "invocation" }, (sheet) => {
  const faiths = faithsOf(sheet.document);
  return { type: "invocation", exclude: entry => !invocationOpenTo(entry.system?.religion, faiths) };
});

/** The data-action handlers of the Esoterics tab, by action name. */
export const ESOTERICS_ACTIONS = {
  /** Add offers the invocations of the actor's faiths and the common ones; without a faith there is nothing to offer yet. */
  addInvocation(event, target) {
    if (!faithsOf(this.document).length) return warn("SCARMARK.Invocation.chooseFaith");
    return addInvocationItem.call(this, event, target);
  },
  addPsionic: addItem("SCARMARK.Psionic.new", { type: "psionic" }),
  invokeInvocation: rowAction(rollInvocation),
  usePsionic: rowAction(rollPsionic),
  /** Share the Description of the row's esoteric item in chat, whispered to the GMs and the actor's owners. */
  postEsoteric: rowItemAction(postEsotericCard)
};
