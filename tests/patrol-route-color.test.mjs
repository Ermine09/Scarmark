// A route keeps its colour (helpers/patrol-path.mjs): given with the first location, never changed by other routes, not copied with a path, written once for routes from before colours were stored.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { FLAGS } from "../module/constants.mjs";
import { addPathPoint, copyPath, ensureRouteColors, pathOf } from "../module/helpers/patrol-path.mjs";

/** A scene with tokens that keep their patrol flag in memory. */
function sceneOf(ids) {
  const tokens = ids.map(id => {
    const flags = {};
    const token = { id, flags, getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } };
    return token;
  });
  const scene = { tokens: Object.assign(tokens, {}) };
  tokens.forEach(token => { token.parent = scene; });
  return { scene, tokens };
}

test("the first location gives the route a colour nobody else on the scene has, and later locations keep it", async () => {
  const { tokens } = sceneOf(["a", "b", "c"]);
  for (const token of tokens) await addPathPoint(token, { x: 10, y: 10 });
  const colours = tokens.map(token => pathOf(token).color);
  assert.ok(colours.every(color => color !== null));
  assert.equal(new Set(colours).size, 3);
  await addPathPoint(tokens[1], { x: 20, y: 20 });
  assert.equal(pathOf(tokens[1]).color, colours[1], "another location does not recolour the route");
  assert.equal(pathOf(tokens[1]).points.length, 2);
  assert.deepEqual(tokens.map(token => pathOf(token).color).filter((color, i) => i !== 1), [colours[0], colours[2]], "nor do the others");
});

test("a route that is taken away and made again does not change the colours of the others", async () => {
  const { tokens } = sceneOf(["a", "b", "c"]);
  for (const token of tokens) await addPathPoint(token, { x: 1, y: 1 });
  const before = tokens.map(token => pathOf(token).color);
  tokens[0].flags[FLAGS.patrol] = undefined;
  assert.deepEqual([pathOf(tokens[1]).color, pathOf(tokens[2]).color], [before[1], before[2]]);
  await addPathPoint(tokens[0], { x: 1, y: 1 });
  assert.ok(![before[1], before[2]].includes(pathOf(tokens[0]).color), "the new one takes a colour not in use");
});

test("a copied path is a route of its own: it keeps its own colour", async () => {
  const { tokens } = sceneOf(["a", "b"]);
  await addPathPoint(tokens[0], { x: 5, y: 5 });
  await addPathPoint(tokens[1], { x: 9, y: 9 });
  const own = pathOf(tokens[1]).color;
  await copyPath(tokens[0], tokens[1]);
  assert.equal(pathOf(tokens[1]).color, own);
  assert.deepEqual(pathOf(tokens[1]).points, pathOf(tokens[0]).points);
  const { tokens: fresh } = sceneOf(["a", "b"]);
  await addPathPoint(fresh[0], { x: 5, y: 5 });
  await copyPath(fresh[0], fresh[1]);
  assert.notEqual(pathOf(fresh[1]).color, pathOf(fresh[0]).color, "a token with no route gets a colour of its own");
});

test("routes from before colours were stored keep the colour they showed, written once", async () => {
  const { scene, tokens } = sceneOf(["b", "a"]);
  for (const token of tokens) token.flags[FLAGS.patrol] = { path: { points: [{ x: 1, y: 1 }] } };
  assert.equal(await ensureRouteColors(scene), true);
  const colours = Object.fromEntries(tokens.map(token => [token.id, pathOf(token).color]));
  assert.ok(colours.a !== null && colours.b !== null && colours.a !== colours.b);
  assert.equal(await ensureRouteColors(scene), false, "nothing more to write");
  assert.deepEqual(tokens.map(token => pathOf(token).color), [colours.b, colours.a]);
});
