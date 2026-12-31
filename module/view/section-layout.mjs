/**
 * The layout of the Gear tab a player chose for one character: which categories are folded and where each one stands. Pure: the sheet (sheets/section-layout.mjs) reads and writes the user flag `gearLayout`, a JSON string of `{ [actorId]: { bands: [[[section id]]], folded: [section id] } }`.
 *
 * The tab is a list of bands, top to bottom. A band is one stack of one category over the whole width, or two stacks side by side, each a column of categories of its own: `[["b"], ["a", "c"]]` is B (tall) on the left with A over C on the right, `[["b"], ["a"]]` a plain pair, `[["c"]]` a category alone. Every category is a block of its own: a pair is only as wide as the two of them, the categories around it keep the whole width. A band with one stack never holds two categories (they would be two bands), and a band whose second stack is emptied becomes categories alone again.
 *
 * Older layouts stored `{ order, right }` (a listed category stands to the right of the one before it); they are read as bands.
 */

const ids = (list) => (Array.isArray(list) ? list.filter(id => typeof id === "string") : []);

/**
 * The bands in their canonical form: no empty stack, no category twice, a band that is only one stack of several categories split into bands of one.
 *
 * @param {string[][][]} bands
 * @returns {string[][][]}
 */
export function normalizeBands(bands) {
  const seen = new Set();
  const out = [];
  for (const band of Array.isArray(bands) ? bands : []) {
    const stacks = (Array.isArray(band) ? band : []).slice(0, 2).map(stack => ids(stack).filter(id => !seen.has(id) && seen.add(id))).filter(stack => stack.length);
    if (stacks.length === 2) out.push(stacks);
    else if (stacks.length === 1) out.push(...stacks[0].map(id => [[id]]));
  }
  return out;
}

/**
 * The bands of an old layout: a category listed in `right` joins the one before it when that one stands alone.
 *
 * @param {string[]} order
 * @param {string[]} right
 * @returns {string[][][]}
 */
export function bandsFromOrder(order, right) {
  const bands = [];
  for (const id of order) {
    const last = bands.at(-1);
    if (right.includes(id) && last?.length === 1 && last[0].length === 1) last.push([id]);
    else bands.push([[id]]);
  }
  return normalizeBands(bands);
}

/** The layout stored for an actor; a missing, damaged or foreign value is an empty layout. */
export function readLayout(raw, actorId) {
  let all;
  try { all = JSON.parse(raw || "{}"); } catch { all = {}; }
  const entry = all?.[actorId] ?? {};
  const bands = Array.isArray(entry.bands) ? normalizeBands(entry.bands) : bandsFromOrder(ids(entry.order), ids(entry.right));
  return { bands, folded: ids(entry.folded) };
}

/** The stored value with `layout` put in for the actor; the other actors' layouts stay as they were. */
export function writeLayout(raw, actorId, layout) {
  let all;
  try { all = JSON.parse(raw || "{}"); } catch { all = {}; }
  if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
  all[actorId] = { bands: normalizeBands(layout.bands), folded: layout.folded };
  return JSON.stringify(all);
}

/**
 * The bands the sections are shown in: the saved bands (what is not on the sheet any more leaves them), and a section that is not saved yet as a band of its own right after the band of the one before it in the default order. Of the sections that are not saved yet the empty ones go last (a category the player placed stays where it was put, empty or not).
 *
 * @param {string[][][]} saved the saved bands
 * @param {string[]} sectionIds the sections on the sheet, in their default order
 * @param {string[]} emptyIds the ones among them that list nothing
 * @returns {string[][][]}
 */
export function arrangeBands(saved, sectionIds, emptyIds = []) {
  const bands = normalizeBands(saved.map(band => band.map(stack => stack.filter(id => sectionIds.includes(id)))));
  const known = new Set(bands.flat(2));
  const fresh = [];
  sectionIds.forEach((id, index) => {
    if (known.has(id)) return;
    const before = sectionIds.slice(0, index).reverse().find(other => known.has(other) || fresh.includes(other));
    fresh.push(id);
    if (emptyIds.includes(id)) return;
    const at = before === undefined ? 0 : bands.findIndex(band => band.some(stack => stack.includes(before))) + 1;
    bands.splice(at, 0, [[id]]);
    known.add(id);
  });
  // The empty new ones go last, in their order.
  for (const id of fresh) if (!known.has(id)) bands.push([[id]]);
  return bands;
}

/** `folded` with `id` added when it is not in it, taken out when it is. */
export function toggleFolded(folded, id) {
  return folded.includes(id) ? folded.filter(other => other !== id) : [...folded, id];
}

const withoutId = (bands, id) => normalizeBands(bands.map(band => band.map(stack => stack.filter(other => other !== id))));

/** Where a category stands: the index of its band, of its stack and in the stack; null when it is not there. */
function locate(bands, id) {
  for (let b = 0; b < bands.length; b++) {
    for (let s = 0; s < bands[b].length; s++) {
      const i = bands[b][s].indexOf(id);
      if (i >= 0) return { b, s, i };
    }
  }
  return null;
}

/**
 * What a drop on a category would do, once the dragged one has left its place: `alone` (the target stands alone in its band: above or below it as a band of its own, or beside it as a pair) or `stack` (the target is in a band of two stacks: above or below it in its stack); null when there is no such drop.
 *
 * @param {{bands: string[][][]}} layout
 * @param {string} id the dragged category
 * @param {string} targetId
 * @returns {"alone"|"stack"|null}
 */
export function dropKind({ bands }, id, targetId) {
  if (id === targetId) return null;
  const rest = withoutId(bands, id);
  const at = locate(rest, targetId);
  if (!at) return null;
  return rest[at.b].length === 1 ? "alone" : "stack";
}

/**
 * The layout after `id` was dropped on the category `targetId`. Standing alone, the target takes it above (`before`) or below (`after`) as a band of its own, or beside it (`left`: `id | target`, `right`: `target | id`) as a pair. In a band of two stacks the target takes it above or below it in its stack (`left` counts as `before`, `right` as `after`).
 *
 * @param {{bands: string[][][], folded?: string[]}} layout
 * @param {string} id the dragged category
 * @param {string} targetId
 * @param {"before"|"after"|"left"|"right"} zone
 */
export function dropOnSection(layout, id, targetId, zone) {
  const kind = dropKind(layout, id, targetId);
  if (!kind) return { ...layout, bands: normalizeBands(layout.bands) };
  const rest = withoutId(layout.bands, id);
  const at = locate(rest, targetId);
  const band = rest[at.b];
  if (kind === "alone") {
    if (zone === "left" || zone === "right") rest[at.b] = zone === "right" ? [[targetId], [id]] : [[id], [targetId]];
    else rest.splice(zone === "before" ? at.b : at.b + 1, 0, [[id]]);
  } else {
    band[at.s].splice(zone === "before" || zone === "left" ? at.i : at.i + 1, 0, id);
  }
  return { ...layout, bands: normalizeBands(rest) };
}

/**
 * The layout after `id` was dropped above (`before`) or below (`after`) the whole band of `targetId`, as a band of its own.
 *
 * @param {{bands: string[][][], folded?: string[]}} layout
 * @param {string} id
 * @param {string} targetId
 * @param {"before"|"after"} zone
 */
export function dropOnBand(layout, id, targetId, zone) {
  if (id === targetId) return { ...layout, bands: normalizeBands(layout.bands) };
  const rest = withoutId(layout.bands, id);
  const at = locate(rest, targetId);
  if (!at) return { ...layout, bands: normalizeBands(layout.bands) };
  rest.splice(zone === "before" ? at.b : at.b + 1, 0, [[id]]);
  return { ...layout, bands: normalizeBands(rest) };
}

/** The height of the strip at the top and bottom of a pair that drops above or below the whole of it, in pixels. */
const PAIR_EDGE = 24;
/** The height of the previewed place above or below a block, in pixels. */
const STRIP = 28;

const span = (rects) => {
  const left = Math.min(...rects.map(r => r.left)), right = Math.max(...rects.map(r => r.right));
  const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
  return { left, right, top, bottom };
};
const away = (y, r) => Math.max(r.top - y, y - r.bottom, 0);
const nearestBy = (list, y, rectOf) => list.reduce((best, item) => (!best || away(y, rectOf(item)) < away(y, rectOf(best)) ? item : best), null);
const strip = (r, zone) => ({ left: r.left, right: r.right, top: (zone === "before" ? r.top : r.bottom) - STRIP / 2, bottom: (zone === "before" ? r.top : r.bottom) + STRIP / 2 });

/**
 * Where a drag at a point would put the dragged category. Every point of the tab has an answer, except over the dragged category itself.
 *
 * @param {{id: string, rect: {left: number, right: number, top: number, bottom: number}}[][][]} rows the bands as they stand on the screen
 * @param {{x: number, y: number}} point
 * @param {string} dragged
 * @returns {{target: string, zone: "before"|"after"|"left"|"right", band: boolean, preview: object}|null} band: above or below a whole band (dropOnBand), else dropOnSection
 */
export function dropPlace(rows, { x, y }, dragged) {
  const inside = (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  if (rows.flat(2).some(s => s.id === dragged && inside(s.rect))) return null;
  const left = rows.map(row => row.map(stack => stack.filter(s => s.id !== dragged)).filter(stack => stack.length)).filter(row => row.length);
  if (!left.length) return null;
  const rectOf = (row) => span(row.flat().map(s => s.rect));
  const full = span(left.flat(2).map(s => s.rect));
  const row = nearestBy(left, y, rectOf);
  const box = rectOf(row);
  const whole = (zone) => ({ target: row[0][0].id, zone, band: true, preview: strip({ ...box, left: full.left, right: full.right }, zone) });
  if (row.length === 2) {
    if (y < box.top + PAIR_EDGE) return whole("before");
    if (y > box.bottom - PAIR_EDGE) return whole("after");
    const [a, b] = row.map(stack => span(stack.map(s => s.rect)));
    const stack = row[x > (a.right + b.left) / 2 ? 1 : 0];
    const section = nearestBy(stack, y, s => s.rect);
    const zone = y > (section.rect.top + section.rect.bottom) / 2 ? "after" : "before";
    return { target: section.id, zone, band: false, preview: strip(section.rect, zone) };
  }
  const section = row[0][0];
  const edge = Math.min((box.bottom - box.top) / 4, 32);
  if (y < box.top + edge) return whole("before");
  if (y > box.bottom - edge) return whole("after");
  const zone = x > (box.left + box.right) / 2 ? "right" : "left";
  const middle = (full.left + full.right) / 2;
  return { target: section.id, zone, band: false, preview: { top: box.top, bottom: box.bottom, left: zone === "left" ? full.left : middle, right: zone === "left" ? middle : full.right } };
}
