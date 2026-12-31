/**
 * The view of an actor sheet: each part of it takes a small form when it stops fitting next to the rest, and the full form again when there is room (css/base/mobile.css has the small forms, each under a class of the sheet's root; the computer's sheet is the one with none of them). The window is watched, and after every render and change of tab the parts of the open tab are measured: with its small forms taken off the part is looked at, and if it overflows, its first small form is put on, and the next if it still does not fit (rules/view-mode.mjs stageOf). A part is measured only in its own tab (the others have no size), and keeps what it was until that tab is open again. The client setting can fix the view: "computer" takes every small form off, "mobile" puts every one on.
 *
 *   header      the stats go under the name                       (the header does not fit its row)
 *   tabs        1 icons instead of the names of the tabs, 2 a menu button instead of the tabs   (the tabs do not stay in one row)
 *   traits      physical above psyche                             (a title takes two lines)
 *   skills      1 the Notes go (the tooltip of the row has them), 2 the numbers go too   (the name of a skill gets short)
 *   lists       every list of rows (gear, containers, weapons, missiles, wounds, invocations, psionic talents, armor): 1 the Notes go (the armor list: Kryje), 2 the impact columns of the weapons, the reaches of the missiles, the weight, 3 the durability, the class and the layer, then the rest: a row is the name and its icons and the tooltip shows the rest   (a row does not fit)
 *   effects     the name and the icons only; the tooltip shows the rest   (the name of an effect gets short)
 *   armor       the figure only; a tap shows the table of the part   (the boxes of the locations do not fit)
 */
import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { FIT_LIMITS } from "../config/index.mjs";
import { viewKind, stageOf } from "../rules/index.mjs";
import { wireTabMenu, linksOf } from "./tab-menu.mjs";

/** The width the parts of the sheet have: the content of the window less its padding. A part wider than this makes the window scroll sideways (a fieldset, as the boxes of the Combat tab are, grows to fit its content instead of shrinking). */
function roomOf(root) {
  const content = root.querySelector(".window-content") ?? root;
  const style = getComputedStyle(content);
  return content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

/** Whether an element, or what it holds, is wider than `room` (a few pixels of rounding are not an overflow). */
const tooWide = (element, room) => !!element && element.scrollWidth > room + 3;
/** Whether the text of an element is on more than one line. */
function wraps(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1;
}
/** A pair outside the Gear tab is left out of the measuring: its lists scroll sideways in their half (css/actor/gear.css), so they must not fold the columns of the whole sheet. */
const inScrollingPair = (element) => !!element.closest(".tab:not(.gear, .containers) .sm-layout-pair");
const some = (root, selector, test) => [...root.querySelectorAll(selector)].some(element => !inScrollingPair(element) && test(element));

/** Whether the figure of the Armor tab stands in one of two columns: it then takes its compact form, however wide the window is. A pair stacked in a narrow tab is not two columns. */
function dollInPair(tab) {
  const row = tab.querySelector(".armor-doll")?.closest(".sm-layout-pair");
  return !!row && getComputedStyle(row).display === "grid";
}

/** The parts: the classes of their stages (in order), the tabs they are in (null: on every tab), and whether the part fits as it is now (`tab` is the open tab, where the part of a tab is looked for; `root` the sheet; `room` the width the parts have; `stage` the form that is being tried, 0 the full one). */
const PARTS = [
  { id: "header", tabs: null, classes: ["sm-fit-header"], fits: (tab, root, room) => headerFits(root, room) },
  { id: "tabs", tabs: null, classes: ["sm-fit-tab-icons", "sm-fit-tabs"], fits: (tab, root) => !tabsOverflow(root.querySelector("nav.tabs")) },
  { id: "traits", tabs: ["profile"], classes: ["sm-fit-traits"], fits: (tab, root, room) => !some(tab, ".traits-header h3", wraps) && !tooWide(tab.querySelector(".traits-row"), room) },
  { id: "skills", tabs: ["skills", "combat", "esoterics"], classes: ["sm-fit-skills-notes", "sm-fit-skills-cols"], fits: (tab) => !some(tab, ".skill-entry .skill-name", name => name.clientWidth < FIT_LIMITS.skillName) },
  { id: "lists", tabs: ["gear", "containers", "combat", "esoterics", "armor"], classes: ["sm-fit-fold-1", "sm-fit-fold-2", "sm-fit-fold-3", "sm-fit-gear"], fits: (tab, root, room, stage) => !some(tab, ".gear-entry", entry => tooWide(entry, room)) && (stage > 0 || !some(tab, ".gear-section-header :is(.col-notes, .col-places)", notes => notes.clientWidth < FIT_LIMITS.notes)) },
  { id: "effects", tabs: ["effects"], classes: ["sm-fit-effects"], fits: (tab) => !some(tab, ".effect-entry .effect-name", name => name.clientWidth < FIT_LIMITS.skillName) },
  { id: "armor", tabs: ["armor"], classes: ["sm-fit-armor"], fits: (tab, root, room) => !dollInPair(tab) && !some(tab, ".armor-box-head, .armor-doll", element => tooWide(element, room)) }
];
const ALL_CLASSES = PARTS.flatMap(part => part.classes);

/** Whether the header has room for the portrait, the name and the species with the stats beside them: nothing is wider than the window, the name (the field) is not cut, and the block of the name keeps a width a name and its buttons can live in. */
function headerFits(root, room) {
  const header = root.querySelector(".sheet-header");
  const main = root.querySelector(".header-main");
  const stats = root.querySelector(".header-stats");
  if (!header || !main) return true;
  const name = main.querySelector(".name-input");
  const crowded = stats && stats.getBoundingClientRect().left < main.getBoundingClientRect().right - 1;
  return !tooWide(header, room) && main.clientWidth >= FIT_LIMITS.headerMain && !(name && name.scrollWidth > name.clientWidth + 1) && !crowded;
}

/** Whether the tabs need more room than their navigation has (measured in one row of tabs at their natural width). */
function tabsOverflow(nav) {
  if (!nav || linksOf(nav).length < 2) return false;
  nav.classList.add("sm-measuring");
  const [width, needed] = [nav.clientWidth, nav.scrollWidth];
  nav.classList.remove("sm-measuring");
  return width > 0 && needed > width + 1;
}

/** Give each cell of the weight summary of the Gear tab the heading of its column (the list form shows "heading: value"). */
function labelSummary(root) {
  const table = root.querySelector(".tab.gear .gear-summary-table");
  if (!table) return;
  const headings = [...table.querySelectorAll("thead th")].map(th => th.textContent.replace(/\s+/g, " ").trim());
  for (const row of table.tBodies[0]?.rows ?? []) [...row.cells].forEach((cell, index) => { if (headings[index]) cell.dataset.label = headings[index]; });
}

/** Put the stages on the root, by the setting or by measuring the parts of the open tab. */
function applyStages(sheet) {
  const root = sheet.element;
  const kind = viewKind(game.settings.get(SYSTEM_ID, SETTINGS.viewMode));
  if (kind === "all") return root.classList.add(...ALL_CLASSES);
  root.classList.remove(...(kind === "none" ? ALL_CLASSES : []));
  if (kind === "none" || !root.clientWidth) return;
  const tabElement = root.querySelector(".tab.active");
  const tab = tabElement?.dataset.tab;
  const room = roomOf(root);
  const measured = PARTS.filter(part => !part.tabs || (tabElement && part.tabs.includes(tab)));
  // All the small forms of the measured parts come off first, so each part is looked at in its full form (parts in other tabs keep theirs).
  root.classList.remove(...measured.flatMap(part => part.classes));
  for (const part of measured) {
    const stage = stageOf(part.classes.length, (index) => {
      if (index > 0) root.classList.add(part.classes[index - 1]);
      return part.fits(tabElement, root, room, index);
    });
    // stageOf leaves the classes of the stages it tried on; the ones past the stage it settled on come off.
    part.classes.forEach((name, index) => root.classList.toggle(name, index < stage));
  }
}

/** Fit the sheet: its parts take the form that fits, and what depends on the forms is set (the menu button, the "i" of the rows, the tap on the figure). */
export function fitSheet(sheet) {
  const root = sheet.element;
  if (!root?.isConnected) return;
  applyStages(sheet);
  wireTabMenu(sheet, root.classList.contains("sm-fit-tabs"), root.classList.contains("sm-fit-tab-icons"));
  labelSummary(root);
  sheet._armorDoll?.setPick(root.classList.contains("sm-fit-armor"));
}

/** Call after every render of a sheet: it fits it, and (once per window) starts watching the width of the window. */
export function wireAdaptiveView(sheet) {
  fitSheet(sheet);
  // Once more when the window has settled (pictures, fonts and the layout of a window that has just opened): the first measure may have been of a sheet not yet its size.
  requestAnimationFrame(() => fitSheet(sheet));
  document.fonts?.ready.then(() => fitSheet(sheet));
  if (sheet._fitObserver || !sheet.element) return;
  const content = sheet.element.querySelector(".window-content") ?? sheet.element;
  let width = content.clientWidth;
  let frame = 0;
  sheet._fitObserver = new ResizeObserver(() => {
    if (content.clientWidth === width) return;
    width = content.clientWidth;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => fitSheet(sheet));
  });
  sheet._fitObserver.observe(content);
}

/** Stop watching (the window closes). */
export function unwireAdaptiveView(sheet) {
  sheet._fitObserver?.disconnect();
  sheet._fitObserver = null;
}

/** Fit every open actor sheet (the setting changed). */
export function fitAllSheets() {
  for (const app of foundry.applications.instances.values()) {
    if (app.element?.classList.contains("actor") && app.element.classList.contains("scarmark")) fitSheet(app);
  }
}
