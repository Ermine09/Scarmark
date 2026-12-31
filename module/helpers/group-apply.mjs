/**
 * Putting an effect, or the action of an action compendium entry, on a whole group of tokens at once (the GM macro scripts/macros/add-to-tokens.js, game.scarmark.applyToTokens). An effect goes on the actor of each token the way a library effect always does (an immediate one rewrites the stored values, a unique one that is already there is refused with its chat line); an entry's action runs as the actor of each token, on the trigger it is made for.
 */
import { applyLibraryEffect } from "./effect-library.mjs";
import { runActions } from "./actions/run.mjs";
import { warn } from "./notify.mjs";

/** The distinct actors of some tokens (linked tokens of one actor count once). */
const actorsOf = (tokens) => [...new Map((tokens ?? []).map(token => token?.actor ?? token?.document?.actor).filter(Boolean).map(actor => [actor.uuid, actor])).values()];

/**
 * Do something to every actor of a group of tokens. GM only (a player may not own the others).
 *
 * @param {object} what
 * @param {string} [what.effect] the uuid of a library effect
 * @param {string} [what.entry] the uuid of an entry of the action compendium
 * @param {Token[]|TokenDocument[]} tokens the group
 * @returns {Promise<{done: number, refused: number}>} how many actors it was done to, and how many it was not (an effect that is already there, an action that could not run)
 */
export async function applyToTokens({ effect = "", entry = "" } = {}, tokens = []) {
  if (!game.user.isGM) {
    warn("SCARMARK.Group.gmOnly");
    return { done: 0, refused: 0 };
  }
  const actors = actorsOf(tokens);
  const source = entry ? await fromUuid(entry) : null;
  const trigger = source?.system?.actions?.[0]?.when;
  if ((!effect && !source) || (source && !trigger)) {
    warn("SCARMARK.Group.nothingToDo");
    return { done: 0, refused: 0 };
  }
  let done = 0;
  for (const actor of actors) {
    try {
      const worked = effect ? await applyLibraryEffect(actor, effect) : await runActions(source, trigger, { actor });
      if (worked) done++;
    } catch (error) {
      console.warn("Scarmark | the group action failed for", actor.name, error);
    }
  }
  return { done, refused: actors.length - done };
}
