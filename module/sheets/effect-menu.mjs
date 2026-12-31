/** The Add menus of the sheets: a drop-down with a search field, a blank entry and the entries of compendiums, grouped by compendium. The Add buttons of the item lists use it for the item library (sheets/actions/item-rows.mjs addItem), the Effects tab for the effect library (openEffectMenu), the Actions panel for the action compendium (sheets/actions/action-menu.mjs). */
import { listEffectLibrary, applyLibraryEffect } from "../helpers/effect-library.mjs";
import { warn } from "../helpers/notify.mjs";
import { esc } from "../helpers/escape.mjs";
import { EFFECT_DEFAULT_IMG } from "../config/index.mjs";
import { blankEffectData } from "./actions/effects.mjs";
import { filterGroups } from "../view/add-menu.mjs";

/**
 * Open a menu under the Add button, or close it when it is open already. It has a search field, then the blank entry (always first, always shown), then the entries by group. A pick calls `onPick` with the uuid of the picked entry, or null for the blank one. With no entries at all there is nothing to pick from: no menu opens and `onPick(null)` is called at once.
 *
 * @param {ApplicationV2} sheet the sheet that holds the button
 * @param {HTMLElement} target the Add button
 * @param {object} menu
 * @param {string} menu.blankLabel the text of the blank entry (already localized)
 * @param {{label: string, entries: {uuid: string, name: string, img?: string}[]}[]} menu.groups the entries, grouped
 * @param {(uuid: string|null) => Promise<void>|void} menu.onPick
 * @param {string} [menu.cls] an extra class of the menu, which also tells two menus of one sheet apart
 */
export function openAddMenu(sheet, target, options) {
  const open = sheet.element.querySelector(`.effect-add-menu${options.cls ? `.${options.cls}` : ""}`);
  if (!open && !options.groups.some(group => group.entries.length)) return options.onPick(null);
  return openSearchMenu(sheet, target, options);
}

/**
 * The menu behind openAddMenu, also used on its own to pick one of many (the stat of a change of an effect): a search field, the entries by group, keyboard control. It closes when it is open already, on Escape, on a click elsewhere and on scrolling. `blankLabel` is the blank entry that an Add menu shows first; without it (null) there is none.
 *
 * @param {ApplicationV2} sheet
 * @param {HTMLElement} target the element the menu sits under
 * @param {object} menu
 * @param {string|null} [menu.blankLabel] the text of the blank entry (already localized), or null for none
 * @param {{label: string, entries: {uuid: string, name: string, img?: string}[]}[]} menu.groups
 * @param {(uuid: string|null) => void} menu.onPick gets the uuid of the entry, or null for the blank one
 * @param {string} [menu.cls] an extra class of the menu, which also tells two menus of one sheet apart
 * @param {boolean} [menu.images] whether an entry shows its image (an Add menu does, a list of stats has none)
 * @param {string} [menu.current] the uuid of the entry that is chosen now: it is marked and scrolled into view
 */
export function openSearchMenu(sheet, target, options) {
  const { cls = "", onPick } = options;
  const open = sheet.element.querySelector(`.effect-add-menu${cls ? `.${cls}` : ""}`);
  if (open) return open.remove();

  const { menu, search, renderList } = buildMenuDom(options);
  // On the sheet root, not inside the tab: the tab scrolls and clips, so a menu inside it was cut off and dragged the tab along. It is fixed to the window and placed under the button (or above it when there is no room below).
  sheet.element.append(menu);
  placeMenu(menu, target);
  menu.querySelector(".is-current")?.scrollIntoView({ block: "nearest" });
  search.focus();

  // One controller removes all three document listeners, however the menu closes (also when the sheet is closed under it).
  const listeners = new AbortController();
  const close = () => { menu.remove(); listeners.abort(); };
  const on = (type, handler) => document.addEventListener(type, handler, { capture: true, signal: listeners.signal });
  on("pointerdown", (ev) => { if ( !menu.contains(ev.target) && !target.contains(ev.target) ) close(); });
  on("keydown", (ev) => { if ( ev.key === "Escape" ) { ev.stopPropagation(); close(); } });
  on("scroll", (ev) => { if ( !menu.contains(ev.target) ) close(); });   // the button moved away from the menu

  // The menu sits inside the sheet's form, which submits on every "change" (submitOnChange): typing a search and then clicking an entry blurs the field, the "change" of the field re-drew the sheet and took the menu away before the click landed. The search is no field of the form, so its events stop here.
  for (const type of ["input", "change"]) menu.addEventListener(type, (ev) => ev.stopPropagation());

  // The list gets shorter while typing: place the menu again so it stays against the button.
  search.addEventListener("input", () => { renderList(); placeMenu(menu, target); });
  wireKeyboard(menu, search);

  menu.addEventListener("click", (ev) => {
    const entry = ev.target.closest(".effect-add-item");
    if ( !entry ) return;
    close();
    onPick(entry.dataset.blank ? null : entry.dataset.uuid);
  });
}

/** The menu element of openSearchMenu: the search field and the list, drawn once (`renderList` draws it again for what the search field says). */
function buildMenuDom({ blankLabel = null, groups, cls = "", images = true, current = "" }) {
  const menu = document.createElement("div");
  menu.className = `effect-add-menu${cls ? ` ${cls}` : ""}`;
  const searchLabel = esc(game.i18n.localize("SCARMARK.AddMenu.search"));
  menu.innerHTML = `<input type="search" class="effect-add-search" placeholder="${searchLabel}" aria-label="${searchLabel}" autocomplete="off" /><div class="effect-add-list"></div>`;
  const search = menu.querySelector(".effect-add-search");
  const list = menu.querySelector(".effect-add-list");
  const blank = blankLabel === null ? "" : `<a class="effect-add-item" role="button" tabindex="0" data-blank="true"><i class="fa-solid fa-file"></i> ${esc(blankLabel)}</a>`;
  const entryHtml = (e) => `<a class="effect-add-item${e.uuid === current ? " is-current" : ""}" role="button" tabindex="0" data-uuid="${esc(e.uuid)}"${e.uuid === current ? ' aria-current="true"' : ""}>${images ? `<img src="${esc(e.img ?? EFFECT_DEFAULT_IMG)}" alt="" /> ` : ""}${esc(e.name)}</a>`;
  const renderList = () => {
    const shown = filterGroups(groups, search.value);
    list.innerHTML = blank
      + shown.map(g => `<div class="effect-add-group">${esc(g.label)}</div>${g.entries.map(entryHtml).join("")}`).join("")
      + (shown.length ? "" : `<div class="effect-add-none">${esc(game.i18n.localize("SCARMARK.AddMenu.noResults"))}</div>`);
  };
  renderList();
  return { menu, search, renderList };
}

/** Keyboard: arrows move between the search field and the entries, Enter or Space picks, Enter in the search field picks the first match. */
function wireKeyboard(menu, search) {
  menu.addEventListener("keydown", (ev) => {
    const items = [...menu.querySelectorAll(".effect-add-item")];
    const at = items.indexOf(document.activeElement);
    if ( ev.key === "ArrowDown" || ev.key === "ArrowUp" ) {
      ev.preventDefault();
      const next = ev.key === "ArrowDown" ? at + 1 : at - 1;
      (next < 0 ? search : items[Math.min(next, items.length - 1)]).focus();
    } else if ( ev.key === "Enter" && ev.target === search ) {
      ev.preventDefault();
      items.find(item => !item.dataset.blank)?.click();
    } else if ( (ev.key === "Enter" || ev.key === " ") && at >= 0 ) {
      ev.preventDefault();
      items[at].click();
    }
  });
}

/** The groups of a roll-down as the entries of a menu: the value of an option is what the menu hands back. */
const selectGroups = (select) => [...select.querySelectorAll("optgroup")].map(group => ({
  label: group.label,
  entries: [...group.querySelectorAll("option")].map(option => ({ uuid: option.value, name: option.textContent.trim() }))
})).filter(group => group.entries.length);

/**
 * Pick from a menu with a search field instead of a long roll-down: a click on the roll-down, or Enter, Space or an arrow key on it, opens the menu. The roll-down stays in the form and gets the value, so the sheet saves and redraws as it always did.
 *
 * @param {ApplicationV2} sheet
 * @param {Iterable<HTMLSelectElement>} selects the roll-downs (grouped by optgroup)
 * @param {object} [menu]
 * @param {string} [menu.cls] the class of the menu
 * @param {string} [menu.blankLabel] the text of a blank entry (already localized); without it the menu has none
 * @param {() => Promise<{value: string, label: string}|null>} [menu.onBlank] makes what the blank entry stands for and returns it as an option, or null when nothing was made
 */
export function wireSearchPickers(sheet, selects, { cls = "stat-add-menu", blankLabel = null, onBlank = null } = {}) {
  for (const select of selects) {
    const choose = (value) => {
      if (value === select.value) return;
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const open = (event) => {
      event.preventDefault();
      openSearchMenu(sheet, select, {
        groups: selectGroups(select),
        current: select.value,
        cls,
        images: false,
        blankLabel: onBlank ? blankLabel : null,
        onPick: async (value) => {
          if (value !== null) return choose(value);
          const made = await onBlank?.();
          if (!made) return;
          const option = document.createElement("option");
          option.value = made.value;
          option.textContent = made.label;
          select.append(option);
          choose(made.value);
        }
      });
    };
    select.addEventListener("mousedown", open);
    select.addEventListener("keydown", (event) => { if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) open(event); });
  }
}

/**
 * The Add menu of the Effects tab of an actor or an item: a blank effect and the effect library (the effect compendiums). By default a pick creates a blank effect or puts a library effect on the sheet's actor.
 *
 * @param {ApplicationV2} sheet
 * @param {HTMLElement} target the Add button
 * @param {object} [how] what a pick does, for a sheet whose effects are not those of an actor
 * @param {() => *} [how.blank] adds the blank effect
 * @param {(uuid: string) => Promise<*>} [how.apply] adds the library effect; resolves to null when the uuid no longer resolves
 */
export async function openEffectMenu(sheet, target, { blank = () => sheet.document.createEmbeddedDocuments("ActiveEffect", [blankEffectData()]), apply = (uuid) => applyLibraryEffect(sheet.document, uuid), library = true } = {}) {
  openAddMenu(sheet, target, {
    blankLabel: game.i18n.localize("SCARMARK.Effect.blank"),
    // Without the library (an item with actions: its effects are about the item itself) there is nothing to offer, so the blank effect is added at once.
    groups: library ? await listEffectLibrary() : [],
    onPick: async (uuid) => {
      if ( !uuid ) blank();
      else if ( await apply(uuid) === null ) warn("SCARMARK.Effect.libraryMissing");
    }
  });
}
/** Place a fixed menu under the button, right-aligned to it, with a height that fits the window; above the button when there is more room there. */
function placeMenu(menu, button) {
  const margin = 8;
  const rect = button.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - margin;
  const above = rect.top - margin;
  const up = below < 200 && above > below;
  menu.style.maxHeight = `${Math.max(120, Math.min(up ? above : below, 420))}px`;
  // A transformed ancestor would shift "fixed" coordinates: measure where 0,0 really lands and correct for it.
  menu.style.left = "0px";
  menu.style.top = "0px";
  const origin = menu.getBoundingClientRect();
  const left = Math.max(margin, Math.min(rect.right, window.innerWidth - margin) - menu.offsetWidth);
  const top = up ? rect.top - 4 - menu.offsetHeight : rect.bottom + 4;
  menu.style.left = `${left - origin.left}px`;
  menu.style.top = `${top - origin.top}px`;
}
