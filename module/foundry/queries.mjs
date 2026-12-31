/** The user queries the GM answers (helpers/gm-relay.mjs): one place that names every handler. Registered once at init; each handler checks the documents it is asked about. */
import { QUERIES } from "../constants.mjs";
import { registerPotionQueries } from "../helpers/potion-resist.mjs";
import { handlePotionApply } from "../helpers/potion.mjs";
import { registerCombatQueries } from "../helpers/combat/gm-update.mjs";
import { lootStart, lootTake, lootEnd } from "../helpers/loot-gm.mjs";
import { shopOpen, shopTrade } from "../helpers/shop-gm.mjs";
import { shopBarterPropose } from "../helpers/shop-barter.mjs";
import { shopBargainPropose, shopBargainAnswer } from "../helpers/shop-bargain.mjs";
import { dropItem, pileStart, containerTake } from "../helpers/piles.mjs";
import { handleGive, handleOffer } from "../helpers/giving.mjs";
import { dropLight } from "../helpers/light-drop.mjs";
import { chestTake } from "../helpers/chests.mjs";
import { placeRegion } from "../helpers/regions.mjs";
import { setTrap, spendTrap, unarmTrap, takeTrap, spendRiggedTrap, learnTrap } from "../helpers/trap-actors.mjs";

import { approveMove } from "./turn-movement.mjs";

/** Register the GM queries (called once at init). The challenge queries are registered by helpers/challenges.mjs registerChallengeQueries. */
export function registerScarmarkQueries() {
  registerCombatQueries();
  registerPotionQueries();
  // A move held out of turn or after an attack: the GM is asked (foundry/turn-movement.mjs).
  CONFIG.queries[QUERIES.approveMove] = approveMove;
  // A potion given to a creature somebody else owns: the GM puts its effects on (helpers/potion.mjs).
  CONFIG.queries[QUERIES.potionApply] = handlePotionApply;
  // Looting a corpse: the GM takes the lock and does the transfers (helpers/loot-gm.mjs).
  CONFIG.queries[QUERIES.lootStart] = lootStart;
  CONFIG.queries[QUERIES.lootTake] = lootTake;
  CONFIG.queries[QUERIES.lootEnd] = lootEnd;
  // Shops: the GM shows the goods and makes the trades (helpers/shop-gm.mjs).
  CONFIG.queries[QUERIES.shopOpen] = shopOpen;
  CONFIG.queries[QUERIES.shopTrade] = shopTrade;
  CONFIG.queries[QUERIES.shopBarter] = shopBarterPropose;
  CONFIG.queries[QUERIES.shopBargain] = shopBargainPropose;
  CONFIG.queries[QUERIES.shopBargainAnswer] = shopBargainAnswer;
  // Giving an item to a character somebody else owns: the owner is asked, the GM moves it (helpers/giving.mjs).
  CONFIG.queries[QUERIES.giveOffer] = handleOffer;
  CONFIG.queries[QUERIES.giveItem] = handleGive;
  // Dropped items on the map: the GM makes the pile and moves the items (helpers/piles.mjs).
  CONFIG.queries[QUERIES.dropItem] = dropItem;
  CONFIG.queries[QUERIES.pileStart] = pileStart;
  CONFIG.queries[QUERIES.chestTake] = chestTake;
  CONFIG.queries[QUERIES.containerTake] = containerTake;
  // A lit light source put down by the macros Drop a Candle / Torch / Lantern (helpers/light-drop.mjs).
  CONFIG.queries[QUERIES.dropLight] = dropLight;
  // A saved region put on the map (helpers/regions.mjs).
  CONFIG.queries[QUERIES.placeRegion] = placeRegion;
  // Trap actors (since 1.4.0): putting one on the map, spending it, taking its token away, picking it up (helpers/trap-actors.mjs).
  CONFIG.queries[QUERIES.setTrap] = setTrap;
  CONFIG.queries[QUERIES.spendTrap] = spendTrap;
  CONFIG.queries[QUERIES.unarmTrap] = unarmTrap;
  CONFIG.queries[QUERIES.learnTrap] = learnTrap;
  CONFIG.queries[QUERIES.spendRiggedTrap] = spendRiggedTrap;
  CONFIG.queries[QUERIES.takeTrap] = takeTrap;
}
