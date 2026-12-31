/**
 * Mouse clicks on the rows of an actor sheet.
 *
 *  - Click an item or effect row: open its sheet. A click counts only if it is a plain primary click: released within 400 ms and 6 px of where it started, not part of a double click, and not on a control (link, button, input, select, textarea, editable text, data-action element). A container on the Containers tab (its block and the pouch rows in it) does not open on a click, the name folds it (sheets/container-fold.mjs) and the pen icon edits it; what is stored in it opens as any row. While the GM deletes hit locations on the Armor tab (`.is-removing`, sheets/armor-locations.mjs) a click picks a location instead of opening it. For a stackable item the owner can double click, so the sheet opens 350 ms after the click and a second click cancels it.
 *  - Double click a stackable inventory row: split the stack in two (half, rounded up, stays). It waits 450 ms so a third click can turn it into a merge.
 *  - Triple click a stackable inventory row: merge every identical stack in the same container into this one.
 */
import { isStackable, splitStack, mergeStacks } from "../helpers/inventory.mjs";
import { splitQuantity } from "../rules/index.mjs";
import { CLICK_MAX_MS, CLICK_MAX_PX, OPEN_DELAY_MS, SPLIT_DELAY_MS } from "../config/index.mjs";

const CONTROLS = 'button, a, input, select, textarea, [contenteditable="true"], [data-action], .window-header';
/** Controls inside an inventory row: a click there is never a stack operation. */
const ROW_CONTROLS = "a, button, input, select, textarea, [contenteditable], .col-actions, .container-actions";
/** A container of the Containers tab: its block and the rows of the pouches in it. */
const CONTAINERS_TAB_BOX = ".container-block, .nested-box";
const INVENTORY_ROW = ".gear-entry[data-item-id], [data-sm-chest-id]";

const rowOf = (target) => (target instanceof Element ? target.closest("[data-item-id], [data-effect-id]") : null);

function onControl(target, row) {
  if (!(target instanceof Element)) return false;
  const control = target.closest(CONTROLS);
  return !!control && control !== row;
}

/**
 * Whether a press and release is a plain click: released within CLICK_MAX_MS and CLICK_MAX_PX of where it started, and not part of a double click.
 *
 * @param {{released?: boolean, time: number, releaseTime: number, x: number, y: number, releaseX: number, releaseY: number}|null} press what trackPress recorded
 * @param {number} detail the click count of the click event
 * @returns {boolean}
 */
export function isPlainClick(press, detail) {
  if (!press?.released || detail > 1) return false;
  if (press.releaseTime - press.time > CLICK_MAX_MS) return false;
  return Math.hypot(press.releaseX - press.x, press.releaseY - press.y) <= CLICK_MAX_PX;
}

/** Record the press of the primary button on the root (`state.down`: where, when and on what it started and ended). A new press cancels an open that is waiting. */
function trackPress(root, state) {
  root.addEventListener("pointerdown", (event) => {
    state.cancelOpen();
    state.down = event.button === 0 && event.isPrimary
      ? { target: event.target, x: event.clientX, y: event.clientY, time: performance.now() }
      : null;
  }, true);
  root.addEventListener("pointerup", (event) => {
    if (state.down) Object.assign(state.down, { released: true, releaseTime: performance.now(), releaseX: event.clientX, releaseY: event.clientY });
  }, true);
  root.addEventListener("pointercancel", () => { state.down = null; }, true);
}

/** Double click splits a stackable inventory row (after SPLIT_DELAY_MS, so a third click can turn it into a merge); triple click merges. */
function wireStackGestures(app, state) {
  const root = app.element;
  /** The stackable inventory item under the pointer, when the user owns the actor. */
  const stackItemAt = (event) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest(ROW_CONTROLS) || !app.document.isOwner) return null;
    const row = target.closest(INVENTORY_ROW);
    const item = row && app.document.items.get(row.dataset.itemId ?? row.dataset.smChestId);
    return isStackable(item) ? item : null;
  };

  root.addEventListener("dragstart", state.cancelSplit, true);

  root.addEventListener("dblclick", (event) => {
    if (!event.isTrusted || event.detail !== 2) return;
    const item = stackItemAt(event);
    if (!item || !splitQuantity(Number(item.system.quantity))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    state.cancelOpen();
    state.cancelSplit();
    state.splitTimer = setTimeout(() => {
      state.splitTimer = null;
      if (app.document.items.has(item.id)) void splitStack(app.document, item.id);
    }, SPLIT_DELAY_MS);
  }, true);

  // The third click of a triple click merges; wirePlainClick leaves it alone.
  root.addEventListener("click", (event) => {
    if (!event.isTrusted || event.detail !== 3) return;
    const item = stackItemAt(event);
    if (!item) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    state.cancelOpen();
    state.cancelSplit();
    void mergeStacks(app.document, item.id);
  }, true);
}

/** A plain click on an item or effect row opens its sheet (for a stackable item the owner can double click, after OPEN_DELAY_MS, so a second click cancels it). */
function wirePlainClick(app, state) {
  app.element.addEventListener("click", (event) => {
    if (event.isTrusted && event.detail === 3) return;
    const start = state.down;
    state.down = null;
    if (event.defaultPrevented || !isPlainClick(start, event.detail)) return;

    const row = rowOf(event.target);
    if (!row || row !== rowOf(start.target) || onControl(event.target, row) || row.matches(CONTAINERS_TAB_BOX) || row.closest(".is-removing")) return;

    const doc = app.document.items.get(row.dataset.itemId) ?? app._findEffect(row.dataset.effectId);
    if (typeof doc?.sheet?.render !== "function") return;
    event.preventDefault();
    if (doc.documentName === "Item" && isStackable(doc) && app.document.isOwner) {
      state.openTimer = setTimeout(() => {
        state.openTimer = null;
        doc.sheet.render({ force: true });
      }, OPEN_DELAY_MS);
    } else {
      doc.sheet.render({ force: true });
    }
  }, true);
}

/**
 * Wire the click handling once on a sheet's root element.
 *
 * @param {ApplicationV2} app the actor sheet; it must offer `document` (the actor) and `_findEffect(id)`
 * @returns {() => void} cancels the pending open and split timers; call it when the sheet closes so a late timer cannot open a sheet or split a stack for a window that is gone
 */
export function wireRowClicks(app) {
  const state = {
    down: null,
    openTimer: null,
    splitTimer: null,
    cancelOpen() { clearTimeout(state.openTimer); state.openTimer = null; },
    cancelSplit() { clearTimeout(state.splitTimer); state.splitTimer = null; }
  };
  trackPress(app.element, state);
  wireStackGestures(app, state);
  wirePlainClick(app, state);
  return () => { state.cancelOpen(); state.cancelSplit(); };
}
