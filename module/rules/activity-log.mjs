/** What a line of the activity log (foundry/activity-log.mjs) says about a change and a chat card. Pure: no Foundry globals. */
import { ACTIVITY_LIMITS, ACTIVITY_SKIPPED_KEYS } from "../config/index.mjs";
import { stripHtml } from "./html.mjs";

const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** A value as short text: strings in quotes, objects as JSON, everything cut to the limit; undefined is "-". */
export function shortValue(value, max = ACTIVITY_LIMITS.value) {
  if (value === undefined) return "-";
  if (typeof value === "string") return cut(JSON.stringify(value), max);
  try {
    return cut(JSON.stringify(value) ?? String(value), max);
  } catch {
    return cut(String(value), max);
  }
}

/** Whether a changed key is bookkeeping (_stats, sort, _id) and not worth a line. */
export const isSkippedKey = (key) => ACTIVITY_SKIPPED_KEYS.some(skipped => key === skipped || key.startsWith(`${skipped}.`));

/**
 * The lines of a change: "key: old -> new" for each changed key (the old value is only known on the client that made the change, else "key -> new"), bookkeeping left out, at most the limit of lines and a last line saying how many more there were.
 *
 * @param {Record<string, unknown>} flat the changes with flat keys ("system.quantity": 2)
 * @param {Record<string, unknown>} [before] the old values by the same keys
 * @returns {string[]}
 */
export function changeLines(flat, before = {}) {
  const keys = Object.keys(flat ?? {}).filter(key => !isSkippedKey(key));
  const lines = keys.slice(0, ACTIVITY_LIMITS.changes).map(key => (key in before ? `${key}: ${shortValue(before[key])} -> ${shortValue(flat[key])}` : `${key} -> ${shortValue(flat[key])}`));
  if (keys.length > ACTIVITY_LIMITS.changes) lines.push(`... +${keys.length - ACTIVITY_LIMITS.changes}`);
  return lines;
}

/** The text of a chat card without its tags, on one line and cut to the limit. */
export function plainText(html, max = ACTIVITY_LIMITS.text) {
  return cut(stripHtml(html), max);
}
