/** The "roll table" actions: roll once on a table of the compendium of tables. The result goes into the card of the run ("Wild Magic: Your hair turns blue."), with the dice of the draw, so a run is one chat message. */
import { ACTION_RESULTS } from "../../config/index.mjs";
import { isTableAction } from "../../rules/index.mjs";
import { listRollTables } from "../roll-tables.mjs";
import { addCard, forEachAction, refuse, DONE } from "./shared.mjs";

/** The text of a drawn table result: its name, or its text or description without HTML (the fields differ between Foundry versions). */
const resultText = (result) => String(result?.name || result?.text || result?.description || "").replace(/<[^>]*>/g, "").trim();
import { resolveEntry } from "./entries.mjs";

/**
 * Roll the table actions of `item` that fire on `trigger`: one draw each. A table that is gone (and not found again by the name the item remembers), or that is not a table, is reported to the user.
 *
 * @param {object} context the run: { item, trigger, run }
 * @returns {Promise<number>} how many tables were rolled
 */
export const runTableActions = (context) => forEachAction(context, isTableAction, (action) => tableAction(context, action));

/** One roll-table action: draw once, without Foundry's own card, and put the result into the card of the run. */
export async function tableAction({ item, run }, action) {
  const table = await resolveEntry(item, action, action.rollTable, listRollTables);
  if (!table || table.documentName !== "RollTable") return refuse("SCARMARK.Action.tableMissing", { item: item.name });
  const { roll, results = [] } = (await table.draw({ displayChat: false })) ?? {};
  if (roll) run.rolls.push(roll);
  addCard(run, ACTION_RESULTS.table, { table: table.name, result: results.map(resultText).filter(Boolean).join(", ") || "-" });
  return DONE;
}
