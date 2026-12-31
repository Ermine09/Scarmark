/**
 * Auto-cleanup of the piles of dropped items on the map (helpers/piles.mjs): a pile that empties out (no items, no actions of its own but the placed ones, no effects) is deleted, and so is a pile whose last token leaves the map; a container dragged onto the map takes the regions made for it away with its last token. Only the active GM's client acts, so two connected GMs do not both try it. Trap actors clean up after themselves (helpers/trap-actors.mjs).
 */
import { FLAGS } from "../constants.mjs";
import { isEmptyDropActor, actionsFor } from "../rules/index.mjs";
import { isQuiet } from "../helpers/piles.mjs";
import { deleteWithTokens, isActiveGM } from "../helpers/gm-relay.mjs";
import { deleteRegionsOf } from "../helpers/regions.mjs";
import { runActions } from "../helpers/item-actions.mjs";
import { ACTION_TRIGGER_PLACED } from "../config/index.mjs";

/** Whether a document is a pile of dropped items (the actor this file cleans up after). */
export const isDropActor = (actor) => actor?.documentName === "Actor" && actor.getFlag(FLAGS.scope, FLAGS.pile) === true;


/** Whether this actor still has a token anywhere. */
const stillOnMap = (actor) => game.scenes.some(scene => scene.tokens.some(token => token.actorId === actor.id));

/** Delete a pile that has nothing left (rules/piles.mjs isEmptyDropActor). */
export async function deleteIfEmpty(actor) {
  if (!isDropActor(actor) || !isEmptyDropActor(actor.items.contents, actor.system?.actions, actor.effects.contents)) return;
  await deleteWithTokens(actor);
}

/** After an item or an effect is removed from a pile (by anything other than the dedicated loot/pile/chest flows, which already clean up after themselves): delete it if that leaves it with nothing. */
export function onEmbeddedDeleted(parent) {
  if (!isActiveGM() || parent?.documentName !== "Actor" || isQuiet(parent)) return;
  deleteIfEmpty(parent).catch(error => console.error("Scarmark | checking a dropped actor for emptiness failed", error));
}

/**
 * A token left the map (deleted by hand, or any other way): if it was the last token of a pile actor, the pile is gone, nothing left to keep it for.
 */
export async function onTokenDeleted(token) {
  if (!isActiveGM()) return;
  const actor = token.actor;
  // A container actor that was dragged onto the map (not a pile) takes the regions made for it away with its last token; the actor itself stays.
  if (actor?.type === "container" && !isDropActor(actor) && !stillOnMap(actor) && actor.getFlag(FLAGS.scope, FLAGS.regions)?.length) {
    await deleteRegionsOf(actor);
    await actor.unsetFlag(FLAGS.scope, FLAGS.regions);
    return;
  }
  if (!isDropActor(actor) || isQuiet(actor) || stillOnMap(actor)) return;
  await actor.delete();
}

/**
 * A token was made (createToken): when it is the token of a container actor with "placed on the map" actions (a chest dragged from the sidebar), those actions are set off by the user who made it, as their character or, with none, as the container: a message is said, a saved region is made around the token. A pile is left out (helpers/piles.mjs makes it and sets off what it holds itself).
 */
export async function onTokenCreated(token, options, userId) {
  if (userId !== game.user.id) return;
  const actor = token.actor;
  if (actor?.type !== "container" || isDropActor(actor) || !actionsFor(actor.system?.actions, ACTION_TRIGGER_PLACED).length) return;
  const scene = token.parent;
  const size = scene.grid.size;
  await runActions(actor, ACTION_TRIGGER_PLACED, { actor: game.user.character ?? actor, place: { sceneId: scene.id, x: token.x + (token.width * size) / 2, y: token.y + (token.height * size) / 2, level: token.level ?? null } });
}

/** Register the hooks (called when the module loads). */
export function registerDropHooks() {
  Hooks.on("deleteItem", (item) => onEmbeddedDeleted(item.parent));
  Hooks.on("deleteActiveEffect", (effect) => onEmbeddedDeleted(effect.parent));
  // The regions that were made for a container on the map (an item dropped with a saved region) go when it goes.
  Hooks.on("deleteActor", (actor) => { if (isActiveGM()) deleteRegionsOf(actor).catch(error => console.error("Scarmark | removing the regions of a removed actor failed", error)); });
  Hooks.on("createToken", (token, options, userId) => { onTokenCreated(token, options, userId).catch(error => console.error("Scarmark | setting off what a placed container holds failed", error)); });
  Hooks.on("deleteToken", (token) => { onTokenDeleted(token).catch(error => console.error("Scarmark | cleaning up after a dropped actor's token was deleted failed", error)); });
}
