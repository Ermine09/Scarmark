/**
 * Patrol cones: GM-only canvas drawing of guard vision cones.
 * Draws passive cone (lighter) and active cone (darker) for each active guard.
 * Never shown to players.
 */
import { fillSector } from "./pixi-shapes.mjs";

/** The PIXI.Graphics layer for cone drawing. */
let conesGraphics = null;

/** Whether cones are shown. */
let conesVisible = false;

/**
 * Show or hide patrol cones.
 *
 * @param {boolean} show whether to show cones
 */
export function showCones(show) {
  conesVisible = show;
  if (!show && conesGraphics) {
    conesGraphics.clear();
  }
}

/**
 * Whether cones are currently shown.
 *
 * @returns {boolean} true if shown
 */
export function conesShown() {
  return conesVisible;
}

/**
 * Draw the cones for all active guards.
 * Called each tick when cones are visible. Receives pre-computed cone data.
 *
 * @param {Array<{ origin: {x, y}, gazeAngle: number, activeCone: {angle, range}, passiveCone: {angle, range} }>} conesData
 */
export function drawCones(conesData) {
  if (!conesVisible) return;
  if (!game.user.isGM) return;
  if (!canvas || !canvas.scene) return;

  if (!conesGraphics) {
    conesGraphics = new globalThis.PIXI.Graphics();
    conesGraphics.eventMode = "none";
    canvas.interface?.addChild(conesGraphics);
  }

  conesGraphics.clear();

  for (const { origin, gazeAngle, activeCone, passiveCone } of conesData) {
    // Draw passive cone (lighter)
    if (passiveCone.angle > 0 && passiveCone.range > 0) {
      fillSector(conesGraphics, origin, gazeAngle, passiveCone.angle, passiveCone.range, 0x00ff00, 0.15);
    }

    // Draw active cone (darker)
    if (activeCone.angle > 0 && activeCone.range > 0) {
      fillSector(conesGraphics, origin, gazeAngle, activeCone.angle, activeCone.range, 0xff0000, 0.25);
    }
  }
}

/**
 * Clean up the cones graphics when the canvas tears down.
 */
export function cleanupCones() {
  if (conesGraphics) {
    conesGraphics.destroy();
    conesGraphics = null;
  }
  conesVisible = false;
}
