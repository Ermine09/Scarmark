/** The "roll table" actions: roll once on a table of the compendium of tables. The result goes into the card of the run ("Wild Magic: Your hair turns blue."), with the dice of the draw, so a run is one chat message. The effects and actions attached to the drawn result (helpers/table-attachments.mjs) are then put on the one who rolls, in the same card. */
import { ACTION_RESULTS, ACTION_TRIGGER_USED } from "../../config/index.mjs";
import { listRollTables } from "../roll-tables.mjs";
import { resultText, attachedRunActions, attachedDocument } from "../table-attachments.mjs";
import { addCard, refuse, DONE } from "./shared.mjs";
import { resolveEntry } from "./entries.mjs";

/** One roll-table action: draw once, without Foundry's own card, and put the result into the card of the run. A table that is gone (and not found again by the name the item remembers), or that is not a table, is reported to the user. */
export async function tableAction({ item, run, runNested }, action) {
  const table = await resolveEntry(item, action, action.rollTable, listRollTables);
  if (!table || table.documentName !== "RollTable") return refuse("SCARMARK.Action.tableMissing", { item: item.name });
  const { roll, results = [] } = (await table.draw({ displayChat: false })) ?? {};
  if (roll) run.rolls.push(roll);
  addCard(run, ACTION_RESULTS.table, { table: table.name, result: results.map(resultText).filter(Boolean).join(", ") || "-" });
  // What is attached to the drawn results: one nested run, as the one who rolls (a table rolled from inside such a run attaches nothing further).
  const attached = runNested ? await attachedRunActions(results) : [];
  if (attached.length) await runNested(attachedDocument(item, table.name, attached), ACTION_TRIGGER_USED);
  return DONE;
}
