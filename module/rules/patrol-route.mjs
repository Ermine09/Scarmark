/**
 * Patrol route finding (docs/PATROLS.md "Path"): A* over a grid of nodes spaced `cell` apart, anchored at the start, with eight neighbours. Whether a step is possible comes from the caller (`passable`, the wall, door and trap tests of the runner), so this module is pure. The found way is straightened: nodes the guard can skip are dropped, leaving the corners it has to turn at.
 */

/** A binary min-heap of [priority, value]. */
class Heap {
  #items = [];

  get size() { return this.#items.length; }

  push(priority, value) {
    const items = this.#items;
    items.push([priority, value]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][0] <= items[i][0]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }

  pop() {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        if (l < items.length && items[l][0] < items[smallest][0]) smallest = l;
        if (r < items.length && items[r][0] < items[smallest][0]) smallest = r;
        if (smallest === i) break;
        [items[smallest], items[i]] = [items[i], items[smallest]];
        i = smallest;
      }
    }
    return top[1];
  }
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Find a way from one point to another.
 *
 * @param {object} args
 * @param {{x: number, y: number}} args.from where the guard is (a centre)
 * @param {{x: number, y: number}} args.to where it wants to be
 * @param {number} args.cell the distance between nodes (a grid square)
 * @param {{minX: number, minY: number, maxX: number, maxY: number}} args.bounds where a centre may be
 * @param {(a: {x: number, y: number}, b: {x: number, y: number}) => boolean} args.passable whether the guard can walk the straight line a-b
 * @param {number} [args.maxNodes] how many nodes at most are opened before giving up
 * @returns {Array<{x: number, y: number}>|null} the points to walk to in order, the last being `to`; null when there is no way (or it is too far to look for)
 */
export function findRoute({ from, to, cell, bounds, passable, maxNodes = 1500 }) {
  if (passable(from, to)) return [to];
  const key = (i, j) => `${i},${j}`;
  const at = (i, j) => ({ x: from.x + i * cell, y: from.y + j * cell });
  const inside = p => p.x >= bounds.minX && p.x <= bounds.maxX && p.y >= bounds.minY && p.y <= bounds.maxY;
  const edges = new Map();
  const canStep = (a, b, ak, bk) => {
    const id = ak < bk ? `${ak}|${bk}` : `${bk}|${ak}`;
    if (!edges.has(id)) edges.set(id, passable(a, b));
    return edges.get(id);
  };
  const heuristic = p => Math.hypot(to.x - p.x, to.y - p.y);
  const best = new Map([[key(0, 0), 0]]);
  const parent = new Map();
  const closed = new Set();
  const open = new Heap();
  open.push(heuristic(from), [0, 0]);
  let opened = 0;
  while (open.size) {
    const [i, j] = open.pop();
    const k = key(i, j);
    if (closed.has(k)) continue;
    closed.add(k);
    const here = at(i, j);
    // Close enough to finish with a straight step to the goal.
    if (Math.hypot(to.x - here.x, to.y - here.y) < cell * 1.5 && (i !== 0 || j !== 0) && passable(here, to)) return straighten(from, rebuild(parent, k, at, to), passable);
    if (++opened > maxNodes) return null;
    for (const [di, dj] of NEIGHBOURS) {
      const ni = i + di;
      const nj = j + dj;
      const nk = key(ni, nj);
      if (closed.has(nk)) continue;
      const there = at(ni, nj);
      if (!inside(there) || !canStep(here, there, k, nk)) continue;
      const cost = best.get(k) + (di && dj ? Math.SQRT2 : 1) * cell;
      if (cost < (best.get(nk) ?? Infinity)) {
        best.set(nk, cost);
        parent.set(nk, k);
        open.push(cost + heuristic(there), [ni, nj]);
      }
    }
  }
  return null;
}

/** The nodes from the start to `k`, then the goal. */
function rebuild(parent, k, at, to) {
  const nodes = [];
  for (let current = k; current !== undefined && current !== "0,0"; current = parent.get(current)) {
    const [i, j] = current.split(",").map(Number);
    nodes.push(at(i, j));
  }
  return [...nodes.reverse(), to];
}

/** Drop every point the guard can walk past: from each point go to the farthest later one that is in a straight, passable line. */
function straighten(from, points, passable) {
  const result = [];
  let current = from;
  let index = 0;
  while (index < points.length) {
    let far = index;
    for (let k = points.length - 1; k > index; k--) {
      if (passable(current, points[k])) {
        far = k;
        break;
      }
    }
    result.push(points[far]);
    current = points[far];
    index = far + 1;
  }
  return result;
}
