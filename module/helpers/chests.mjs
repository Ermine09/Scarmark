/**
 * Movable chests, the GM's side: a container actor with "Movable" ticked (a chest, a stash on the map) can be taken by a player who can open it. It becomes an item of type container in the character's inventory, named and pictured like the chest, with everything the chest held inside it (a container the chest held goes into it with its own contents, unless that would nest containers deeper than the rule allows, rules/inventory.mjs canStoreInto: then it lands beside it); the chest actor and its tokens leave the map. The GM's client does it (helpers/gm-relay.mjs), one thing at a time, and every move is a containerTransfer, so a failure leaves nothing duplicated or lost; a take that fails part way is undone (what moved goes back into the chest and the new container is deleted), so the chest stays as it was. Answers are { ok: true, ... } or { ok: false, reason }.
 */
import { QUERIES } from "../constants.mjs";
import { documentFor, tokensOf, deleteWithTokens, inTurn, askerOf, refusal, transferFailed, ownedCharacter, asPlayer } from "./gm-relay.mjs";
import { containerTransfer, locked } from "./inventory.mjs";
import { isPile } from "./piles.mjs";

/** Undo a take that failed part way: what already moved to the character goes back into the chest (a container with its contents) and the new container is deleted, so the chest is as it was and can be taken again. `had` are the ids of the character's items before the take. */
async function undoChestTake(chest, target, had, box) {
  try {
    await locked([chest, target], async () => {
      const moved = target.items.contents.filter(item => !had.has(item.id) && item.id !== box?.id && (item.system?.container === box?.id || !item.system?.container));
      for (const item of moved) await containerTransfer(target, chest, item.id);
      if (box && target.items.has(box.id)) await target.deleteEmbeddedDocuments("Item", [box.id]);
    });
  } catch (error) {
    console.error("Scarmark | taking a chest failed and could not be undone, check the chest and the character by hand", { error, chest: chest.uuid, target: target.uuid });
  }
}

/** Take a movable chest into a character's inventory (GM side). Refused: a chest that is not movable (or a pile), one that is not on the map, one the user cannot even see, a character that is not the user's. */
export async function chestTake(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const chest = await documentFor(payload.actorUuid, document => document?.documentName === "Actor" && document.type === "container");
  return inTurn(chest.uuid, async () => {
    if (chest.system.movable !== true || isPile(chest)) return refusal("notMovable");
    if (!chest.testUserPermission(user, "OBSERVER")) return refusal("noAccess");
    const tokens = tokensOf(chest);
    if (!tokens.length) return refusal("notOnMap");
    const target = await ownedCharacter(payload.targetUuid, user);
    if (!target) return refusal("badTarget");
    const had = new Set(target.items.map(item => item.id));
    let box;
    try {
      await locked([chest, target], async () => {
        [box] = await target.createEmbeddedDocuments("Item", [{ name: chest.name, type: "container", img: chest.img, system: { maxCapacity: chest.system.maxCapacity } }]);
        // What lies in the chest itself goes into the new container; a container that would nest too deep lands beside it (containerTransfer decides).
        for (const item of chest.items.contents.filter(entry => !entry.system?.container)) await containerTransfer(chest, target, item.id, box.id, { anyWeight: true });
      });
    } catch (error) {
      console.warn("Scarmark | taking a chest failed", error);
      if (error?.code !== "SCARMARK_BUSY") await undoChestTake(chest, target, had, box);
      return transferFailed(error);
    }
    const name = chest.name;
    // Everything has moved: a chest or token that cannot be removed now only leaves an empty chest behind, so the take still counts.
    try {
      await deleteWithTokens(chest, tokens);
    } catch (error) {
      console.warn("Scarmark | the taken chest could not be removed from the map", error);
    }
    return { ok: true, name, copyUuid: box.uuid };
  });
}

/** The request as a player's client makes it (null when no GM is there, the player is told). */
export const requestChestTake = asPlayer(chestTake, QUERIES.chestTake);
