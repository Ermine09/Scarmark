/** The action compendium: the entries (items of type "action") of the system pack and of a world compendium named "actions", and copying the actions of one into a document. */
import { PACKS } from "../constants.mjs";
import { ACTION_ENTRY_TYPE } from "../config/index.mjs";
import { actionsFromEntry } from "../rules/index.mjs";
import { listEntries } from "./packs.mjs";

/** The entries of the action compendium, sorted by name: [{ uuid, name, img }]. A world compendium named "actions" adds to the system one and wins on a name clash (helpers/packs.mjs). */
export const listActionLibrary = () => listEntries(PACKS.actions, "Item");

/**
 * The action entry a uuid names, with its stored actions (a copy), or null when it names nothing of the kind.
 *
 * @param {string} uuid
 * @param {(uuid: string) => Promise<object|null>} [read] how the document is read (default fromUuid; the sync passes a reader that logs a broken compendium)
 * @returns {Promise<{name: string, actions: object[]}|null>}
 */
export async function readActionEntry(uuid, read = fromUuid) {
  const entry = await read(uuid);
  if (!entry || entry.type !== ACTION_ENTRY_TYPE) return null;
  return { name: entry.name, actions: structuredClone(entry._source?.system?.actions ?? entry.system.actions ?? []) };
}

/** The actions of an entry as new actions (fresh ids, see actionsFromEntry), or null when the uuid no longer resolves to an action entry. */
export async function copyLibraryActions(uuid) {
  const entry = await readActionEntry(uuid);
  return entry && actionsFromEntry(entry.actions, entry.name, () => foundry.utils.randomID(), uuid);
}
