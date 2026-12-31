/**
 * The few shapes the patrol drawings need (cones, path markers), drawn with either PIXI generation: PIXI 8 draws a shape and then fills or strokes it (`circle(...).fill(...)`), PIXI 7 sets the fill or line style first (`beginFill`, `lineStyle`, `drawCircle`). A Graphics object that has `circle` is taken for the new one.
 */

const modern = graphics => typeof graphics.circle === "function";

/** A filled disc. */
export function fillCircle(graphics, x, y, radius, color, alpha) {
  if (modern(graphics)) {
    graphics.circle(x, y, radius).fill({ color, alpha });
    return;
  }
  graphics.beginFill(color, alpha);
  graphics.drawCircle(x, y, radius);
  graphics.endFill();
}

/** The outline of a circle. */
export function strokeCircle(graphics, x, y, radius, color, alpha, width = 2) {
  if (modern(graphics)) {
    graphics.circle(x, y, radius).stroke({ width, color, alpha });
    return;
  }
  graphics.lineStyle(width, color, alpha);
  graphics.drawCircle(x, y, radius);
  graphics.lineStyle(0);
}

/** A line through the points (back to the first one when `closed`). */
export function strokePath(graphics, points, closed, color, alpha, width = 2) {
  if (points.length < 2) return;
  const modernApi = modern(graphics);
  if (!modernApi) graphics.lineStyle(width, color, alpha);
  graphics.moveTo(points[0].x, points[0].y);
  for (const p of points.slice(1)) graphics.lineTo(p.x, p.y);
  if (closed) graphics.lineTo(points[0].x, points[0].y);
  if (modernApi) graphics.stroke({ width, color, alpha });
  else graphics.lineStyle(0);
}

/**
 * A filled sector (a cone): the whole disc for 360 degrees or more.
 *
 * @param {PIXI.Graphics} graphics
 * @param {{x: number, y: number}} origin the tip
 * @param {number} heading the direction of its middle (degrees)
 * @param {number} angle its width (degrees)
 * @param {number} range its length (pixels)
 */
export function fillSector(graphics, origin, heading, angle, range, color, alpha) {
  if (angle <= 0 || range <= 0) return;
  const start = angle >= 360 ? 0 : (heading - angle / 2) * Math.PI / 180;
  const end = angle >= 360 ? Math.PI * 2 : (heading + angle / 2) * Math.PI / 180;
  const modernApi = modern(graphics);
  if (!modernApi) graphics.beginFill(color, alpha);
  graphics.moveTo(origin.x, origin.y);
  graphics.arc(origin.x, origin.y, range, start, end);
  graphics.lineTo(origin.x, origin.y);
  if (modernApi) graphics.fill({ color, alpha });
  else graphics.endFill();
}

/** A line of text: PIXI 8 takes `{ text, style }`, PIXI 7 takes the two as arguments. */
export function makeText(text, style) {
  const Text = globalThis.PIXI.Text;
  return String(globalThis.PIXI.VERSION ?? "").startsWith("7") ? new Text(text, style) : new Text({ text, style });
}
