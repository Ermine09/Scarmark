/**
 * The uses of an item (gear that is usable): `uses` is the number of uses ONE item has left, -1 means unlimited. What one use does to a stack, what a field of the sheet means, whether a use is spent. Pure. The Foundry side (the stack is split, Usable is unticked) is helpers/item-uses.mjs.
 */

/**
 * Whether an item has a limited number of uses: `uses` is the number of uses one item has left, -1 means unlimited.
 *
 * @param {{uses?: number}} system the item's system data
 */
export const isLimitedUse = (system) => Number(system?.uses) > 0;

/**
 * Read what was typed in the Uses left field of a gear item: the field shows ∞ for unlimited uses (stored as -1), so ∞, -1, "inf", "infinite", "unlimited" or an empty field mean unlimited, and a whole number of 0 or more is that many uses. Anything else is not a number of uses.
 *
 * @param {string|number|undefined} value the text of the field
 * @returns {number|null} the value to store (-1 = unlimited), or null when the text is not a number of uses
 */
export function parseUses(value) {
  const text = String(value ?? "").trim();
  if (text === "" || /^(∞|inf|infinite|unlimited)$/i.test(text)) return -1;
  const number = Number(text);
  return Number.isInteger(number) && number >= -1 ? number : null;
}

/** Whether the uses of an item are 0: nothing is left of it, the item is no longer usable (helpers/item-uses.mjs emptyOnZeroUses, helpers/actions/run.mjs useItem). */
export const hasNoUsesLeft = (system) => system?.uses === 0;

/**
 * Whether using an item spends one of its uses: the item has a limited number of uses, and either it has no "when used" actions (using it is all there is to it) or at least one of them did something. An action that was refused, or a dialog that was closed, leaves the uses as they are.
 *
 * @param {{uses?: number}} system the item's system data
 * @param {number} planned how many "when used" actions the item has
 * @param {number} done how many things they did (what runActions returns)
 */
export const spendsOnUse = (system, planned, done) => isLimitedUse(system) && (planned === 0 || done > 0);

/**
 * What one use does to the stack it came from. `uses` belongs to ONE item, `quantity` is how many such items there are. An item whose last use was spent is gone: a single one is deleted, one of a stack just leaves the stack (no empty copy is made).
 *   "none": unlimited uses, nothing changes.
 *   "decrement": a single item: its uses go down by one (`uses`).
 *   "split": a stack of several items: one of them is taken out of the stack with `uses` left, the others keep theirs (5 beers of 2 uses: 4 beers of 2 uses and 1 beer of 1 use).
 *   "shrink": the last use of one item of a stack of several: the stack has one less (5 beers of 1 use: 4 beers of 1 use).
 *   "remove": the last use of a single item: the item is deleted.
 *
 * @param {{quantity?: number, uses?: number}} stack the stored quantity and uses
 * @returns {{kind: "none"|"shrink"|"remove"}|{kind: "decrement"|"split", uses: number}}
 */
export function afterUse({ quantity, uses }) {
  const left = Number(uses);
  if (!(left > 0)) return { kind: "none" };
  const several = Number(quantity) > 1;
  if (left === 1) return { kind: several ? "shrink" : "remove" };
  return { kind: several ? "split" : "decrement", uses: left - 1 };
}
