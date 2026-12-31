/**
 * Sorting a table of an actor sheet by one of its columns (a click on the header cell, sheets/table-sort.mjs). Pure: the keys come from the text a row shows, so a computed column (a level, an attack skill, a fill) sorts like a stored one.
 */
import { compareKeys } from "../rules/index.mjs";

/** The header cells that never sort: the notes and the icons. */
const NEVER_SORTED = new Set(["col-notes", "col-actions", "trait-notes"]);

/** Can a table be sorted by this header cell? It needs a label of its own, and it is not the notes column. */
export const isSortableColumn = (classNames, label) => Boolean(String(label ?? "").trim()) && ![...classNames].some(name => NEVER_SORTED.has(name));

/** The value a row is sorted by, from the text of its cell: a number (also with a unit: "1.5 kg"), infinity for the sign of an unbreakable thing, otherwise the text; null when the cell is empty. */
export function sortKey(text) {
  const value = String(text ?? "").trim();
  if (!value) return null;
  if (value === "∞") return Infinity;
  const number = /^(-?\d+(?:[.,]\d+)?)(?:\s*[^\d\s/]+)?$/.exec(value);
  return number ? Number(number[1].replace(",", ".")) : value;
}

/**
 * The order of rows by their keys: ascending, or descending. Equal keys keep the order the rows had, and a row with an empty cell is always last.
 *
 * @param {(number|string|null)[]} keys the key of each row, in the order shown
 * @param {boolean} descending
 * @returns {number[]} the indexes of the rows in the new order
 */
export function sortedOrder(keys, descending) {
  return keys.map((key, index) => ({ key, index })).sort((a, b) => {
    if (a.key === null || b.key === null) return (a.key === null) - (b.key === null) || a.index - b.index;
    return (descending ? -1 : 1) * (compareKeys(a.key, b.key) || 0) || a.index - b.index;
  }).map(entry => entry.index);
}
