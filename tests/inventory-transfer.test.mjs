// containerTransfer and runLocked against small in-memory actors: the move, the checks, the undo when a step fails.
import { test } from "node:test";
import assert from "node:assert";

const warnings = [];
let counter = 0;
globalThis.game = { i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` } };
globalThis.ui = { notifications: { info() {}, warn: (m) => warnings.push(m), error() {} } };
globalThis.foundry = { utils: { randomID: () => `new${++counter}` } };

const { containerTransfer, runLocked, getContainer, clearStaleContainer, splitOneUnit, mergeStacks } = await import("../module/helpers/inventory.mjs");

class Items extends Map {
  get contents() { return [...this.values()]; }
  map(fn) { return this.contents.map(fn); }
}

class FakeItem {
  constructor(data, parent) { this.data = structuredClone(data); this.parent = parent; }
  get id() { return this.data._id; }
  get type() { return this.data.type; }
  get name() { return this.data.name; }
  get system() { return this.data.system; }
  toObject() { return structuredClone(this.data); }
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((o, k) => o[k], this.data)[last] = value;
    }
  }
}

class FakeActor {
  constructor(uuid, items = []) {
    this.uuid = uuid;
    this.isOwner = true;
    this.items = new Items();
    this.failCreate = false;
    this.failDelete = false;
    for (const data of items) this.items.set(data._id, new FakeItem(data, this));
  }
  async createEmbeddedDocuments(_type, datas) {
    if (this.failCreate) throw new Error("create failed");
    // Real Foundry assigns a new id when the data carries none (stackCopyOf drops it on purpose).
    const created = datas.map(data => new FakeItem({ ...data, _id: data._id ?? globalThis.foundry.utils.randomID() }, this));
    for (const item of created) this.items.set(item.id, item);
    return created;
  }
  async deleteEmbeddedDocuments(_type, ids) {
    if (this.failDelete) throw new Error("delete failed");
    for (const id of ids) this.items.delete(id);
  }
}

const doc = (id, type, name, system = {}) => ({ _id: id, type, name, system: { quantity: 1, container: "", carried: false, ...system } });
const bagWithCoin = () => [doc("bag", "container", "Bag"), doc("coin", "gear", "Coin", { container: "bag", quantity: 4 }), doc("rope", "gear", "Rope")];

test("a container moves with its contents: new ids, references remapped, carried, source emptied", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b", [doc("x", "container", "Sack")]);
  await containerTransfer(source, target, "bag", "x");
  assert.deepStrictEqual([...source.items.keys()], ["rope"]);
  const moved = target.items.contents.filter(i => i.id !== "x");
  assert.deepStrictEqual(moved.map(i => [i.name, i.system.carried]), [["Bag", true], ["Coin", true]]);
  const bag = moved.find(i => i.name === "Bag");
  const coin = moved.find(i => i.name === "Coin");
  assert.strictEqual(bag.system.container, "x", "a container with no container in it may go into a top-level container (a pouch in a backpack)");
  assert.strictEqual(coin.system.container, bag.id);
  assert.strictEqual(coin.system.quantity, 4);
});

test("an item goes into a container of the target", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b", [doc("x", "container", "Sack")]);
  await containerTransfer(source, target, "rope", "x");
  assert.ok(!source.items.has("rope"));
  const rope = target.items.contents.find(i => i.name === "Rope");
  assert.strictEqual(rope.system.container, "x");
});

test("within one actor the item only changes container and is carried", async () => {
  const actor = new FakeActor("Actor.a", [...bagWithCoin(), doc("sack", "container", "Sack")]);
  await containerTransfer(actor, actor, "rope", "sack");
  assert.deepStrictEqual([actor.items.get("rope").system.container, actor.items.get("rope").system.carried], ["sack", true]);
  await containerTransfer(actor, actor, "coin", "");
  assert.strictEqual(actor.items.get("coin").system.container, "");
});

test("a missing item or target container throws and changes nothing", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b");
  await assert.rejects(containerTransfer(source, target, "nope"), /missingItem/);
  await assert.rejects(containerTransfer(source, target, "rope", "ghost"), /noTargetContainer/);
  assert.strictEqual(source.items.size, 3);
  assert.strictEqual(target.items.size, 0);
});

test("if creating the copies fails the source is untouched", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b");
  target.failCreate = true;
  await assert.rejects(containerTransfer(source, target, "bag"), /create failed/);
  assert.strictEqual(source.items.size, 3);
  assert.strictEqual(target.items.size, 0);
});

test("if deleting the source fails the copies are removed again", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b");
  source.failDelete = true;
  await assert.rejects(containerTransfer(source, target, "bag"), /delete failed/);
  assert.strictEqual(source.items.size, 3);
  assert.strictEqual(target.items.size, 0);
});

test("if the undo fails too, the move is reported as failed and the source keeps its items", async () => {
  const source = new FakeActor("Actor.a", bagWithCoin());
  const target = new FakeActor("Actor.b");
  source.failDelete = true;
  target.failDelete = true;
  const quiet = console.error;
  console.error = () => {};
  try {
    await assert.rejects(containerTransfer(source, target, "bag"), /moveFailed/);
  } finally {
    console.error = quiet;
  }
  assert.strictEqual(source.items.size, 3, "nothing is lost");
});

test("runLocked: one change at a time per actor, owner only, errors are reported not thrown", async () => {
  const actor = new FakeActor("Actor.lock");
  let release;
  const first = runLocked([actor], () => new Promise(resolve => { release = resolve; }));
  warnings.length = 0;
  assert.strictEqual(await runLocked([actor], async () => "second"), undefined);
  assert.deepStrictEqual(warnings, ["SCARMARK.Inventory.busy"]);
  release("done");
  assert.strictEqual(await first, "done");
  assert.strictEqual(await runLocked([actor], async () => "third"), "third");
  actor.isOwner = false;
  assert.strictEqual(await runLocked([actor], async () => "no"), undefined);
});

test("getContainer and clearStaleContainer", () => {
  const actor = new FakeActor("Actor.a", bagWithCoin());
  assert.strictEqual(getContainer(actor, "bag").name, "Bag");
  assert.strictEqual(getContainer(actor, "coin"), null);
  const stale = { system: { container: "gone" }, parent: { documentName: "Actor", items: actor.items }, updateSource(changes) { this.system.container = changes["system.container"]; } };
  clearStaleContainer(stale, {}, {});
  assert.strictEqual(stale.system.container, "");
  const kept = { system: { container: "bag" }, parent: { documentName: "Actor", items: actor.items }, updateSource() { throw new Error("must not change"); } };
  clearStaleContainer(kept, {}, {});
  const keepId = { system: { container: "gone" }, parent: { documentName: "Actor", items: actor.items }, updateSource() { throw new Error("must not change"); } };
  clearStaleContainer(keepId, {}, { keepId: true });
});

test("splitOneUnit: exactly one unit of a stack splits off into its own item, for a change that must land on one physical thing", async () => {
  const twoKnives = doc("knife", "weapon", "Demo knife", { quantity: 2 });
  const actor = new FakeActor("Actor.a", [twoKnives]);
  const copy = await splitOneUnit(actor, "knife");
  assert.strictEqual(copy.name, "Demo knife");
  assert.strictEqual(copy.system.quantity, 1);
  assert.notStrictEqual(copy.id, "knife", "a new item, not the original");
  assert.strictEqual(actor.items.get("knife").system.quantity, 1, "one unit stays on the original");
  assert.strictEqual(actor.items.size, 2);
});

test("splitOneUnit: an item that already has quantity 1, or does not stack, is returned unchanged (nothing to split)", async () => {
  const actor = new FakeActor("Actor.a", [doc("sword", "weapon", "Lone sword", { quantity: 1 }), doc("talent", "skill", "Awareness", { quantity: 1 })]);
  assert.strictEqual((await splitOneUnit(actor, "sword")).id, "sword");
  assert.strictEqual((await splitOneUnit(actor, "talent")).id, "talent");
  assert.strictEqual(actor.items.size, 2, "nothing new was created");
});

test("splitOneUnit: the no-op case needs no lock at all, so it works even on an actor the caller does not own (nothing is about to change)", async () => {
  const bareActor = { items: new Map([["sword", { id: "sword", type: "weapon", system: { quantity: 1 } }]]) };
  const result = await splitOneUnit(bareActor, "sword");
  assert.strictEqual(result.id, "sword");
});

test("splitOneUnit: if creating the new item fails, the original keeps its full quantity", async () => {
  const twoKnives = doc("knife", "weapon", "Demo knife", { quantity: 2 });
  const actor = new FakeActor("Actor.a", [twoKnives]);
  actor.failCreate = true;
  await assert.rejects(splitOneUnit(actor, "knife"), /create failed/);
  assert.strictEqual(actor.items.get("knife").system.quantity, 2);
  assert.strictEqual(actor.items.size, 1);
});

test("nesting: a pouch with its items goes into a backpack, and a purse does not go into the pouch that is in the backpack", async () => {
  const source = new FakeActor("Actor.a", [doc("pouch", "container", "Pouch"), { ...doc("gem", "gear", "Gem"), system: { container: "pouch", carried: true, quantity: 1 } }, doc("purse", "container", "Purse")]);
  const target = new FakeActor("Actor.b", [doc("pack", "container", "Backpack")]);
  await containerTransfer(source, target, "pouch", "pack");
  const pouch = target.items.contents.find(i => i.name === "Pouch");
  const gem = target.items.contents.find(i => i.name === "Gem");
  assert.deepStrictEqual([pouch.system.container, gem.system.container], ["pack", pouch.id], "backpack - pouch - gem");
  await containerTransfer(source, target, "purse", pouch.id);
  assert.strictEqual(target.items.contents.find(i => i.name === "Purse").system.container, "", "backpack - pouch - purse is too deep: the purse lands at the top level");
});

test("nesting: a pouch that holds a purse does not go into a backpack, and nothing goes into itself or into what it holds", async () => {
  const source = new FakeActor("Actor.a", [doc("pouch", "container", "Pouch"), { ...doc("purse", "container", "Purse"), system: { container: "pouch", carried: true, quantity: 1 } }]);
  const target = new FakeActor("Actor.b", [doc("pack", "container", "Backpack")]);
  await containerTransfer(source, target, "pouch", "pack");
  const pouch = target.items.contents.find(i => i.name === "Pouch");
  const purse = target.items.contents.find(i => i.name === "Purse");
  assert.deepStrictEqual([pouch.system.container, purse.system.container], ["", pouch.id], "the pouch comes with the purse, at the top level");
  const same = new FakeActor("Actor.c", [doc("pouch", "container", "Pouch"), { ...doc("purse", "container", "Purse"), system: { container: "pouch", carried: true, quantity: 1 } }]);
  await containerTransfer(same, same, "pouch", "pouch");
  await containerTransfer(same, same, "pouch", "purse");
  assert.deepStrictEqual([same.items.get("pouch").system.container, same.items.get("purse").system.container], ["", "pouch"]);
});


const nails = (id, quantity) => doc(id, "gear", "Nails", { quantity });

test("mergeStacks: identical stacks become one with the sum of the quantities", async () => {
  const actor = new FakeActor("Actor.a", [nails("n1", 3), nails("n2", 4), nails("n3", 5)]);
  await mergeStacks(actor, "n1");
  assert.deepStrictEqual([...actor.items.keys()], ["n1"]);
  assert.strictEqual(actor.items.get("n1").system.quantity, 12);
});

test("mergeStacks: when deleting the others fails (reported, not thrown) the quantity is put back", async () => {
  const actor = new FakeActor("Actor.a", [nails("n1", 3), nails("n2", 4)]);
  actor.failDelete = true;
  const logged = console.error;
  console.error = () => {};
  try {
    await mergeStacks(actor, "n1");
  } finally {
    console.error = logged;
  }
  assert.strictEqual(actor.items.get("n1").system.quantity, 3, "the merged quantity was taken back");
  assert.strictEqual(actor.items.get("n2").system.quantity, 4);
});
