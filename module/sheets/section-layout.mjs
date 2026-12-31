/**
 * The Gear tab, laid out by the player: a click on the arrow before a category name folds it, and the name itself is the handle that drags the category. The tab is bands (view/section-layout.mjs): a category over the whole width, or two stacks side by side, each a column of categories (B tall on the left, A over C on the right). Only the categories in a pair of stacks show the compact rows (css/actor/gear.css: the name, the quantity, the weight and its Add link). A drag shows a dashed box where the category would go (view/section-layout.mjs dropPlace). The choice is the player's own, kept for each character in the user flag `gearLayout`, so it is put back on every sheet render and in every browser. The Containers section is a category like the others.
 */
import { FLAGS, SYSTEM_ID } from "../constants.mjs";
import { fitSheet } from "./adaptive-view.mjs";
import { readLayout, writeLayout, arrangeBands, toggleFolded, dropOnSection, dropOnBand, dropPlace } from "../view/section-layout.mjs";

const SECTIONS = "[data-layout-section]";
const HEADER = ":scope > :is(.gear-section-header, legend, .skills-category-header, .esoteric-section-title, h3, .container-head)";
/** The other tabs that take the same layout: the blocks of each that are its categories (direct children of the tab). */
const BLOCKS = {
  skills: ".skills-category",
  combat: ".combat-section, .gear-section, .skills-category",
  armor: ".combat-section",
  esoterics: ".esoteric-section",
  effects: ".effects-category",
  containers: ".container-block"
};
const TABS = `.tab:is(.gear, .${Object.keys(BLOCKS).join(", .")})`;
const DRAG_TYPE = "application/x-scarmark-gear-section";
const containers = "containers";

let writing = Promise.resolve();

/** Put `change(layout)` into the stored layout of an actor; the writes go one after the other so a quick second one starts from the first. */
function saveLayout(actorId, change) {
  writing = writing
    .then(() => {
      const raw = game.user.getFlag(SYSTEM_ID, FLAGS.gearLayout);
      return game.user.setFlag(SYSTEM_ID, FLAGS.gearLayout, writeLayout(raw, actorId, change(readLayout(raw, actorId))));
    })
    .catch(error => console.error("Scarmark | the Gear tab layout could not be saved", error));
  return writing;
}

const idOf = (section) => section.dataset.layoutSection;
const isEmpty = (section) => section.closest(".tab").dataset.tab === "gear" && idOf(section) !== containers && !section.querySelector(":scope > .gear-list > .gear-entry");

/** The part of a block header that is grabbed to move the block. */
const handleOf = (header) => (header.matches("legend") ? header : header.querySelector(":scope > :is(.col-name, .col-title, span:first-child)") ?? header);

/** Name the blocks of a tab other than Gear: a container by its item, any other block by the key its template gives it (the same in every language). */
function tagBlocks(tab) {
  const blocks = BLOCKS[tab.dataset.tab];
  if (!blocks) return;
  for (const block of tab.querySelectorAll(`:scope > :is(${blocks})`)) {
    const header = block.querySelector(HEADER);
    const key = block.dataset.itemId || block.dataset.layoutKey;
    if (header && key) block.dataset.layoutSection = key;
  }
}

/** The block that holds the bands of the tab (made once; the sections are put into its rows). */
function wrapOf(tab) {
  let wrap = tab.querySelector(":scope > .layout-cols");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "layout-cols";
    wrap.append(...tab.querySelectorAll(`:scope > ${SECTIONS}`));
    tab.append(wrap);
  }
  return wrap;
}

/** The layout as it stands on the screen: the bands of the block (a row of stacks of sections). */
const layoutOf = (wrap) => ({ bands: [...wrap.children].map(row => [...row.children].map(stack => [...stack.children].map(idOf))) });

/** Mark the lists that take their compact form because their block stands in one of two columns (css/actor/layout.css). */
function markCompact(tab, wrap) {
  const gear = tab.dataset.tab === "gear" || tab.dataset.tab === "containers";
  const lists = gear ? ".gear-section:not(.gear-section--formula), .container-contents" : ".skills-category, .gear-section--melee, .gear-section--missile";
  for (const section of wrap.querySelectorAll(SECTIONS)) {
    const pair = Boolean(section.closest(".sm-layout-pair"));
    for (const list of [section, ...section.querySelectorAll(lists)]) if (list.matches(lists)) list.classList.toggle("sm-compact", pair);
  }
}

/** Stand the sections in the bands a layout asks for (view/section-layout.mjs arrangeBands): a row per band, a stack per column. Returns the layout as shown. */
function arrange(tab, bands) {
  const wrap = wrapOf(tab);
  const sections = [...tab.querySelectorAll(SECTIONS)];
  const byId = new Map(sections.map(section => [idOf(section), section]));
  const shown = arrangeBands(bands, sections.map(idOf), sections.filter(isEmpty).map(idOf));
  wrap.replaceChildren(...shown.map(band => {
    const row = document.createElement("div");
    row.className = "layout-row";
    row.classList.toggle("sm-layout-pair", band.length === 2);
    row.append(...band.map(ids => {
      const stack = document.createElement("div");
      stack.className = "layout-stack";
      stack.append(...ids.map(id => byId.get(id)));
      return stack;
    }));
    return row;
  }));
  markCompact(tab, wrap);
  return { bands: shown };
}

/** The link under the blocks of a tab that puts them back where the sheet has them; shown only when the player changed something. */
function resetLink(sheet, tab, actorId) {
  let link = tab.querySelector(":scope > .sm-layout-reset");
  if (!link) {
    link = document.createElement("a");
    link.className = "sm-layout-reset";
    link.setAttribute("role", "button");
    link.tabIndex = 0;
    link.textContent = game.i18n.localize("SCARMARK.Gear.resetLayout");
    link.addEventListener("click", () => saveLayout(actorId, () => ({ bands: [], folded: [] })).then(() => sheet.render()));
    tab.append(link);
  }
  return link;
}

/** Add the arrow to the handle of a section header and make it the handle of the drag (a container has its own fold, so it gets no arrow). Returns the controls, or null when the header has them already. */
function addControls(section) {
  const header = section.querySelector(HEADER);
  const cell = header && handleOf(header);
  if (!cell || cell.draggable) return null;
  cell.draggable = true;
  cell.classList.add("sm-layout-handle");
  if (header.matches(".container-head")) return { handle: cell, fold: null };
  const fold = document.createElement("a");
  fold.className = "layout-fold";
  fold.title = game.i18n.localize("SCARMARK.Gear.foldHint");
  fold.setAttribute("role", "button");
  fold.setAttribute("aria-label", fold.title);
  fold.tabIndex = 0;
  cell.prepend(fold);
  return { handle: cell, fold };
}

/** The bands as they stand on the screen, with the box of each category (view/section-layout.mjs dropPlace). */
const rowsOf = (wrap) => [...wrap.children].map(row => [...row.children].map(stack => [...stack.children].map(el => ({ id: idOf(el), rect: el.getBoundingClientRect() }))));

/** Draw the dashed box of the place a drop would take, or take it away (rect null). */
function showPreview(tab, rect) {
  let box = tab.querySelector(":scope > .sm-drop-preview");
  if (!rect) return void box?.remove();
  if (!box) {
    box = document.createElement("div");
    box.className = "sm-drop-preview";
    tab.append(box);
  }
  const base = tab.getBoundingClientRect();
  Object.assign(box.style, {
    left: `${rect.left - base.left + tab.scrollLeft}px`,
    top: `${rect.top - base.top + tab.scrollTop}px`,
    width: `${rect.right - rect.left}px`,
    height: `${rect.bottom - rect.top}px`
  });
}

/** Listen for a category dragged over the tab; once per tab. */
function wireDrop(sheet, tab, actorId) {
  if (tab.dataset.layoutWired) return;
  tab.dataset.layoutWired = "1";
  const placeAt = (event) => {
    const dragged = tab.dataset.dragged;
    if (!dragged || !event.dataTransfer.types.includes(DRAG_TYPE)) return null;
    return dropPlace(rowsOf(wrapOf(tab)), { x: event.clientX, y: event.clientY }, dragged);
  };
  tab.addEventListener("dragover", (event) => {
    if (!tab.dataset.dragged) return;
    const place = placeAt(event);
    showPreview(tab, place?.preview ?? null);
    if (place) event.preventDefault();
  });
  tab.addEventListener("dragleave", (event) => {
    if (!tab.contains(event.relatedTarget)) showPreview(tab, null);
  });
  tab.addEventListener("drop", (event) => {
    const place = placeAt(event);
    showPreview(tab, null);
    if (!place) return;
    event.preventDefault();
    event.stopPropagation();
    const current = layoutOf(wrapOf(tab));
    const drop = place.band ? dropOnBand : dropOnSection;
    const shown = arrange(tab, drop(current, tab.dataset.dragged, place.target, place.zone).bands);
    delete tab.dataset.dragged;
    const reset = tab.querySelector(":scope > .sm-layout-reset");
    if (reset) reset.hidden = false;
    saveLayout(actorId, stored => ({ ...stored, ...shown }));
    // A block moved into or out of a column may change the form a part takes.
    fitSheet(sheet);
  });
}

/**
 * Wire the Gear tab under `root` (the sheet, or a part of it that was drawn again): put back the bands and the folds, add the controls and listen to them.
 *
 * @param {ApplicationV2} sheet the actor sheet
 * @param {HTMLElement} root
 */
export function wireSectionLayout(sheet, root) {
  const tabs = root.matches?.(TABS) ? [root] : root.querySelectorAll(TABS);
  for (const tab of tabs) {
    tagBlocks(tab);
    if (!tab.querySelector(SECTIONS)) continue;
    // The Gear tab keeps the plain actor id it was always stored under.
    const actorId = tab.dataset.tab === "gear" ? sheet.document.id : `${sheet.document.id}.${tab.dataset.tab}`;
    const layout = readLayout(game.user.getFlag(SYSTEM_ID, FLAGS.gearLayout), actorId);
    arrange(tab, layout.bands);
    const reset = resetLink(sheet, tab, actorId);
    reset.hidden = !layout.bands.length && !layout.folded.length;
    wireDrop(sheet, tab, actorId);
    for (const section of tab.querySelectorAll(SECTIONS)) {
      const id = idOf(section);
      section.classList.toggle("sm-layout-folded", layout.folded.includes(id));
      const controls = addControls(section);
      if (!controls) continue;
      controls.fold?.addEventListener("click", () => {
        section.classList.toggle("sm-layout-folded");
        reset.hidden = false;
        saveLayout(actorId, current => ({ ...current, folded: toggleFolded(current.folded, id) }));
      });
      controls.handle.addEventListener("dragstart", (event) => {
        tab.dataset.dragged = id;
        event.dataTransfer.setData(DRAG_TYPE, id);
        event.dataTransfer.effectAllowed = "move";
        const header = section.querySelector(HEADER);
        if (header) event.dataTransfer.setDragImage(header, 12, 12);
      });
      controls.handle.addEventListener("dragend", () => {
        delete tab.dataset.dragged;
        showPreview(tab, null);
      });
    }
  }
}
