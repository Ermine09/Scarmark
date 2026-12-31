/** One name, one library effect: the effects of every effect compendium (system and world) have names no other one has, so syncing the copies by name and loading an effect by its name are safe. Pure; the compendiums are read by helpers/effect-names.mjs. */
import { nameKey } from "./names.mjs";

/**
 * The library entries with this name (case and spacing ignored), leaving out the one `except` names.
 *
 * @param {{uuid: string, name: string}[]} entries the entries of every effect compendium
 * @param {string} name
 * @param {string} [except] the uuid of the entry that is being renamed or saved again
 */
export const entriesNamed = (entries, name, except = "") => entries.filter(entry => entry.uuid !== except && nameKey(entry.name) === nameKey(name));


/**
 * The first free name for a new library effect: `base`, else `base 2`, `base 3` ... (names are unique across the library).
 *
 * @param {string} base
 * @param {(name: string) => boolean} isTaken whether a library effect has this name
 */
export function freeName(base, isTaken) {
  let name = base;
  for (let n = 2; isTaken(name); n++) name = `${base} ${n}`;
  return name;
}
