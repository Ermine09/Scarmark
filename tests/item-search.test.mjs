// The search of the Gear tab (rules/item-search.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { searchItems, containerPath } from "../module/rules/item-search.mjs";

const item = (id, name, type = "gear", system = {}) => ({ id, name, type, img: `${id}.svg`, system });
const items = [
  item("bag", "Backpack", "container"),
  item("pouch", "Pouch", "container", { container: "bag" }),
  item("rope", "Silk rope", "gear", { container: "pouch", tags: ["cord", "rope"] }),
  item("sword", "Short sword", "weapon"),
  item("scarf", "Šátek", "armor"),
  item("loc", "Head", "armorLocation"),
  item("act", "Strike", "action")
];

test("containerPath: the containers an item is in, the outermost first; none for an item on the person", () => {
  const byId = new Map(items.map(i => [i.id, i]));
  assert.deepStrictEqual(containerPath(items[2], byId), ["Backpack", "Pouch"]);
  assert.deepStrictEqual(containerPath(items[0], byId), []);
});

test("containerPath: a loop of containers ends where it closes", () => {
  const a = item("a", "A", "container", { container: "b" });
  const b = item("b", "B", "container", { container: "a" });
  const byId = new Map([a, b].map(i => [i.id, i]));
  assert.deepStrictEqual(containerPath(a, byId), ["B"]);
});

test("searchItems: finds items of every type, in containers inside containers, with their path", () => {
  assert.deepStrictEqual(searchItems(items, "o").map(r => r.id), ["pouch", "sword", "rope"]);
  assert.deepStrictEqual(searchItems(items, "pack").map(r => r.type), ["container"]);
  assert.deepStrictEqual(searchItems(items, "silk")[0], { id: "rope", name: "Silk rope", type: "gear", img: "rope.svg", path: ["Backpack", "Pouch"] });
});

test("searchItems: tags are searched too, every word must be found, accents do not matter", () => {
  assert.deepStrictEqual(searchItems(items, "cord").map(r => r.id), ["rope"]);
  assert.deepStrictEqual(searchItems(items, "silk cord").map(r => r.id), ["rope"]);
  assert.deepStrictEqual(searchItems(items, "silk sword").map(r => r.id), []);
  assert.deepStrictEqual(searchItems(items, "satek").map(r => r.id), ["scarf"]);
});

test("searchItems: nothing for an empty query, and body locations and library actions are left out", () => {
  assert.deepStrictEqual(searchItems(items, "  "), []);
  assert.deepStrictEqual(searchItems(items, "head"), []);
  assert.deepStrictEqual(searchItems(items, "strike"), []);
});
