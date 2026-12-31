/** Dragging a docked panel without a window frame (time, combat) to float anywhere in the window. The caller remembers the place. */

import { SYSTEM_ID } from "../constants.mjs";

/** The column Foundry keeps beside the sidebar, where the panels are docked. */
export const sideColumn = () => document.getElementById("ui-right-column-1") ?? document.body;

/** What a client remembers of a panel (an Object setting): `read()` it, `remember(change)` a part of it. */
export function panelMemory(key) {
  const read = () => game.settings.get(SYSTEM_ID, key) ?? {};
  return { read, remember: (change) => game.settings.set(SYSTEM_ID, key, { ...read(), ...change }) };
}

/** A place for a box of this size that is wholly inside the window. */
const clampToWindow = ({ left, top }, width, height) => ({
  left: Math.max(0, Math.min(Number(left) || 0, window.innerWidth - width)),
  top: Math.max(0, Math.min(Number(top) || 0, window.innerHeight - height))
});

const moveTo = (element, { left, top }) => {
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
};

/** Float at the saved place, kept inside the window (the window may have got smaller); without one the panel stays in its dock. */
export function placePanel(element, pos) {
  element.classList.toggle("sm-floating", Boolean(pos));
  if (pos) return moveTo(element, clampToWindow(pos, element.offsetWidth, element.offsetHeight));
  element.style.removeProperty("left");
  element.style.removeProperty("top");
}

/** Take the panel back to its dock: `insert` puts the element there. */
export function dockPanel(element, insert) {
  placePanel(element, null);
  insert(element);
}

/**
 * pointerdown: drag by anything that is not a control; the panel leaves its dock for the place where it is let go.
 *
 * @param {PointerEvent} event
 * @param {HTMLElement} element the panel
 * @param {(pos: {left: number, top: number}|null, moved: boolean) => unknown} done at the release: `pos` null when the pointer never moved, `moved` whether it was a drag rather than a click
 */
export function dragPanel(event, element, done) {
  if (event.button !== 0 || event.target.closest("button, input, label, select, a")) return;
  const box = element.getBoundingClientRect();
  const grab = { x: event.clientX - box.left, y: event.clientY - box.top };
  let pos = null;
  let moved = false;
  const move = (e) => {
    if (Math.abs(e.clientX - grab.x - box.left) + Math.abs(e.clientY - grab.y - box.top) > 4) moved = true;
    pos = clampToWindow({ left: e.clientX - grab.x, top: e.clientY - grab.y }, box.width, box.height);
    if (!element.classList.contains("sm-floating")) {
      document.body.append(element);
      element.classList.add("sm-floating");
    }
    moveTo(element, pos);
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    done(pos, moved);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  event.preventDefault();
}
