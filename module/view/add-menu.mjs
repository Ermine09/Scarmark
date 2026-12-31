/** Pure helpers of the Add menus (sheets/effect-menu.mjs openAddMenu): the text search and the test of which compendium entries a given Add button offers. */
import { foldAccents } from "../rules/index.mjs";

/** A text made comparable for the search: no accents, lower case, single spaces ("Cesta" finds "cesta" and "Čeština" is found by "cest"). */
export const searchKey = (text) => foldAccents(text).replace(/\s+/g, " ").trim();

/**
 * The groups of an Add menu that match a search: only the entries whose name contains every word of the query, and no empty group. An empty query keeps everything. Pure: returns new groups.
 *
 * @param {{label: string, entries: {name: string}[]}[]} groups
 * @param {string} query what the user typed
 */
export function filterGroups(groups, query) {
  const words = searchKey(query).split(" ").filter(Boolean);
  if (!words.length) return groups;
  return groups
    .map(group => ({ ...group, entries: group.entries.filter(entry => { const name = searchKey(entry.name); return words.every(word => name.includes(word)); }) }))
    .filter(group => group.entries.length);
}

/**
 * Whether a compendium index entry is something an Add button offers. Compendiums mix kinds of items (the racial traits hold weapons too), so the item type decides, not the pack.
 *
 * @param {{type?: string, system?: {category?: string, rune?: boolean}}} entry an index entry (fields type, system.category, system.rune)
 * @param {object} spec what the button adds
 * @param {string} [spec.type] the item type
 * @param {string} [spec.category] the category of a skill or a trait (the section of the sheet the button is in)
 * @param {boolean} [spec.rune] true: only runes, false: no runes (gear)
 * @param {boolean} [spec.consumable] true: only consumables (gear)
 */
export function itemEntryMatches(entry, { type, category, rune, consumable } = {}) {
  if (type !== undefined && entry.type !== type) return false;
  if (category !== undefined && entry.system?.category !== category) return false;
  if (rune !== undefined && Boolean(entry.system?.rune) !== rune) return false;
  if (consumable !== undefined && Boolean(entry.system?.consumable) !== consumable) return false;
  return true;
}
