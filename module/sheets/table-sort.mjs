/**
 * Sorting the tables of an actor sheet: a click on a column header orders that table by the column, a second click turns the order round. Only the table is changed, and only on the screen: nothing is saved to the items, so the same weapon sorted in the Combat tab stays where it was in the Gear tab. The choice is kept by the sheet and put back every time the table is drawn again.
 */
import { isSortableColumn, sortKey, sortedOrder } from "../view/table-sort.mjs";

const TABLES = ".gear-section, .skills-category";
const HEADERS = ":scope > .gear-section-header, :scope > .skills-category-header";
const ROWS = ".gear-entry, .skill-entry";

/** The text a cell shows: the value of its field, else its text. */
const cellText = (cell) => {
  const field = cell?.matches("input, select") ? cell : cell?.querySelector("input, select");
  return field ? field.value : cell?.textContent ?? "";
};

/** The rows of a list as units: a row with the rows nested under it (the Containers section) moves as one. */
function unitsOf(list) {
  const units = [];
  for (const row of list.querySelectorAll(`:scope > :is(${ROWS})`)) {
    if (row.classList.contains("gear-nested") && units.length) units.at(-1).push(row);
    else units.push([row]);
  }
  return units;
}

/** Put the rows of one table in the order of a column. */
function applySort(list, { index, descending }) {
  const units = unitsOf(list);
  const order = sortedOrder(units.map(unit => sortKey(cellText(unit[0].children[index]))), descending);
  list.append(...order.flatMap(i => units[i]));
}

/**
 * Wire the header cells of the tables under `root`, and put back the order the sheet remembers for them.
 *
 * @param {ApplicationV2} sheet the actor sheet; it keeps the choices in `sheet.tableSorts` (table -> {index, descending})
 * @param {HTMLElement} root the sheet, or a part of it that was drawn again
 */
export function wireTableSort(sheet, root) {
  const choices = (sheet.tableSorts ??= new Map());
  for (const table of root.querySelectorAll(TABLES)) {
    const header = table.querySelector(HEADERS);
    const list = table.querySelector(":scope > ol");
    if (!header || !list) continue;
    const id = `${table.closest("[data-tab]")?.dataset.tab}|${table.className}|${header.firstElementChild?.textContent.trim()}`;
    [...header.children].forEach((cell, index) => {
      if (!isSortableColumn(cell.classList, cell.textContent)) return;
      cell.title ||= game.i18n.localize("SCARMARK.Gear.sortHint");
      cell.classList.add("sm-sortable");
      cell.addEventListener("click", (event) => {
        if (event.target.closest("a, button, input")) return;
        const before = choices.get(id);
        const choice = { index, descending: before?.index === index && !before.descending };
        choices.set(id, choice);
        applySort(list, choice);
      });
    });
    if (choices.has(id)) applySort(list, choices.get(id));
  }
}
