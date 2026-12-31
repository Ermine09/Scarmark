// A container takes no more than its capacity (rules/inventory.mjs fullContainer, helpers/inventory.mjs refuseOverfilling).
import { resetStubState } from "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { fullContainer } from "../module/rules/index.mjs";
import { refuseOverfilling, repack } from "../module/helpers/inventory.mjs";

globalThis.foundry.utils ??= {};
globalThis.foundry.utils.getProperty ??= (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

const item = (id, type, weight, container = "", extra = {}) => ({ id, type, system: { weight, quantity: 1, container, ...extra } });
const items = [
  item("pack", "container", 1, "", { maxCapacity: 10 }),
  item("pouch", "container", 1, "pack", { maxCapacity: 5 }),
  item("coins", "gear", 4, "pouch"),
  item("rope", "gear", 5),
  item("free", "container", 0, "", { maxCapacity: null })
];

test("fullContainer: up to the capacity fits; a pouch also weighs on the backpack; what is inside already adds nothing", () => {
  assert.strictEqual(fullContainer(items, "pack", 5), null);
  assert.strictEqual(fullContainer(items, "pack", 5.1)?.id, "pack");
  assert.strictEqual(fullContainer(items, "pouch", 1.5)?.id, "pouch");
  assert.strictEqual(fullContainer([...items, item("brick", "gear", 5, "pack")], "pouch", 1)?.id, "pack");
  assert.strictEqual(fullContainer([...items, item("brick", "gear", 20, "pack")], "pouch", 2, "brick")?.id, "pouch");
  assert.strictEqual(fullContainer(items, "free", 1000), null);
  assert.strictEqual(fullContainer(items, "", 1000), null);
});

test("an update that does not fit is refused with a notice; taking out, a fitting move and a repack pass", () => {
  const actor = { documentName: "Actor", items: { contents: items } };
  const on = (id) => ({ ...items.find(i => i.id === id), parent: actor });
  const update = (id, system, options) => refuseOverfilling(on(id), { system }, options);
  resetStubState();
  assert.strictEqual(update("rope", { container: "pack" }), true);
  assert.strictEqual(update("rope", { container: "pouch" }), false);
  assert.strictEqual(update("coins", { quantity: 2 }), false);
  assert.strictEqual(update("coins", { quantity: 2 }, { scarmarkRepack: true }), true);
  assert.strictEqual(update("coins", { container: "" }), true);
  assert.strictEqual(update("rope", { quantity: 9 }), true);
});

test("a polearm goes into no container, however much room there is", () => {
  const pike = { ...item("pike", "weapon", 0, "", {}), name: "Pike", flags: { scarmark: { polearm: true } } };
  const actor = { documentName: "Actor", items: { contents: [...items, pike] } };
  assert.strictEqual(refuseOverfilling({ ...pike, parent: actor }, { system: { container: "free" } }), false);
  assert.strictEqual(refuseOverfilling({ ...pike, flags: { scarmark: { polearm: false } }, parent: actor }, { system: { container: "free" } }), true);
  const stored = { ...pike, system: { ...pike.system, container: "free" }, parent: actor };
  assert.strictEqual(refuseOverfilling(stored, { system: { container: "" } }), true);
});

test("repack gives a fresh, writable options object each time (Foundry writes parent into the options of an update)", () => {
  const first = repack();
  assert.strictEqual(first.scarmarkRepack, true);
  first.parent = {};
  assert.strictEqual(Object.isExtensible(first), true);
  assert.strictEqual(repack().parent, undefined);
});
