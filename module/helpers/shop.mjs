/**
 * Going shopping, the player's side. A double click on the token of a shop (an actor of the shop type) opens the shop window for the character of the user: the selected one, else their own. The GM's client answers what the shop shows (helpers/shop-gm.mjs).
 */
import { claimTokenDoubleClick } from "./token-double-click.mjs";
import { takerCharacter } from "./characters.mjs";
import { requestShopOpen } from "./shop-gm.mjs";
import { openShopWindow } from "../sheets/shop-window.mjs";
import { wireBarterCard } from "./shop-barter.mjs";
import { wireBargainCard } from "./shop-bargain.mjs";
import { warn } from "./notify.mjs";

/** Open a shop for the character that is shopping (the selected token's, else the user's own); says why not when it cannot. */
export async function openShop(shopActor) {
  const character = takerCharacter();
  if (!character) return void warn("SCARMARK.Shop.noCharacter");
  const answer = await requestShopOpen({ shopUuid: shopActor.uuid, characterUuid: character.uuid });
  if (!answer) return undefined;
  if (!answer.ok) return void warn(`SCARMARK.Shop.refused.${answer.reason}`);
  return openShopWindow(answer, character);
}

/** Take over the double click on the tokens of shops, for a player (a GM's double click opens the sheet) (the ready hook). */
export function registerShops() {
  Hooks.on("renderChatMessageHTML", wireBarterCard);
  Hooks.on("renderChatMessageHTML", wireBargainCard);
  claimTokenDoubleClick({
    owns: (token) => !game.user.isGM && token.actor?.type === "shop",
    run: (token) => { openShop(token.actor); }
  }, { first: true });
}
