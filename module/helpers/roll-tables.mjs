/** The tables a "roll table" action can roll: the entries of the compendium "Scarmark Tables" and of a world compendium of the same name (the world entry wins on a name clash, helpers/packs.mjs). */
import { PACKS } from "../constants.mjs";
import { mergedEntries } from "./packs.mjs";

/** @returns {Promise<{uuid: string, name: string}[]>} the tables the user can see, sorted by name */
export async function listRollTables() {
  const entries = (await mergedEntries(PACKS.tables, "RollTable")).map(({ uuid, name }) => ({ uuid, name }));
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}
