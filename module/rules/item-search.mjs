/** The search of the Gear tab over everything a character owns, containers and what is in them included. Pure: no Foundry globals; items are read as plain data. */
import { foldAccents } from "./names.mjs";

/** The item types the search leaves out: body locations, library actions and regions are not things a character owns. */
const SEARCH_SKIPPED_TYPES = ["armorLocation", "action", "region"];

/** The most results the list shows. */
const SEARCH_LIMIT = 200;

/** The names of the containers an item is in, the outermost first (a pouch in a backpack: ["Backpack", "Pouch"] for what is in the pouch). A loop of containers ends where it closes. */
export function containerPath(item, byId) {
  const path = [];
  const seen = new Set([item.id]);
  let parent = byId.get(item.system?.container);
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id);
    path.unshift(parent.name);
    parent = byId.get(parent.system?.container);
  }
  return path;
}

/**
 * The items whose name or one of whose tags contains the text (every word of the text must be found), by name.
 *
 * @param {{id: string, name: string, type: string, img?: string, system?: {container?: string, tags?: string[]}}[]} items
 * @param {string} query what was typed
 * @returns {{id: string, name: string, type: string, img: string, path: string[]}[]} empty for an empty query
 */
export function searchItems(items, query) {
  const words = foldAccents(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const searched = items.filter(item => !SEARCH_SKIPPED_TYPES.includes(item.type));
  const byId = new Map(items.map(item => [item.id, item]));
  return searched
    .filter(item => {
      const haystack = [item.name, ...(item.system?.tags ?? [])].map(foldAccents).join(" ");
      return words.every(word => haystack.includes(word));
    })
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, SEARCH_LIMIT)
    .map(item => ({ id: item.id, name: item.name, type: item.type, img: item.img ?? "", path: containerPath(item, byId) }));
}
