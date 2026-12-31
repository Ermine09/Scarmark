/**
 * Looting a corpse and picking things up from a pile, the player's side. A double click on a token that is dead (Condition used up) or unconscious (config/loot.mjs LOOT_STATUS) and not the user's own asks first ("Loot X?") and then opens the loot window after the GM gave the lock; a double click on a pile of dropped items (helpers/piles.mjs) opens the same window with everything there at once. A GM's double click, and the double click on one's own character, stay as they are (the sheet opens). The GM's side is helpers/loot-gm.mjs and helpers/piles.mjs, the window sheets/loot-window.mjs.
 */
import { conditionOfBody, isLootable } from "../rules/index.mjs";
import { LOOT_STATUS } from "../config/index.mjs";
import { claimTokenDoubleClick } from "./token-double-click.mjs";
import { requestLootStart, requestLootTake, requestLootEnd } from "./loot-gm.mjs";
import { requestPileStart, requestContainerTake, isPile } from "./piles.mjs";
import { ownedCharacters } from "./characters.mjs";
import { openLootWindow } from "../sheets/loot-window.mjs";
import { warn } from "./notify.mjs";
import { runTaken } from "./taken.mjs";
import { askYesNo } from "./confirm.mjs";


/** Ask the GM to open a body or a pile with `start`: its answer, or null and the user is told why not. */
async function startLooting(token, start) {
  if (!ownedCharacters().length) {
    warn("SCARMARK.Loot.noCharacter");
    return null;
  }
  const answer = await start({ tokenUuid: token.document.uuid });
  if (answer && !answer.ok) warn(`SCARMARK.Loot.refused.${answer.reason}`);
  return answer?.ok ? answer : null;
}

/** Ask for the body and open the window, or say why not. */
async function openLoot(token) {
  const answer = await startLooting(token, requestLootStart);
  if (!answer) return undefined;
  const tokenUuid = token.document.uuid;
  const { sessionId } = answer;
  return openLootWindow({
    title: game.i18n.format("SCARMARK.Loot.title", { name: answer.name }),
    items: answer.items,
    take: (itemId, targetUuid) => requestLootTake({ tokenUuid, sessionId, itemId, targetUuid }),
    end: () => requestLootEnd({ tokenUuid, sessionId })
  });
}

/** Ask the user whether to loot this body (a double click on the dead is easy to make by accident, and it takes the body away from other players for a while). */
async function askAndLoot(token) {
  const yes = await askYesNo({ title: game.i18n.localize("SCARMARK.Loot.confirmTitle"), text: game.i18n.format("SCARMARK.Loot.confirm", { name: token.name }) });
  if (yes) await openLoot(token);
}

/** Look at a pile of dropped items: everything in it at once, and taking is immediate. */
async function openPile(token) {
  const answer = await startLooting(token, requestPileStart);
  if (!answer) return undefined;
  const tokenUuid = token.document.uuid;
  return openLootWindow({
    title: answer.name,
    items: answer.items,
    instant: true,
    take: (itemId, targetUuid) => requestContainerTake({ tokenUuid, itemId, targetUuid }),
    taken: (result, targetUuid) => runTaken(result.copyUuid, targetUuid)
  });
}

const LOOT_CLAIM = {
  owns: (token) => !game.user.isGM && !token.actor.isOwner && token.actor.type !== "container" && isLootable(conditionOfBody(token.actor.system), token.actor.statuses?.has(LOOT_STATUS)),
  run: (token) => { askAndLoot(token); }
};

const PILE_CLAIM = {
  owns: (token) => !game.user.isGM && isPile(token.actor),
  run: (token) => { openPile(token); }
};

/** Take over the double click on the bodies of the dead and on piles (the ready hook). Asked before the combat helper, which would attack them. */
export function registerLooting() {
  claimTokenDoubleClick(LOOT_CLAIM, { first: true });
  claimTokenDoubleClick(PILE_CLAIM, { first: true });
}
