/** Carrying: what a carried character weighs for the one that carries it. Pure: no Foundry globals. */
import { BODY_WEIGHT_BY_SIZE } from "../config/index.mjs";

/** The area of a token in grid squares for its weight: width x height, times the scale of its picture (texture scaleX and scaleY, the Scale of the token configuration; a negative one only mirrors it). */
export const tokenAreaOf = ({ width = 1, height = 1, texture } = {}) => width * height * Math.abs(texture?.scaleX ?? 1) * Math.abs(texture?.scaleY ?? 1);

/** The weight of a body of this side (in grid squares) on the line through the two nearest rows of the table, straight on a log-log scale (a power law: twice the side is a few times the weight). Below the first row the first line goes on; above the last row the weight grows with the cube of the side (the same body, only bigger). */
function weightBySide(side) {
  const rows = BODY_WEIGHT_BY_SIZE;
  const [lastSide, lastKg] = rows.at(-1);
  if (side > lastSide) return lastKg * (side / lastSide) ** 3;
  const upper = Math.max(1, rows.findIndex(([largest]) => side <= largest));
  const [side0, kg0] = rows[upper - 1];
  const [side1, kg1] = rows[upper];
  return kg0 * (side / side0) ** (Math.log(kg1 / kg0) / Math.log(side1 / side0));
}

/** Body weight in kg: the override of the sheet when it is a number above 0, else the default of the token size (the side of its area in grid squares), rounded to 0.1 kg below 100 kg and to a whole kg above. */
export function bodyWeightKg(area, override) {
  if (Number.isFinite(override) && override > 0) return override;
  const kg = weightBySide(Math.sqrt(area > 0 ? area : 1));
  return kg < 100 ? Math.round(kg * 10) / 10 : Math.round(kg);
}

/** Where the pictures of those who sit on a token go, in its pixels: each is half the side of the one it sits on, in its upper right corner, the next ones to its left; the same again for those who sit on them. Each comes after the one it sits on. `ridersOn(item)` gives those who sit directly on an item. */
export function riderBoxes({ x, y, w, h }, item, ridersOn) {
  const side = Math.min(w, h) / 2;
  return ridersOn(item).flatMap((rider, index) => {
    const box = { x: x + w - side * (index + 1), y, w: side, h: side };
    return [{ rider, ...box }, ...riderBoxes(box, rider, ridersOn)];
  });
}

/** What a carried character adds to the load of the carrier in kg: the body plus everything they carry. */
export const carriedWeightKg = (bodyKg, gearKg) => Math.round((bodyKg + (gearKg || 0)) * 1000) / 1000;
