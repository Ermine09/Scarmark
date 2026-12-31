/** Small localization helpers shared by the helper modules. */
import { isFemale } from "../rules/index.mjs";

/** The text of a full lang key; data makes it a format call. */
export const localize = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/**
 * A function that localizes keys under one prefix: `const T = localizer("SCARMARK.Inventory")`, then `T("busy")` or `T("split", { name, keep })` (data makes it a format call).
 *
 * @param {string} prefix lang key prefix without the trailing dot
 */
export const localizer = (prefix) => (key, data) => localize(`${prefix}.${key}`, data);

/** The key of a text about a character: the female key for a woman (when the text has one), the other key for anybody else. Both keys are written out where this is called, so the lang test sees them used. */
export const byGender = (actor, key, femaleKey) => (isFemale(actor) && game.i18n.has(femaleKey) ? femaleKey : key);

let collation = null;

/** A string comparison for the current language: case and accent insensitive, numbers in natural order. One is kept per language, so sorting a long list does not make one per comparison. */
export function collator() {
  const lang = globalThis.game?.i18n?.lang;
  if (!collation || collation.lang !== lang) collation = { lang, value: new Intl.Collator(lang, { sensitivity: "base", numeric: true }) };
  return collation.value;
}
