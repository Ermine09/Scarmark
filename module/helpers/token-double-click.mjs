/**
 * The double click on a token, taken over for the tokens a part of the system claims (the combat helper: a token the user does not own; looting: a corpse or a pile, helpers/loot-client.mjs; a trap: the disarm attempt, helpers/trap-trigger.mjs). Every other token keeps Foundry's own double click (open the sheet), and so does a container actor with a double click of its own (a chest). Foundry is patched once, the first time a part claims tokens; a part says which tokens are its own and what a double click on one does.
 */

import { FLAGS } from "../constants.mjs";

const claims = [];
let patched = false;

/** Container actors (a chest) keep Foundry's own double click, which opens their sheet; a pile of dropped items is Scarmark's own (helpers/loot-client.mjs). */
function hasOwnDoubleClick(token) {
  const actor = token.actor;
  return actor?.type === "container" && actor.getFlag(FLAGS.scope, FLAGS.pile) !== true;
}

/** The claim a double click on `token` goes to: the first one whose `owns` says so, for a token of the scene with an actor that has no double click of its own; or undefined. */
function claimOf(token) {
  const Token = CONFIG.Token?.objectClass;
  if (!(token instanceof Token) || hasOwnDoubleClick(token) || !(canvas.tokens?.placeables ?? []).includes(token) || !token.actor) return undefined;
  return claims.find(claim => claim.owns(token));
}

/** Patch Foundry's mouse handling once. A Foundry update may rename or remove these methods; without them no double click is taken over (and the user is not stopped from anything). */
function patch() {
  patched = true;
  const manager = foundry.canvas.interaction?.MouseInteractionManager?.prototype;
  const oldCan = manager?.can;
  const oldCallback = manager?.callback;
  if (typeof oldCan !== "function" || typeof oldCallback !== "function" || !CONFIG.Token?.objectClass) {
    console.warn("Scarmark | token double click not available in this Foundry version");
    return;
  }
  const takenOver = (action, token) => (action === "clickLeft2" ? claimOf(token) : undefined);
  manager.can = function (action, event) {
    return Boolean(takenOver(action, this.target)) || oldCan.call(this, action, event);
  };
  manager.callback = function (action, event, ...args) {
    const claim = takenOver(action, this.target);
    if (!claim) return oldCallback.call(this, action, event, ...args);
    claim.run(this.target);
    return true;
  };
}

/**
 * Take over the double click on some tokens (call it from the ready hook).
 *
 * @param {{owns: (token: Token) => boolean, run: (token: Token) => void}} claim `owns` says whether a double click on this token is this part's (it runs on every double click: keep it cheap and side-effect free); `run` does it
 * @param {{first?: boolean}} [options] `first`: asked before the claims made earlier (a corpse is looted before the combat helper would attack it)
 */
export function claimTokenDoubleClick(claim, { first = false } = {}) {
  if (first) claims.unshift(claim);
  else claims.push(claim);
  if (!patched) patch();
}
