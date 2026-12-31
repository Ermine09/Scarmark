/** The search of the Gear tab: what is typed finds every item the character owns (containers and what is in them too) in a scrollable list under the box; a click goes to the tab and the row of the item. */
import { searchItems } from "../rules/index.mjs";
import { esc, escAttr } from "../helpers/escape.mjs";
import { localizer } from "../helpers/i18n.mjs";

const HIT_CLASS = "search-hit";
const HIT_MS = 2500;

/** The tabs an inventory item is looked for in first (an armor piece is on the Armor tab too). */
const PREFERRED_TABS = ["gear", "containers"];

const T = localizer("SCARMARK.Gear");

/** The row of an item on the sheet and the tab it is on; null when no tab shows it. */
function rowOf(sheet, id) {
  const rows = [...sheet.element.querySelectorAll("[data-item-id]")].filter(row => row.dataset.itemId === id && row.closest(".tab[data-tab]"));
  const rank = (row) => { const at = PREFERRED_TABS.indexOf(row.closest(".tab[data-tab]").dataset.tab); return at < 0 ? PREFERRED_TABS.length : at; };
  return rows.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Go to the tab that shows the item and mark its row for a moment; an item no tab shows (a formula) opens its own sheet. */
function revealItem(sheet, id) {
  const row = rowOf(sheet, id);
  if (!row) return void sheet.document.items.get(id)?.sheet?.render(true);
  sheet.changeTab(row.closest(".tab[data-tab]").dataset.tab, "primary");
  // changeTab starts the keeper that puts the old scroll position of the tab back for a moment; it would undo the scroll below
  sheet._scroll?.cancelRestore();
  requestAnimationFrame(() => {
    row.scrollIntoView({ block: "center" });
    row.classList.add(HIT_CLASS);
    setTimeout(() => row.classList.remove(HIT_CLASS), HIT_MS);
  });
}

/** The list of results as HTML: a row per item with its picture, name, type and the containers it is in. */
function resultsHtml(results) {
  if (!results.length) return `<p class="gear-search-none">${esc(T("searchNone"))}</p>`;
  return results.map(result => {
    const where = [game.i18n.localize(`TYPES.Item.${result.type}`), ...result.path].join(" > ");
    return `<div class="gear-search-result" role="button" tabindex="0" data-result-id="${escAttr(result.id)}"><img src="${escAttr(result.img)}" alt="" /><div class="text"><span class="name">${esc(result.name)}</span><span class="where">${esc(where)}</span></div></div>`;
  }).join("");
}

/**
 * Wire the search box of a sheet.
 *
 * @param {ApplicationV2} sheet an actor sheet
 * @param {HTMLInputElement} input the box
 */
export function wireGearSearch(sheet, input) {
  const panel = sheet.element.querySelector("[data-gear-results]");
  if (!panel) return;
  const close = () => { panel.hidden = true; panel.replaceChildren(); };
  const owned = () => Array.from(sheet.document.items, item => ({ id: item.id, name: item.name, type: item.type, img: item.img, system: { container: item.system.container, tags: item.system.tags } }));
  input.addEventListener("input", () => {
    if (!input.value.trim()) return close();
    panel.innerHTML = resultsHtml(searchItems(owned(), input.value));
    panel.hidden = false;
  });
  input.addEventListener("keydown", event => { if (event.key === "Escape") { close(); input.blur(); } });
  const choose = (event) => {
    const id = event.target.closest("[data-result-id]")?.dataset.resultId;
    if (!id) return;
    close();
    input.value = "";
    revealItem(sheet, id);
  };
  panel.addEventListener("click", choose);
  panel.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(event); } });
  // The sheet element outlives a redraw: drop the listener of the box drawn before.
  sheet._searchOutside?.abort();
  sheet._searchOutside = new AbortController();
  sheet.element.addEventListener("pointerdown", event => { if (!event.target.closest(".gear-filter")) close(); }, { signal: sheet._searchOutside.signal });
}
