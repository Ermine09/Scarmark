/**
 * Patrol path markers (docs/PATROLS.md "Path"): GM-only dots on the map for the locations of a token's path, joined by thin lines (a circle for one location). A dot can be dragged to another place; a right click on it removes it. Shown for the tokens that are controlled, for the one the Hlídkování tab is editing, and for all of them while the cones are shown. Placing a location is one click on the map (`beginPlacingPoint`). Drawn with helpers/pixi-shapes.mjs (PIXI 7 and 8).
 */
import { pathOf, addPathPoint, movePathPoint, removePathPoint, copyPath, ensureRouteColors } from "./patrol-path.mjs";
import { canPatrol, patrolEnabled } from "./patrol-settings.mjs";
import { pathKind, waypointLabel, routeColor } from "../rules/patrol-path.mjs";
import { fillCircle, strokeCircle, strokePath, makeText } from "./pixi-shapes.mjs";

const DOT_RADIUS = 11;

/** The ids of the tokens that have a route on the scene now: each one gets a colour of its own (rules/patrol-path.mjs routeColor). */
let routeIds = [];

/** The PIXI container holding the markers. */
let layer = null;
/** Whether the list of patrols is open: the routes are drawn and can be changed only then. */
let listOpen = false;
/** Opens the list of patrols (the foundry glue sets it: a helper must not import a window). */
let openList = null;
/** Ends the placing or copying that is going on, or null. */
let stopPlacing = null;

/** Where a pointer event is on the map. */
const mapPoint = event => canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });

/** One dot: a disc with the letter of its location. */
function makeDot(token, index, point) {
  const dot = new globalThis.PIXI.Container();
  dot.position.set(point.x, point.y);
  const disc = new globalThis.PIXI.Graphics();
  fillCircle(disc, 0, 0, DOT_RADIUS, routeColor(token.id, routeIds, pathOf(token).color).hex, 0.9);
  strokeCircle(disc, 0, 0, DOT_RADIUS, 0x000000, 0.8);
  dot.addChild(disc);
  try {
    const text = makeText(waypointLabel(index), { fontSize: 13, fontWeight: "bold", fill: 0x000000 });
    text.anchor.set(0.5);
    dot.addChild(text);
  } catch (err) {
    console.warn("Scarmark | patrol: the letter of a location could not be drawn", err);
  }
  dot.eventMode = "static";
  dot.cursor = "grab";
  dot.hitArea = new globalThis.PIXI.Circle(0, 0, DOT_RADIUS + 3);
  dot.on("pointerdown", event => {
    event.stopPropagation();
    if (event.button === 2) {
      void removePathPoint(token, index);
      return;
    }
    if (event.button !== 0) return;
    const move = native => { const p = mapPoint(native); dot.position.set(p.x, p.y); };
    const drop = native => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      void movePathPoint(token, index, mapPoint(native));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
  });
  return dot;
}

/** Whether a redraw is already asked for. */
let queued = false;

/** Draw the markers again (call it when a path, the selection, the focus or the cones switch changes). Many calls in a row (selecting twenty tokens) draw once. */
export function refreshPathMarkers() {
  if (queued) return;
  queued = true;
  void Promise.resolve().then(() => {
    queued = false;
    drawMarkers();
  });
}

/** Whether the colours of the old routes are being written (one run at a time). */
let keepingColors = false;

function drawMarkers() {
  clearMarkers();
  if (!listOpen || !game.user?.isGM || !canvas?.ready || !canvas.scene || !canvas.interface) return;
  const tokens = canvas.scene.tokens.filter(patrolEnabled);
  if (!tokens.length) return;
  // A route from before colours were stored gets the colour it shows now written into it (once; the write redraws).
  if (tokens.some(token => pathOf(token).points.length > 0 && pathOf(token).color === null)) {
    if (!keepingColors) {
      keepingColors = true;
      ensureRouteColors(canvas.scene)
        .catch(err => console.warn("Scarmark | patrols: the colours of the routes could not be kept", err))
        .finally(() => { keepingColors = false; });
    }
  }
  layer = new globalThis.PIXI.Container();
  // Passive: the layer itself takes no events but its dots do.
  layer.eventMode = "passive";
  canvas.interface.addChild(layer);
  const pixelsPerUnit = canvas.dimensions.distancePixels;
  routeIds = tokens.filter(token => pathKind(pathOf(token)) !== "none").map(token => token.id);
  for (const token of tokens) {
    const path = pathOf(token);
    const kind = pathKind(path);
    if (kind === "none") continue;
    const color = routeColor(token.id, routeIds, path.color).hex;
    const lines = new globalThis.PIXI.Graphics();
    lines.eventMode = "none";
    if (kind === "area") {
      const [p] = path.points;
      fillCircle(lines, p.x, p.y, path.diameter * pixelsPerUnit / 2, color, 0.12);
      strokeCircle(lines, p.x, p.y, path.diameter * pixelsPerUnit / 2, color, 0.6);
    } else strokePath(lines, path.points, path.loop === "circle" && path.points.length >= 3, color, 0.5);
    layer.addChild(lines);
    path.points.forEach((p, index) => layer.addChild(makeDot(token, index, p)));
  }
}

function clearMarkers() {
  if (!layer) return;
  layer.destroy({ children: true });
  layer = null;
}

/** The list of patrols opened or closed: the routes appear on the map and can be dragged only while it is open. */
export function setPathMarkersShown(open) {
  if (listOpen === open) return;
  listOpen = open;
  if (!open) cancelPlacing();
  refreshPathMarkers();
}

/** Tell the module how to open the list of patrols (placing a location or copying a path needs the routes in view). */
export function setListOpener(opener) {
  openList = opener;
}

/** Remove the markers (the canvas goes away; the list may stay open and draws them on the next canvas). */
export function cleanupPathMarkers() {
  cancelPlacing();
  clearMarkers();
}

/** End the placing of a location or the copying of a path that is going on. */
function cancelPlacing() {
  stopPlacing?.();
}

/** Give every left click on the map to `onClick(event, end)`, with its own cursor, until Escape, `end` or cancelPlacing. */
function captureClicks(view, cursor, onClick) {
  const previous = view.style.cursor;
  view.style.cursor = cursor;
  const end = () => {
    view.removeEventListener("pointerdown", click, true);
    window.removeEventListener("keydown", key, true);
    view.style.cursor = previous;
    stopPlacing = null;
  };
  const click = event => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onClick(event, end);
  };
  const key = event => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    end();
  };
  view.addEventListener("pointerdown", click, true);
  window.addEventListener("keydown", key, true);
  stopPlacing = end;
}

/**
 * Ask the GM to click on the map: the click adds a location to the end of the token's path. Escape cancels.
 *
 * @param {TokenDocument} token
 */
export function beginPlacingPoint(token) {
  cancelPlacing();
  const view = canvas.app?.canvas ?? canvas.app?.view;
  if (!view) return;
  openList?.();
  ui.notifications.info(game.i18n.format("SCARMARK.Patrol.Path.placeHint", { name: token.name }));
  captureClicks(view, "crosshair", (event, end) => {
    end();
    void addPathPoint(token, mapPoint(event));
  });
}

/**
 * Ask the GM to click on tokens on the map: each token that can patrol and is clicked gets what `apply` gives it (the path, the movement or the alert settings of the source). It goes on until Escape, so several tokens can be given the same one after another.
 *
 * @param {{id?: string, name: string}} source the token (or actor) the copy comes from; a clicked token with that id is skipped
 * @param {string} what the lang key of what is copied (SCARMARK.Patrol.Copy.what.*), for the notifications
 * @param {(target: TokenDocument) => Promise<void>} apply gives one token the copy
 */
export function beginCopying(source, what, apply) {
  cancelPlacing();
  const view = canvas.app?.canvas ?? canvas.app?.view;
  if (!view) return;
  const label = game.i18n.localize(what);
  ui.notifications.info(game.i18n.format("SCARMARK.Patrol.Copy.hint", { what: label, name: source.name }));
  captureClicks(view, "copy", event => {
    const at = mapPoint(event);
    // The token drawn on top where the click is (the last placeable is the top one).
    const target = canvas.tokens.placeables.filter(t => t.visible && t.bounds.contains(at.x, at.y)).at(-1)?.document;
    if (!target || target.id === source.id || !canPatrol(target)) {
      ui.notifications.warn(game.i18n.localize("SCARMARK.Patrol.Copy.noTarget"));
      return;
    }
    void apply(target).then(() => ui.notifications.info(game.i18n.format("SCARMARK.Patrol.Copy.done", { what: label, from: source.name, to: target.name })));
  });
}

/** Copy the path of a token to the tokens the GM clicks. */
export function beginCopyingPath(source) {
  openList?.();
  beginCopying(source, "SCARMARK.Patrol.Copy.what.path", target => copyPath(source, target));
}
