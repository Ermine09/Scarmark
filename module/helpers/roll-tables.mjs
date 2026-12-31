/** The tables a "roll table" action can roll: the entries of the compendium "Scarmark Tables" and of a world compendium of the same name (the world entry wins on a name clash, helpers/packs.mjs). */
import { PACKS } from "../constants.mjs";
import { listEntries } from "./packs.mjs";

/** @returns {Promise<{uuid: string, name: string, img: string}[]>} the tables the user can see, sorted by name */
export const listRollTables = () => listEntries(PACKS.tables, "RollTable");
