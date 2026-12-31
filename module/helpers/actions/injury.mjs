/** The "apply injury" actions: put an Injury item on the target. The injury is made by hand in the action (name, Wound Level, Heavy Bleeding, vital state, notes). Its Condition aftermath (a character at 0 falls unconscious, a request for a Shock Roll) is checked after the card of the run is posted. */
import { ACTION_RESULTS } from "../../config/index.mjs";
import { isInjuryAction, injuryDataOf } from "../../rules/index.mjs";
import { injuryDetails } from "../../view/action-card.mjs";
import { warn } from "../notify.mjs";
import { createInjury, conditionAftermath } from "../combat/wounds.mjs";
import { addCard, actionTargets, forEachAction, DONE, REFUSED } from "./shared.mjs";

/**
 * Apply the injury actions of `item` that fire on `trigger`: each puts an injury on its targets (the character that acts, or the selected tokens when the action asks), the ones the user owns. A target the user does not own is reported and left alone. The card says who suffers what: "<target> suffers <injury> (Wound Level 3, Severe, Heavy Bleeding)."
 *
 * @param {object} context the run: { item, trigger, run, hit }
 * @returns {Promise<number>} how many actions injured somebody
 */
export const runInjuryActions = (context) => forEachAction(context, isInjuryAction, (action, actor) => injuryAction(context, action, actor));

/** One apply-injury action, as `actor` (see runInjuryActions). Returns DONE when somebody was injured, else REFUSED (the user is told why). */
export async function injuryAction({ trigger, run, hit }, action, actor) {
  const wound = injuryDataOf(action);
  const { targets } = actionTargets(action, trigger, actor, hit);
  let injured = 0;
  for (const target of targets) {
    if (!target.isOwner) {
      warn("SCARMARK.Action.noPermissionInjury", { actor: target.name });
      continue;
    }
    await createInjury(target, wound);
    addCard(run, ACTION_RESULTS.injured, { target: target.name, injury: wound.name, ...injuryDetails(wound, key => game.i18n.localize(key)) });
    run.after.push(() => conditionAftermath(target, { newWound: true }));
    injured++;
  }
  return injured ? DONE : REFUSED;
}
