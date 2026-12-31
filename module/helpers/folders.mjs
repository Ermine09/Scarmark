/** World folders the system keeps its documents in (piles, traps, forms, shops, calendar events, game macros). */
import { nameKey } from "../rules/names.mjs";

/**
 * The world folder of this type and name (compared as nameKey: case, spaces and dashes do not matter), made when there is none.
 *
 * @param {string} type the document type of the folder ("Actor", "Macro", "JournalEntry")
 * @param {string} name
 * @param {{ topLevel?: boolean }} [options] topLevel: only a folder that is not inside another one counts
 * @returns {Promise<Folder>|Folder}
 */
export function ensureFolder(type, name, { topLevel = false } = {}) {
  return findFolder(type, name, { topLevel }) ?? foundry.documents.Folder.implementation.create({ name, type });
}

/** The world folder of this type and name (nameKey), or undefined; topLevel as in ensureFolder. */
export function findFolder(type, name, { topLevel = false } = {}) {
  const wanted = nameKey(name);
  return game.folders.find(folder => folder.type === type && (!topLevel || !folder.folder) && nameKey(folder.name) === wanted);
}
