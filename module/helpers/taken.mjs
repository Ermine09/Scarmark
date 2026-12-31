/** What happens when somebody takes an item from the map: the "taken" actions of the item, as the character that took it. */
import { ACTION_TRIGGER_TAKEN } from "../config/index.mjs";
import { actionsFor } from "../rules/index.mjs";
import { runActions } from "./item-actions.mjs";

/** The new copy reaches this client a moment after the GM made it: wait a little for it. */
async function arrived(uuid, tries = 10, pause = 200) {
  for (let attempt = 0; attempt < tries; attempt++) {
    const document = await fromUuid(uuid);
    if (document) return document;
    await new Promise(resolve => setTimeout(resolve, pause));
  }
  console.warn("Scarmark | the item that was taken never reached this client, so its taken actions did not run", uuid);
  return null;
}

/**
 * Run the "taken" actions of the item that was taken (the copy now in the inventory of `targetUuid`), acting as that character. An item with no such actions does nothing.
 *
 * @param {string|null} copyUuid the uuid of the item in the character's inventory
 * @param {string} targetUuid the character that took it
 */
export async function runTaken(copyUuid, targetUuid) {
  if (!copyUuid) return 0;
  const item = await arrived(copyUuid);
  if (!item || !actionsFor(item.system?.actions, ACTION_TRIGGER_TAKEN).length) return 0;
  const actor = await fromUuid(targetUuid);
  return runActions(item, ACTION_TRIGGER_TAKEN, { actor });
}
