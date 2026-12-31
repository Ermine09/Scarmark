/**
 * The common combat actions of the combat helper dialog (Catch breath, Stand up, Untangle): a column of its own. Each acts on the character at once, without a roll, and says so in the chat. The actions are data in config/maneuvers.mjs COMBAT_ACTIONS.
 */
import { COMBAT_ACTIONS } from "../config/index.mjs";
import { registerCombatColumn } from "./combat-helper.mjs";
import { addFatigue } from "./dice/shared.mjs";
import { say } from "./chat.mjs";
import { warn } from "./notify.mjs";
import { localizer } from "./i18n.mjs";

const T = localizer("SCARMARK.CombatHelper");
const t = (key) => game.i18n.localize(key);

/** The actions the character can take now: one that takes a status off needs that status. */
export const offeredActions = (actor) => COMBAT_ACTIONS.filter(action => !action.removes || actor.statuses?.has(action.removes));

/** Do one action for the character. */
async function runCombatAction(actor, id) {
  const action = COMBAT_ACTIONS.find(entry => entry.id === id);
  if (!action) return;
  if (!actor.isOwner) return warn("SCARMARK.Action.noPermission", { actor: actor.name });
  if (action.removes) await actor.toggleStatusEffect(action.removes, { active: false });
  if (action.fatigue) await addFatigue(actor, action.fatigue);
  await say(actor, action.done, { actor: actor.name });
}

/** Add the column to the combat helper dialog (call once, at ready). */
export function registerCombatActions() {
  registerCombatColumn("actions", {
    title: T("actionsTitle"),
    order: 105,
    keepOpen: true,
    entries: (actor) => offeredActions(actor).map(action => ({ id: action.id, name: t(action.name), img: action.img, tooltip: t(action.description) })),
    run: (actor, _target, id) => runCombatAction(actor, id)
  });
}
