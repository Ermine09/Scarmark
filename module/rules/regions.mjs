/**
 * Saved regions: the configuration of a region as it is kept in the regions compendium, and the data of a new region made from it around a point. A region is placed by its center: all of its shapes move together so that the middle of the box around them is the point.
 *
 * Pure: no Foundry globals. Shapes are the plain data of Foundry's region shapes (rectangle, circle, ellipse, polygon); a shape this file does not know that has an x and a y is moved by them.
 */
import { REGION_BEHAVIOR_STEP, TRAP_REGION_COLOR } from "../config/index.mjs";

/** The box around one shape as { x, y, width, height }, or null when the shape has no place. A rotated shape is boxed unrotated. */
export function shapeBounds(shape) {
  switch (shape?.type) {
    case "rectangle":
      return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    case "circle":
      return { x: shape.x - shape.radius, y: shape.y - shape.radius, width: shape.radius * 2, height: shape.radius * 2 };
    case "ellipse":
      return { x: shape.x - shape.radiusX, y: shape.y - shape.radiusY, width: shape.radiusX * 2, height: shape.radiusY * 2 };
    case "polygon": {
      const points = shape.points ?? [];
      const xs = points.filter((_value, index) => index % 2 === 0);
      const ys = points.filter((_value, index) => index % 2 === 1);
      if (!xs.length || !ys.length) return null;
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    }
    default:
      return Number.isFinite(shape?.x) && Number.isFinite(shape?.y) ? { x: shape.x, y: shape.y, width: 0, height: 0 } : null;
  }
}

/** The middle of the box around the shapes of a region (the ones that are not holes; all of them when every one is a hole), or null when none has a place. */
export function regionCenter(shapes) {
  const solid = (shapes ?? []).filter(shape => !shape?.hole);
  const boxes = (solid.length ? solid : (shapes ?? [])).map(shapeBounds).filter(Boolean);
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map(box => box.x));
  const top = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.width));
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

const moved = (shape, dx, dy) => {
  const copy = structuredClone(shape);
  if (Array.isArray(copy.points)) copy.points = copy.points.map((value, index) => value + (index % 2 === 0 ? dx : dy));
  else {
    if (Number.isFinite(copy.x)) copy.x += dx;
    if (Number.isFinite(copy.y)) copy.y += dy;
  }
  return copy;
};

/**
 * What is kept of a region in the compendium: its name, colour, who sees it, its shapes and its behaviors (with the settings of each), and the size of a grid square it was drawn on (`gridSize`, to tell its size in squares). Ids, the scene it was on and anything that points at documents of that scene are left out.
 *
 * @param {object} data the region as plain data (region.toObject())
 */
export function regionConfigOf(data, gridSize = null) {
  return structuredClone({
    ...(Number(gridSize) > 0 ? { gridSize: Number(gridSize) } : {}),
    name: data.name ?? "",
    color: data.color,
    visibility: data.visibility,
    elevation: data.elevation,
    shapes: (data.shapes ?? []).map(({ type, hole, ...rest }) => ({ type, hole: hole === true, ...rest })),
    behaviors: (data.behaviors ?? []).map(behavior => ({ type: behavior.type, name: behavior.name ?? "", disabled: behavior.disabled === true, system: behavior.system ?? {} }))
  });
}

/**
 * The data of a new region made from a saved configuration, centered on a point.
 *
 * @param {object} config see regionConfigOf
 * @param {{x: number, y: number}} center where the middle of the region goes
 * @param {string|null} [level] the level of the scene it is placed on, if the scene has levels
 */
export function regionDataAt(config, center, level = null) {
  const middle = regionCenter(config.shapes) ?? center;
  const dx = center.x - middle.x;
  const dy = center.y - middle.y;
  const copy = structuredClone(config);
  delete copy.gridSize;   // only tells the size of a square, a new region has no use for it
  const { shapes, behaviors, ...rest } = copy;
  return { ...rest, shapes: shapes.map(shape => moved(shape, dx, dy)), behaviors, ...(level ? { levels: [level] } : {}) };
}

/**
 * The stored fields of a region item (data/item-region.mjs) from a configuration (regionConfigOf): a behavior of the system (the "step" behavior) becomes real fields with its actions, a behavior of any other type keeps its settings as they were in `other`.
 */
export function regionSystemOf(config) {
  const extra = {};
  if (config.visibility !== undefined) extra.visibility = config.visibility;
  if (config.elevation !== undefined) extra.elevation = config.elevation;
  return structuredClone({
    color: config.color ?? TRAP_REGION_COLOR,
    gridSize: Number(config.gridSize) > 0 ? Number(config.gridSize) : 100,
    shapes: config.shapes ?? [],
    behaviors: (config.behaviors ?? []).map(behavior => {
      const system = behavior.system ?? {};
      const own = { type: behavior.type, name: behavior.name ?? "", disabled: behavior.disabled === true };
      return behavior.type === REGION_BEHAVIOR_STEP
        ? { ...own, when: system.when ?? "crossed", who: system.who ?? "everyone", frequency: system.frequency ?? "always", pause: system.pause === true, actions: system.actions ?? [], other: {} }
        : { ...own, other: system };
    }),
    extra
  });
}

/** The configuration a region item stands for: what regionDataAt makes a region from (the name is the item's, added by the caller). The reverse of regionSystemOf. */
export function regionConfigFromSystem(system) {
  return structuredClone({
    gridSize: system.gridSize,
    color: system.color,
    ...(system.extra ?? {}),
    shapes: system.shapes ?? [],
    behaviors: (system.behaviors ?? []).map(behavior => ({
      type: behavior.type,
      name: behavior.name ?? "",
      disabled: behavior.disabled === true,
      system: behavior.type === REGION_BEHAVIOR_STEP
        ? { when: behavior.when, who: behavior.who, frequency: behavior.frequency, pause: behavior.pause === true, actions: behavior.actions ?? [] }
        : (behavior.other ?? {})
    }))
  });
}
