// inventoryDestination (sheets/inventory-drop.mjs): where a drag-and-drop of an inventory item should land, or null to let Foundry's own drop (a sort within the same list) apply.
import { test } from "node:test";
import assert from "node:assert";
import { inventoryDestination } from "../module/sheets/inventory-drop.mjs";

/** The two `.closest()` calls the function makes, faked by selector: the drop zone (".tab.gear, .tab.containers") and the container block, pouch row, pouch heading or stored item under the pointer (BOX_UNDER_POINTER). */
const BOX_UNDER_POINTER = "[data-box-id], .nested-box[data-item-id], .nested-item[data-item-id], .container-block[data-item-id]";
const dropAt = ({ zone, block } = {}) => ({
  closest(selector) {
    if (selector === ".tab.gear, .tab.containers") return zone ?? null;
    if (selector === BOX_UNDER_POINTER) return block ?? null;
    return null;
  }
});
const zoneEl = (cls) => ({ matches: (selector) => selector === cls });
const blockEl = (dataset, cls = "") => ({ dataset, matches: (selector) => selector === cls });

const sheetOf = (document) => ({ document, element: { contains: () => true } });
const withContents = (items) => Object.defineProperty(items, "contents", { get: () => [...items.values()] });
const actor = (uuid, { type = "character", items = new Map() } = {}) => ({ documentName: "Actor", uuid, type, isOwner: true, items: withContents(items) });
const item = (parent, { type = "gear", container = "" } = {}) => ({ parent, type, system: { container } });

test("a drop outside the Gear or Containers tab, or of an item that is not kept in the inventory: the default drop applies (null)", () => {
  const mara = actor("Actor.mara");
  assert.strictEqual(inventoryDestination(sheetOf(mara), { target: dropAt() }, item(mara)), null, "not over a tab");
  assert.strictEqual(inventoryDestination(sheetOf(mara), { target: dropAt({ zone: zoneEl(".tab.gear") }) }, item(mara, { type: "skill" })), null, "a skill is not an inventory item");
});

test("reordering within the same actor and the same place (top level, or the container it is already in) is left to the default sort: null", () => {
  const bag = { id: "bag", type: "container" };
  const mara = actor("Actor.mara", { items: new Map([["bag", bag]]) });
  // Dropped on another top-level row of the Gear tab (no container block under the pointer): still top level, same actor.
  const rope = item(mara, { type: "gear", container: "" });
  assert.strictEqual(inventoryDestination(sheetOf(mara), { target: dropAt({ zone: zoneEl(".tab.gear") }) }, rope), null);
  // Dropped on another item stored in the SAME bag it is already in (the block resolves to that bag, the item's own place stays "bag").
  const coin = item(mara, { type: "gear", container: "bag" });
  assert.strictEqual(inventoryDestination(sheetOf(mara), { target: dropAt({ zone: zoneEl(".tab.containers"), block: blockEl({ itemId: "bag" }) }) }, coin), null);
});

test("moving to a DIFFERENT container on the same actor still returns a destination (the same-place guard only blocks a true no-op)", () => {
  const bag = { id: "bag", type: "container" };
  const chest = { id: "chest", type: "container" };
  const mara = actor("Actor.mara", { items: new Map([["bag", bag], ["chest", chest]]) });
  const coin = item(mara, { type: "gear", container: "bag" });
  const into = inventoryDestination(sheetOf(mara), { target: dropAt({ zone: zoneEl(".tab.containers"), block: blockEl({ itemId: "chest" }) }) }, coin);
  assert.deepStrictEqual([into.source, into.target, into.place], [mara, mara, "chest"]);
});

test("on a Container actor's OWN sheet, dropping an item onto one of its stored containers still stores it there (unaffected by the same-place guard)", () => {
  const bag = { id: "bag", type: "container" };
  const chestActor = actor("Actor.chest", { type: "container", items: new Map([["bag", bag]]) });
  const rope = item(chestActor, { type: "gear", container: "" });
  const stash = inventoryDestination(sheetOf(chestActor), { target: dropAt({ zone: zoneEl(".tab.gear"), block: blockEl({ itemId: "bag" }) }) }, rope);
  assert.strictEqual(stash.place, "bag");
});

test("in a nested pouch: a drop on another pouch row, on its heading, or on an item stored in it lands in that pouch, not in the outer container", () => {
  const pack = { id: "pack", type: "container", system: { container: "" } };
  const pouch = { id: "pouch", type: "container", system: { container: "pack" } };
  const purse = { id: "purse", type: "container", system: { container: "pack" } };
  const mara = actor("Actor.mara", { items: new Map([["pack", pack], ["pouch", pouch], ["purse", purse], ["gem", { id: "gem", type: "gear", system: { container: "pouch" } }]]) });
  const coin = item(mara, { type: "gear", container: "pouch" });
  const zone = zoneEl(".tab.containers");
  const dest = (block) => inventoryDestination(sheetOf(mara), { target: dropAt({ zone, block }) }, coin)?.place;
  assert.strictEqual(dest(blockEl({ itemId: "purse" }, ".nested-box[data-item-id]")), "purse", "on the other pouch row");
  assert.strictEqual(dest(blockEl({ boxId: "purse" })), "purse", "on a heading of the other pouch");
  assert.strictEqual(dest(blockEl({ itemId: "gem" }, ".nested-item[data-item-id]")), undefined, "on an item stored in its own pouch: nothing moves, the default sort applies");
  assert.strictEqual(dest(blockEl({ itemId: "pack" })), "pack", "on the outer container: it goes there");
});

test("on the Gear tab, an item dropped on a row of the Containers section goes into that container; a container dropped there is left to the sort", () => {
  const bag = { id: "bag", type: "container", system: { container: "" } };
  const sack = { id: "sack", type: "container", system: { container: "" } };
  const mara = actor("Actor.mara", { items: new Map([["bag", bag], ["sack", sack]]) });
  const row = blockEl({ itemId: "bag" });
  const zone = zoneEl(".tab.gear");
  const target = { closest: selector => (selector === ".tab.gear, .tab.containers" ? zone : selector === '[data-layout-section="containers"] [data-item-id]' ? row : null) };
  const dest = inventoryDestination(sheetOf(mara), { target }, item(mara));
  assert.deepStrictEqual([dest.place, dest.mark], ["bag", row]);
  assert.strictEqual(inventoryDestination(sheetOf(mara), { target }, item(mara, { type: "container" })), null);
});
