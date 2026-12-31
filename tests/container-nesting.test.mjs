// A container stored in a container is shown inside it, not as a row of its own: on the Gear tab as a child under the backpack, on the Containers tab at the end of the block of the container that holds it, with its own items under it.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { containerRows } from "../module/view/inventory-view.mjs";
import { containerBlocks, inventoryLists } from "../module/view/actor-view.mjs";
import { createRenderer } from "./support/render.mjs";
import { INVENTORY_TYPES } from "../module/config/index.mjs";

const item = (id, type, name, container = "", extra = {}) => ({ id, type, name, img: "", sort: 0, system: { container, quantity: 1, weight: 0.1, totalWeight: 0.1, carried: true, notes: "", maxCapacity: 10, ...extra } });

// Gear tab: backpack (waterskin, purse, purse 2), bandolier.
const gearTab = [
  item("bp", "container", "Backpack"),
  item("ws", "gear", "Waterskin", "bp"),
  item("pu", "container", "Purse", "bp"),
  item("p2", "container", "Purse 2", "bp"),
  item("co", "gear", "Coin", "pu"),
  item("bd", "container", "Bandolier")
];

test("Gear tab: the containers only, as a tree: a container inside a container is listed under it, one step in", () => {
  const rows = containerRows(gearTab);
  assert.deepStrictEqual(rows.map(row => [row.name, row.depth]), [["Backpack", 0], ["Purse", 1], ["Purse 2", 1], ["Bandolier", 0]]);
});

test("every storable item type has the `container` field, or Foundry drops the update that stores it", async () => {
  for (const type of INVENTORY_TYPES) {
    const { default: Model } = await import(`../module/data/item-${type}.mjs`);
    assert.ok("container" in Model.defineSchema(), `item-${type}.mjs has no container field`);
  }
});

// Containers tab: a purse with two coins, and a very small purse (with a coin) in it.
const tab = [
  item("pu", "container", "Purse"),
  item("m1", "gear", "Money", "pu"),
  item("m2", "gear", "Money", "pu"),
  item("sp", "container", "Very small purse", "pu"),
  item("m3", "gear", "Money", "sp")
];

test("Containers tab: nested containers come after the items of the block, each with its own items", () => {
  const blocks = containerBlocks(tab);
  assert.deepStrictEqual(blocks.map(block => block.name), ["Purse"]);
  const [purse] = blocks;
  assert.deepStrictEqual(purse.contents.map(i => i.id), ["m1", "m2"]);
  assert.deepStrictEqual(purse.nested.map(box => [box.name, box.depth, box.contents.map(i => i.id)]), [["Very small purse", 1, ["m3"]]]);
  assert.strictEqual(purse.isEmpty, false);
});

test("Containers tab: an empty container is empty, one that holds only a container is not", () => {
  assert.strictEqual(containerBlocks([item("a", "container", "A")])[0].isEmpty, true);
  assert.strictEqual(containerBlocks([item("a", "container", "A"), item("b", "container", "B", "a")])[0].isEmpty, false);
});

test("Containers tab: the rendered order is the items, then the nested container, then what is in it", () => {
  const items = tab.map(i => ({ ...i, system: { ...i.system, usable: false, consumable: false } }));
  const html = createRenderer().render("systems/scarmark/templates/actor/parts/containers.hbs", { tab: { active: true }, isOwner: true, containers: containerBlocks(items) });
  const names = [...html.matchAll(/<span class="name-text">([^<]*)<\/span>/g)].map(match => match[1]);
  assert.deepStrictEqual(names, ["Money", "Money", "Very small purse", "Money"]);
  assert.match(html, /nested-box/);
  assert.match(html, /nested-item/);
});

// Carried: a container inside a container that is not carried is not carried either, whatever its own flag says.
const carriedTab = (backpack, purse) => [
  item("bp", "container", "Backpack", "", { carried: backpack }),
  item("pu", "container", "Purse", "bp", { carried: purse }),
  item("co", "gear", "Coin", "pu")
];

test("Gear tab: a purse in a backpack that is not carried does not show as carried", () => {
  const byName = (items) => Object.fromEntries(containerRows(items).map(row => [row.name, row.carried]));
  assert.deepStrictEqual(byName(carriedTab(false, true)), { Backpack: false, Purse: false });
  assert.deepStrictEqual(byName(carriedTab(true, true)), { Backpack: true, Purse: true });
  assert.deepStrictEqual(byName(carriedTab(true, false)), { Backpack: true, Purse: false });
});

test("Containers tab: the nested container and what is in it are dimmed when the container above is not carried", () => {
  const render = (items) => createRenderer().render("systems/scarmark/templates/actor/parts/containers.hbs", { tab: { active: true }, isOwner: true, containers: containerBlocks(items.map(i => ({ ...i, system: { ...i.system, usable: false, consumable: false } }))) });
  const off = render(carriedTab(false, true));
  assert.match(off, /class="gear-entry nested-box not-carried"/);
  assert.match(off, /class="gear-entry nested-item not-carried"/);
  const on = render(carriedTab(true, true));
  assert.doesNotMatch(on, /nested-box not-carried/);
  assert.doesNotMatch(on, /nested-item not-carried/);
});

test("what a container holds is grouped by the inventory categories, in their order; consumable gear and runes go to Consumables", () => {
  const items = [
    item("box", "container", "Bag"),
    item("w", "weapon", "Knife", "box"),
    item("p", "gear", "Potion", "box", { consumable: true, rune: true }),
    item("g", "gear", "Rope", "box")
  ];
  assert.deepStrictEqual(containerBlocks(items)[0].groups.map(group => [group.label, group.items.map(i => i.id)]), [
    ["SCARMARK.Gear.categoryGear", ["g"]],
    ["SCARMARK.Gear.categoryConsumables", ["p"]],
    ["SCARMARK.Gear.categoryWeapons", ["w"]]
  ]);
  const lists = inventoryLists([item("p", "gear", "Potion", "", { consumable: true }), item("g", "gear", "Rope")]);
  assert.deepStrictEqual([lists.gearItems.map(i => i.id), lists.consumableItems.map(i => i.id)], [["g"], ["p"]]);
  const weighed = inventoryLists([{ ...item("a", "gear", "Rope"), system: { container: "", totalWeight: 1.5 } }, { ...item("b", "gear", "Tent"), system: { container: "", totalWeight: 2 } }]);
  assert.deepStrictEqual([weighed.sectionWeight.gearItems, weighed.sectionWeight.weaponItems], [3.5, 0], "each section header shows the weight of its list");
});
