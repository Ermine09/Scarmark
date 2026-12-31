/**
 * The drawing helpers of the patrols (helpers/pixi-shapes.mjs) against fake Graphics of both PIXI generations.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillCircle, strokeCircle, strokePath, fillSector, makeText } from "../module/helpers/pixi-shapes.mjs";

/** A fake Graphics that records its calls; `modern` gives it the PIXI 8 `circle` method (and chaining). */
function fake(modern) {
  const calls = [];
  const g = new Proxy({}, {
    get: (_, name) => {
      if (name === "calls") return calls;
      if (name === "circle" && !modern) return undefined;
      if (name === "beginFill" && modern) return undefined;
      return (...args) => { calls.push([name, ...args]); return g; };
    }
  });
  return g;
}
const names = g => g.calls.map(c => c[0]);

test("PIXI 7: fill and line styles are set first", () => {
  const g = fake(false);
  fillCircle(g, 1, 2, 3, 0xff0000, 0.5);
  strokeCircle(g, 1, 2, 3, 0x00ff00, 0.5);
  assert.deepEqual(names(g), ["beginFill", "drawCircle", "endFill", "lineStyle", "drawCircle", "lineStyle"]);
});

test("PIXI 8: a shape is drawn and then filled or stroked", () => {
  const g = fake(true);
  fillCircle(g, 1, 2, 3, 0xff0000, 0.5);
  strokeCircle(g, 1, 2, 3, 0x00ff00, 0.5);
  assert.deepEqual(names(g), ["circle", "fill", "circle", "stroke"]);
  assert.deepEqual(g.calls[1], ["fill", { color: 0xff0000, alpha: 0.5 }]);
});

test("strokePath: a line through the points, closed on request; fewer than two points draw nothing", () => {
  for (const modern of [false, true]) {
    const g = fake(modern);
    strokePath(g, [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }], true, 0xffffff, 1);
    assert.equal(g.calls.filter(c => c[0] === "lineTo").length, 3, "two segments and the way back");
    const empty = fake(modern);
    strokePath(empty, [{ x: 0, y: 0 }], false, 0xffffff, 1);
    assert.equal(empty.calls.length, 0);
  }
});

test("fillSector: a sector or, from 360 degrees, the whole disc; nothing for no width or length", () => {
  for (const modern of [false, true]) {
    const g = fake(modern);
    fillSector(g, { x: 0, y: 0 }, 90, 60, 100, 0xff0000, 0.2);
    const arc = g.calls.find(c => c[0] === "arc");
    assert.ok(Math.abs(arc[4] - 60 * Math.PI / 180) < 1e-9 && Math.abs(arc[5] - 120 * Math.PI / 180) < 1e-9);
    const full = fake(modern);
    fillSector(full, { x: 0, y: 0 }, 0, 360, 100, 0xff0000, 0.2);
    assert.deepEqual(full.calls.find(c => c[0] === "arc").slice(4), [0, Math.PI * 2]);
    const none = fake(modern);
    fillSector(none, { x: 0, y: 0 }, 0, 0, 100, 0, 1);
    fillSector(none, { x: 0, y: 0 }, 0, 90, 0, 0, 1);
    assert.equal(none.calls.length, 0);
  }
});

test("makeText: the argument style of PIXI 7, the options of PIXI 8", () => {
  const saved = globalThis.PIXI;
  try {
    globalThis.PIXI = { VERSION: "7.4.2", Text: class { constructor(...args) { this.args = args; } } };
    assert.deepEqual(makeText("A", { fontSize: 1 }).args, ["A", { fontSize: 1 }]);
    globalThis.PIXI = { VERSION: "8.6.0", Text: class { constructor(...args) { this.args = args; } } };
    assert.deepEqual(makeText("A", { fontSize: 1 }).args, [{ text: "A", style: { fontSize: 1 } }]);
  } finally {
    globalThis.PIXI = saved;
  }
});
