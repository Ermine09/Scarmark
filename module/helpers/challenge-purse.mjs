/** Challenges to a game, the money of a bet: what a character can stake (its coins as a sum of pfennigs, its items for their value), what its player pledged in the dialog, and the settling of a bet on the owner's client (the coins and items lost are taken, what is won is paid in coins). Nothing limits a stake to what the character holds: a loss beyond the coins is a debt (a promissory note comes later). */
import { COIN_CHANGE_VALUES, CHALLENGE_ACCEPTED_MS, CHALLENGE_ASK } from "../config/index.mjs";
import { changeCoins, defaultPayment, purseTotal, wholeCount, isFemale } from "../rules/index.mjs";
import { coinsOf, isCoin, isTradable, takeCoins, giveCoins } from "./shop-gm.mjs";
import { locked, setItemQuantity, stackCopyOf } from "./inventory.mjs";
import { loadStored, saveStored, storePart } from "./challenge-store.mjs";

/** The coin kinds a bet is made of, the cheapest first: their value in pfennigs and the key of their name (SCARMARK.Challenge). */
export const COIN_KINDS = [{ value: 1, key: "coinOne" }, { value: 10, key: "coinTen" }, { value: 100, key: "coinHundred" }];

const kindName = (value) => game.i18n.localize(`SCARMARK.Challenge.${COIN_KINDS.find(kind => kind.value === value)?.key ?? "coinOne"}`);

/** Coins as they were counted out, the cheapest kind first: "2x Pfennig, 5x Gulden" (nothing for a kind of none; an empty text for no coins). `counts` follow COIN_KINDS. */
export const countsWords = (counts) => counts.map((count, index) => (count > 0 ? `${count}x ${kindName(COIN_KINDS[index].value)}` : "")).filter(Boolean).join(", ");

/** A sum of pfennigs in words, in the fewest coins, the cheapest kind first: "7x Pfennig, 1x Gulden". */
export function moneyWords(amount) {
  const coins = changeCoins(Math.max(0, Math.trunc(Number(amount) || 0)), COIN_CHANGE_VALUES).reverse();
  return coins.length ? coins.map(coin => `${coin.count}x ${kindName(coin.value)}`).join(", ") : `0x ${kindName(1)}`;
}

/** The items of a character that can be staked: a loose item of a tradable type that is no coin and is worth something. Each is staked as one unit, for its value. */
export const stakeItemsOf = (actor) => actor.items
  .filter(item => isTradable(item) && !isCoin(item) && Math.trunc(Number(item.system.value)) > 0 && (Number(item.system.quantity) || 0) >= 1)
  .map(item => ({ id: item.id, name: item.name, img: item.img, value: Math.trunc(Number(item.system.value)) }));

/** The data of one unit of an item, to be created on another character: no id, place or ownership of its own. */
const movable = (item) => {
  const data = stackCopyOf(item, 1);
  delete data.sort;
  return data;
};

/** A debt shared out among `count` creditors: equal shares, the first gets what does not divide. */
export const debtShares = (debt, count) => {
  const each = Math.floor(debt / Math.max(1, count));
  return Array.from({ length: Math.max(1, count) }, (_, index) => each + (index === 0 ? debt - each * Math.max(1, count) : 0));
};

/**
 * A promissory note as the item that is created: "Dlužní úpis - dlužník" for the one who owes, "Dlužní úpis - věřitel" for the one who is owed, the creditor's note is worth the debt in pfennigs (`value` = `sum`), the debtor's nothing; both with the same note: "<debtor> jest povinen(povinna) níže zmíněné osobě částkou <sum>: <creditor>" (without the creditor, when the debt is to the table: "<debtor> jest povinen(povinna) částkou <sum>.").
 *
 * @param {"debtor"|"creditor"} kind
 * @param {{debtor: string, female: boolean, sum: number, creditor?: string}} note `sum` in pfennigs, `female` whether the debtor is a woman
 */
export function iouItem(kind, { debtor, female, sum, creditor = "" }) {
  const key = `SCARMARK.Challenge.${creditor ? "iouNote" : "iouNoteOpen"}${female ? "F" : ""}`;
  const notes = game.i18n.format(key, { debtor, sum: moneyWords(sum), creditor });
  return { name: game.i18n.localize(`SCARMARK.Challenge.${kind === "creditor" ? "iouCreditor" : "iouDebtor"}`), type: "gear", system: { quantity: 1, value: kind === "creditor" ? sum : 0, notes } };
}

/** What the player of a character confirmed in the dialog last: the coins (pfennigs), the ids of the items and the whole value. A settling can take no more than this and pay no more than it times the largest odds; one settling uses it up. Key: the uuid of the token. */
const pledges = new Map();
storePart("pledges", () => Object.fromEntries([...pledges].filter(([, pledge]) => pledge.until > Date.now())));

/** Remember what a player confirmed for a character (kept CHALLENGE_ACCEPTED_MS at most), also across a reload; no pledge forgets it. */
export function setPledge(tokenUuid, pledge) {
  if (pledge) pledges.set(tokenUuid, { ...pledge, until: Date.now() + CHALLENGE_ACCEPTED_MS });
  else pledges.delete(tokenUuid);
  void saveStored();
}

/** After a reload: the pledges of this user's players, as stored. */
export function restorePledges() {
  for (const [tokenUuid, pledge] of Object.entries(loadStored("pledges"))) if (pledge?.until > Date.now()) pledges.set(tokenUuid, pledge);
}


/**
 * Settle a bet on a character: the items lost are taken (one unit each), what is won (`give`) is paid in coins, then `take` pfennigs are taken from its coins (all of them when it has less than `take`; what it still does not have is `debt`, written as a promissory note "Dlužní úpis - dlužník" (an item) in its inventory, one for each of `creditors`, the names of those who are owed, the debt shared out among them), `give` pfennigs are paid in coins. Bounded by the pledge of its player; a settling without one does nothing.
 *
 * @returns {Promise<{ok: boolean, taken: number, debt: number, given: number, lost: string[], iou: boolean, reason?: string}>}
 */
async function settleOwned(actor, pledge, { take = 0, items = [], give = 0, receive = [], creditors = [] } = {}) {
  const out = { ok: true, taken: 0, debt: 0, given: 0, lost: [], moved: [], received: [], iou: false };
  if (!pledge) return { ...out, ok: false, reason: "nopledge" };
  const wantTake = Math.min(wholeCount(take), pledge.coins);
  const wantGive = Math.min(wholeCount(give), pledge.value * CHALLENGE_ASK.maxOdds);
  await locked([actor], async () => {
    for (const id of items) {
      const item = pledge.items.includes(id) ? actor.items.get(id) : null;
      if (!item) continue;
      out.lost.push(item.name);
      out.moved.push(movable(item));
      await setItemQuantity(item, (Number(item.system.quantity) || 0) - 1);
    }
    // What is won is paid first: a character that wins one bet and loses another in the same settling owes only what it still lacks afterwards.
    if (wantGive) {
      await giveCoins(actor, changeCoins(wantGive, COIN_CHANGE_VALUES));
      out.given = wantGive;
    }
    if (wantTake) {
      const purse = coinsOf(actor);
      const price = Math.min(wantTake, purseTotal(purse));
      const payment = price ? defaultPayment(price, purse, COIN_CHANGE_VALUES) : null;
      if (payment?.ok) {
        for (const pile of purse.filter(entry => payment.used[entry.id])) {
          await takeCoins(actor, pile, payment.used[pile.id]);
        }
        if (payment.change.length) await giveCoins(actor, payment.change);
        out.taken = price;
      }
      out.debt = wantTake - out.taken;
      // What the character cannot pay becomes a promissory note in its inventory.
      if (out.debt) {
        const owed = creditors.length ? creditors : [""];
        const shares = debtShares(out.debt, owed.length);
        await actor.createEmbeddedDocuments("Item", owed.map((creditor, index) => iouItem("debtor", { debtor: actor.name, female: isFemale(actor), sum: shares[index], creditor })));
        out.iou = true;
      }
    }
    // Items won from the others: one unit of each is created here (the winner keeps their own staked item).
    const won = Array.isArray(receive) ? receive.slice(0, CHALLENGE_ASK.maxStakeItems).filter(data => typeof data?.name === "string" && typeof data?.type === "string") : [];
    if (won.length) {
      await actor.createEmbeddedDocuments("Item", won);
      out.received = won.map(data => data.name);
    }
  });
  return out;
}

/** The character of a token (by its uuid) when this user owns it; else null. Nothing else of a request may touch a character. */
export async function ownedTokenActor(tokenUuid) {
  const token = typeof tokenUuid === "string" && tokenUuid !== "" ? await fromUuid(tokenUuid) : null;
  return token?.documentName === "Token" && token.actor?.testUserPermission(game.user, "OWNER") ? token.actor : null;
}

/** The settling a request asks of this client: only for a character this user owns, with the pledge of the token. */
export async function settleFor({ tokenUuid, take, items, give, receive, creditors }) {
  const actor = await ownedTokenActor(tokenUuid);
  if (!actor) return { ok: false, reason: "refused" };
  const pledge = pledges.get(tokenUuid);
  if (pledges.delete(tokenUuid)) void saveStored();
  return settleOwned(actor, pledge, { take, items: Array.isArray(items) ? items.filter(id => typeof id === "string") : [], give, receive: pledge ? receive : [], creditors: Array.isArray(creditors) ? creditors.filter(name => typeof name === "string").map(name => name.slice(0, 80)).slice(0, CHALLENGE_ASK.maxStakeItems) : [] });
}
