/**
 * The coin tag (config/shop.mjs COIN_TAG). The coins of the currencies compendium carry it, and so do the copies of them on world actors; a payment finds the coins of a character by it (helpers/shop-gm.mjs). Runs at ready on the active GM's client and changes only what still lacks the tag, so it costs nothing once done.
 */
import { COIN_TAG, COIN_PACK } from "../config/index.mjs";
import { writeUnlocked } from "../helpers/packs.mjs";
import { isActiveGM } from "../helpers/gm-relay.mjs";

const needsTag = (item) => item.type === "gear" && !(item.system.tags ?? []).includes(COIN_TAG);
const withTag = (item) => [...new Set([...(item.system.tags ?? []), COIN_TAG])];

/** Give the coins of the currencies compendium the tag, and the world actors' items that came from it. */
export async function tagCoins() {
  if (!isActiveGM()) return;
  const pack = game.packs.get(COIN_PACK);
  if (!pack) return;
  const coins = (await pack.getDocuments()).filter(needsTag);
  if (coins.length) await writeUnlocked(pack, () => Item.updateDocuments(coins.map(item => ({ _id: item._id, "system.tags": withTag(item) })), { pack: pack.collection }));
  const prefix = `Compendium.${COIN_PACK}.`;
  for (const actor of game.actors) {
    const copies = actor.items.filter(item => needsTag(item) && String(item._stats?.compendiumSource ?? "").startsWith(prefix));
    if (copies.length) await actor.updateEmbeddedDocuments("Item", copies.map(item => ({ _id: item.id, "system.tags": withTag(item) })));
  }
}
