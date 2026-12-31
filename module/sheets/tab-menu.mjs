/**
 * The tabs of a sheet when their names no longer fit in one row (sheets/adaptive-view.mjs): first each tab shows its icon instead of its name (css/base/mobile.css, sm-fit-tab-icons; the name is its tooltip); when the icons do not fit either, no tab is shown, a button with a menu icon and the name of the open tab stands in their place, and it opens the list of every tab. A chosen tab, a click elsewhere or Escape closes the list. When it fits, the button is not there at all.
 */
const OPEN_CLASS = "open";

/** The tabs of a navigation: Foundry marks each with data-action="tab" (a link or a button, directly in the navigation or in a wrapper). */
export const linksOf = (nav) => [...nav.querySelectorAll("[data-action=\"tab\"], :scope > a")];
const textOf = (link) => link?.textContent.replace(/\s+/g, " ").trim() ?? "";

/** Show the name of the open tab on the button. */
function refreshLabel(nav) {
  const label = nav.querySelector(":scope > .tab-menu-toggle .tab-menu-label");
  if (label) label.textContent = textOf(linksOf(nav).find(link => link.classList.contains("active") || link.getAttribute("aria-selected") === "true"));
}

function setOpen(nav, open) {
  nav.classList.toggle(OPEN_CLASS, open);
  nav.querySelector(":scope > .tab-menu-toggle")?.setAttribute("aria-expanded", String(open));
  nav._tabMenuListeners?.abort();
  nav._tabMenuListeners = null;
  if (!open) return;
  // Closed by a click outside the navigation or by Escape; one controller removes both listeners however it closes.
  const listeners = new AbortController();
  nav._tabMenuListeners = listeners;
  const on = (type, handler) => document.addEventListener(type, handler, { capture: true, signal: listeners.signal });
  on("pointerdown", (event) => { if (!nav.isConnected || !nav.contains(event.target)) setOpen(nav, false); });
  on("keydown", (event) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(nav, false); } });
}

/** The button of a navigation (made once; the navigation is a new element when its part is rendered again). */
function ensureButton(nav) {
  if (nav.querySelector(":scope > .tab-menu-toggle")) return;
  const title = game.i18n.localize("SCARMARK.TabMenu.label");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tab-menu-toggle";
  button.title = title;
  button.setAttribute("aria-label", title);
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = "<i class=\"fa-solid fa-bars\" aria-hidden=\"true\"></i><span class=\"tab-menu-label\"></span>";
  button.addEventListener("click", () => setOpen(nav, !nav.classList.contains(OPEN_CLASS)));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("[data-action=\"tab\"], a")) setOpen(nav, false);
  });
  nav.prepend(button);
}

/** While the tabs show their icons only, each tab says its name on hover (and to a screen reader); with the names shown, no tooltip. */
function nameIcons(nav, icons) {
  for (const link of linksOf(nav)) {
    if (icons && link.querySelector(":scope > i")) {
      link.dataset.tooltip = textOf(link);
      link.setAttribute("aria-label", textOf(link));
    } else {
      delete link.dataset.tooltip;
      link.removeAttribute("aria-label");
    }
  }
}

/** Call after each render: the menu button in the mobile view, none in the computer view; the names of the tabs on hover while only their icons show. */
export function wireTabMenu(sheet, mobile, icons = false) {
  const nav = sheet.element?.querySelector("nav.tabs");
  if (!nav) return;
  nameIcons(nav, icons && !mobile);
  if (!mobile) {
    setOpen(nav, false);
    nav.querySelector(":scope > .tab-menu-toggle")?.remove();
    return;
  }
  ensureButton(nav);
  refreshLabel(nav);
}

/** Call after the tab was changed: the list closes and the button names the new tab. */
export function refreshTabMenu(sheet) {
  const nav = sheet.element?.querySelector("nav.tabs");
  if (!nav) return;
  setOpen(nav, false);
  refreshLabel(nav);
}
