/** Display formatting for numbers on the sheets, and the roll-down options the view models share. Pure. */

/**
 * A number as shown on a sheet: at most 3 decimals, no trailing zeros ("2.5", "0.125", "4"), and "-" for a missing or non-numeric value.
 *
 * @param {*} value
 * @returns {string}
 */
export function formatNumber(value) {
  const missing = value == null || (typeof value === "string" && value.trim() === "");
  const n = missing ? NaN : Number(value);
  return Number.isFinite(n) ? String(Number(n.toFixed(3))) : "-";
}

/**
 * Durability as the Gear tab and the tooltip show it: "5/10" (current over original), "5/-" when the original is not set (0 or less).
 *
 * @param {number} quality current durability
 * @param {number} [original] the durability the piece started with
 */
export function durabilityText(quality, original) {
  return `${formatNumber(quality)}/${original > 0 ? formatNumber(original) : "-"}`;
}

/** One option of a roll-down: its value, its label, and whether it is the one chosen. */
export const option = (value, label, current) => ({ value, label, selected: value === current });

/** The roll-down options of a table of config (`{ key: { label } }`), the current one selected; `t` turns a label key into text. */
export const optionsOf = (table, current, t) => Object.entries(table).map(([value, { label }]) => option(value, t(label), current));
