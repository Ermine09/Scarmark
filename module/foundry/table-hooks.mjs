/** Hooks on roll tables: a button in the header of the table's sheet that opens the window of what is attached to its results (sheets/table-attachments.mjs), and the text of a result of a table of plain text edited in its row. */
import TableAttachmentsWindow from "../sheets/table-attachments.mjs";
import { resultText } from "../helpers/table-attachments.mjs";

/** getHeaderControlsApplicationV2: add the button to the sheet of a roll table, for a user who may edit it. */
export function addAttachmentsControl(app, controls) {
  const table = app?.document;
  if (table?.documentName !== "RollTable" || !table.isOwner) return;
  controls.push({
    icon: "fa-solid fa-link",
    label: "SCARMARK.TableAttach.open",
    action: "scarmarkTableAttachments",
    visible: true,
    onClick: () => new TableAttachmentsWindow(table).render({ force: true })
  });
}

/** renderRollTableSheet: in a table of plain text only, the text of every result is a field in its row (the cell with no control and no picture), saved as soon as it is changed, so the result sheet needs no opening. The text is the name of the result, or its description when that is where the text is. */
function editTextInline(app, element) {
  const { document: table } = app;
  if (!app.isEditMode || !table.isOwner || !table.results.every(result => result.type === CONST.TABLE_RESULT_TYPES.TEXT)) return;
  for (const row of element.querySelectorAll("tr[data-result-id]")) {
    const result = table.results.get(row.dataset.resultId);
    const cell = [...row.querySelectorAll("td")].find(td => !td.querySelector("input, button, select, img"));
    if (!result || !cell) continue;
    const field = Object.assign(document.createElement("input"), { type: "text", value: resultText(result) });
    field.addEventListener("change", () => result.update({ [result.name || !result.description ? "name" : "description"]: field.value }));
    cell.replaceChildren(field);
  }
}

/** Register the hooks (called when the module loads). */
export function registerTableHooks() {
  Hooks.on("getHeaderControlsApplicationV2", addAttachmentsControl);
  Hooks.on("renderRollTableSheet", editTextInline);
}
