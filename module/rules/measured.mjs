/** Measured items (docs/TAGS.md, "Measured amounts"): oil, wax, herbs ... are not counted but weighed. A measured item is a lump: quantity 1, its weight is the amount in kg and its value is the value of the whole lump. An old stack (several units of a weight each) is the same amount, quantity x weight. Pure: no Foundry globals. */
import { roundAmount } from "./tags.mjs";

/** The least amount that is still there (kg); less than this is used up. */
const MIN_AMOUNT = 0.0005;

/** A value (pfennigs) is always a whole number: what a calculation leaves over is rounded down (the small epsilon keeps 0.1 x 30 from falling to 2). */
export const wholeValue = (value) => Math.max(0, Math.floor(Number(value) + 1e-9) || 0);

/** What an item of the actor holds, as {amount (kg), value}: a stack of units counts as the whole of its units. */
export const lumpOf = ({ quantity, weight, value }) => ({ amount: roundAmount(Number(quantity) * Number(weight)), value: wholeValue(Number(quantity) * Number(value)) });

/**
 * What is left of an item after an amount is taken from it, as one lump; null when nothing is left. The value goes down in proportion.
 *
 * @param {{quantity: number, weight: number, value: number}} item
 * @param {number} taken kg taken out
 * @returns {{quantity: 1, weight: number, value: number}|null}
 */
export function afterTaking(item, taken) {
  const whole = lumpOf(item);
  const left = roundAmount(whole.amount - taken);
  if (left < MIN_AMOUNT || whole.amount <= 0) return null;
  return { quantity: 1, weight: left, value: wholeValue(whole.value * (left / whole.amount)) };
}

/** Several items of one kind put together as one lump: the amounts and the values add up. */
export function mergedLump(items) {
  const lumps = items.map(lumpOf);
  return { quantity: 1, weight: roundAmount(lumps.reduce((sum, lump) => sum + lump.amount, 0)), value: wholeValue(lumps.reduce((sum, lump) => sum + lump.value, 0)) };
}

/** A lump split in two: the half that stays and the half that is taken (the value in proportion). null for an amount too small to split. */
export function splitLump(item) {
  const whole = lumpOf(item);
  const taken = roundAmount(whole.amount / 2);
  const keep = roundAmount(whole.amount - taken);
  if (taken < MIN_AMOUNT || keep < MIN_AMOUNT) return null;
  const share = (part) => wholeValue(whole.value * (part / whole.amount));
  return { keep: { quantity: 1, weight: keep, value: share(keep) }, moved: { quantity: 1, weight: taken, value: share(taken) } };
}
