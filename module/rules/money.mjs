/**
 * Paying with coins (the shop dialog). Money is counted in pfennigs, the smallest coin; a coin kind is `{ id, value, count }` (what one coin is worth in pfennigs, how many of it the payer has).
 *
 * The default payment spends the smallest coins first (all the pfennigs, then the groschen, ...) until the price is covered; a coin that was not needed in the end is put back, the biggest first, so the change stays as small as it can, and what is left over is given back in the change coins. The payer may choose their own coins instead (paymentWith).
 *
 * Pure: no Foundry globals.
 */

/** A count that cannot be negative or a fraction: anything else is 0 (a typed field, a payload value). */
export const wholeCount = (value) => Math.max(0, Math.trunc(Number(value) || 0));

/** The price in whole pfennigs: a fraction of a pfennig is paid as a whole one. */
export const priceInPfennigs = (price) => Math.max(0, Math.ceil(Number(price) || 0));

/** The usable coin kinds: a positive whole value and a count of at least one, the cheapest first. */
const usable = (coins) => coins
  .map(coin => ({ id: coin.id, value: Math.trunc(Number(coin.value)), count: Math.trunc(Number(coin.count)) }))
  .filter(coin => coin.value > 0 && coin.count > 0)
  .sort((a, b) => a.value - b.value);

/** What the payer has in all, in pfennigs. */
export const purseTotal = (coins) => usable(coins).reduce((sum, coin) => sum + coin.value * coin.count, 0);

/**
 * The change for an amount, given back in the largest of these coin values first.
 *
 * @param {number} amount pfennigs to give back
 * @param {number[]} values the values the change is made of (the cheapest of them should be 1, or part of the amount stays with the payer)
 * @returns {{value: number, count: number}[]}
 */
export function changeCoins(amount, values) {
  const out = [];
  let left = Math.max(0, Math.trunc(amount));
  for (const value of [...new Set(values.map(Math.trunc))].filter(v => v > 0).sort((a, b) => b - a)) {
    const count = Math.floor(left / value);
    if (count) out.push({ value, count });
    left -= count * value;
  }
  return out;
}

const result = (price, used, coins, changeValues) => {
  const paid = coins.reduce((sum, coin) => sum + coin.value * (used[coin.id] ?? 0), 0);
  const change = changeCoins(paid - price, changeValues);
  return { ok: true, price, paid, used, change, changeTotal: change.reduce((sum, coin) => sum + coin.value * coin.count, 0) };
};

/**
 * What the system picks for a price: the smallest coins first, then the surplus coins put back (the biggest first) and the change that goes with what is left over.
 *
 * @param {number} price in pfennigs (a fraction is rounded up)
 * @param {{id: string, value: number, count: number}[]} purse the coins the payer has
 * @param {number[]} changeValues the values the change is made of
 * @returns {{ok: boolean, price: number, paid: number, used: Object<string, number>, change: {value: number, count: number}[], changeTotal: number}} `ok` is false when the purse is too poor
 */
export function defaultPayment(price, purse, changeValues = [1]) {
  const wanted = priceInPfennigs(price);
  const coins = usable(purse);
  const total = coins.reduce((sum, coin) => sum + coin.value * coin.count, 0);
  if (total < wanted) return { ok: false, price: wanted, paid: 0, used: {}, change: [], changeTotal: 0, missing: wanted - total };
  const used = {};
  let paid = 0;
  for (const coin of coins) {
    if (paid >= wanted) break;
    const count = Math.min(coin.count, Math.ceil((wanted - paid) / coin.value));
    used[coin.id] = count;
    paid += count * coin.value;
  }
  // The last coins may have gone over the price: take back what is not needed, the biggest coins first.
  for (const coin of [...coins].reverse()) {
    const spare = Math.min(used[coin.id] ?? 0, Math.floor((paid - wanted) / coin.value));
    if (spare > 0) {
      used[coin.id] -= spare;
      paid -= spare * coin.value;
      if (!used[coin.id]) delete used[coin.id];
    }
  }
  return result(wanted, used, coins, changeValues);
}

/**
 * Paying with the coins the payer chose: how much it comes to, whether it is enough and the change. Counts above what the payer has are cut down to it.
 *
 * @param {number} price in pfennigs
 * @param {{id: string, value: number, count: number}[]} purse the coins the payer has
 * @param {Object<string, number>} chosen coins by kind id
 * @param {number[]} changeValues the values the change is made of
 */
export function paymentWith(price, purse, chosen, changeValues = [1]) {
  const wanted = priceInPfennigs(price);
  const coins = usable(purse);
  const used = Object.fromEntries(coins.map(coin => [coin.id, Math.max(0, Math.min(coin.count, wholeCount(chosen[coin.id])))]).filter(([, n]) => n > 0));
  const paid = coins.reduce((sum, coin) => sum + coin.value * (used[coin.id] ?? 0), 0);
  if (paid < wanted) return { ok: false, price: wanted, paid, used, change: [], changeTotal: 0, missing: wanted - paid };
  return result(wanted, used, coins, changeValues);
}

/**
 * The coins of a character as the shop shows them: one pile per coin value, however many stacks of that coin the character has (1 pfennig in a pocket, 12 in a purse, 10 in a purse in a bag: 23 pfennigs). A pile is a coin kind for the payment functions above (its `id` is its value) and keeps its stacks, the ones nearest the body first.
 *
 * @param {{id: string, value: number, count: number, depth?: number, name?: string, img?: string}[]} stacks every coin stack; `depth` is 0 on the person, 1 in a container, 2 in a container in a container
 * @returns {{id: string, value: number, count: number, name?: string, img?: string, stacks: {id: string, count: number, depth: number}[]}[]} the piles, the cheapest coin first
 */
export function coinPiles(stacks) {
  const piles = new Map();
  for (const stack of stacks) {
    const value = Math.trunc(Number(stack.value));
    const count = Math.trunc(Number(stack.count));
    if (!(value > 0) || !(count > 0)) continue;
    const pile = piles.get(value) ?? { id: String(value), value, count: 0, name: stack.name, img: stack.img, stacks: [] };
    pile.count += count;
    pile.stacks.push({ id: stack.id, count, depth: Math.trunc(Number(stack.depth)) || 0 });
    piles.set(value, pile);
  }
  for (const pile of piles.values()) {
    pile.stacks.sort((a, b) => a.depth - b.depth);
    const first = pile.stacks[0];
    const nearest = stacks.find(stack => stack.id === first.id);
    pile.name = nearest?.name ?? pile.name;
    pile.img = nearest?.img ?? pile.img;
  }
  return [...piles.values()].sort((a, b) => a.value - b.value);
}

/**
 * Which stacks of a pile give `count` coins: the ones on the person first, then those in a container, then those in a nested one. Asking for more than the pile holds takes all of it.
 *
 * @param {{stacks: {id: string, count: number, depth: number}[]}} pile
 * @param {number} count
 * @returns {{id: string, count: number}[]} what is taken from each stack that gives something
 */
export function spreadCoins(pile, count) {
  let left = wholeCount(count);
  const taken = [];
  for (const stack of [...pile.stacks].sort((a, b) => a.depth - b.depth)) {
    if (left <= 0) break;
    const part = Math.min(stack.count, left);
    taken.push({ id: stack.id, count: part });
    left -= part;
  }
  return taken;
}
