// The Undo toast of a deletion (helpers/undo-delete.mjs): which deletions offer it, the toast's life (expiry, close, five at most), the console log, and the restore with its rollbacks, against a fake page and a fake character.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { deleteWithUndo, withUndo, snapshotOf } from "../module/helpers/undo-delete.mjs";

/** A page element that keeps what the toast code does to it. */
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.listeners = {}; this.parent = null; this.attrs = {}; this.textContent = ""; }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; } }
  get firstElementChild() { return this.children[0] ?? null; }
  get isConnected() { let at = this; while (at.parent) at = at.parent; return at === globalThis.document.body; }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
}

class FakeItem {
  constructor(data, actor) { Object.assign(this, structuredClone(data)); this.id = data._id; this.actor = actor; }
  toObject() { const data = structuredClone({ ...this, actor: undefined, id: undefined }); delete data.actor; delete data.id; return data; }
  async update(changes) {
    this.actor.itemUpdates.push({ id: this.id, changes });
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((at, key) => at[key], this)[last] = value;
    }
  }
}

/** A character holding items by id. `onCreate` can replace what creating does (for the failing cases). */
function makeActor(datas, { isOwner = true } = {}) {
  const actor = {
    documentName: "Actor", uuid: "Actor.hero", name: "Hero", isOwner, itemUpdates: [], created: [], deleted: [], onCreate: null,
    items: new Map(),
    async createEmbeddedDocuments(type, rows, options) {
      actor.created.push({ type, rows, options });
      if (actor.onCreate) return actor.onCreate(rows);
      rows.forEach(row => actor.items.set(row._id, new FakeItem(row, actor)));
    },
    async deleteEmbeddedDocuments(type, ids) {
      actor.deleted.push(ids);
      ids.forEach(id => actor.items.delete(id));
    }
  };
  datas.forEach(data => actor.items.set(data._id, new FakeItem(data, actor)));
  stubState.uuids.set(actor.uuid, actor);
  return actor;
}

const gear = (id, name, extra = {}) => ({ _id: id, name, type: "gear", system: { quantity: 1, container: "" }, _stats: { createdTime: 1 }, folder: "f1", ...extra });
const tray = () => globalThis.document.body.children[0];
const buttonOf = (toast) => toast.children[1];

let saved;
let consoleLog;
let errors;

beforeEach(() => {
  resetStubState();
  saved = { document: globalThis.document, deepClone: globalThis.foundry.utils.deepClone, randomID: globalThis.foundry.utils.randomID, user: globalThis.game.user, error: globalThis.ui.notifications.error };
  globalThis.document = { body: new El("body"), createElement: tag => new El(tag) };
  globalThis.foundry.utils.deepClone = structuredClone;
  let n = 0;
  globalThis.foundry.utils.randomID = () => `rid${++n}`;
  globalThis.game.user = { name: "GM" };
  errors = [];
  globalThis.ui.notifications.error = message => errors.push(message);
  consoleLog = [];
  mock.method(console, "groupCollapsed", (...args) => consoleLog.push(["group", ...args]));
  mock.method(console, "log", (...args) => consoleLog.push(["log", ...args]));
  mock.method(console, "groupEnd", () => {});
  mock.method(console, "error", () => {});
  mock.timers.enable({ apis: ["setTimeout"] });
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  globalThis.document = saved.document;
  globalThis.foundry.utils.deepClone = saved.deepClone;
  globalThis.foundry.utils.randomID = saved.randomID;
  globalThis.game.user = saved.user;
  globalThis.ui.notifications.error = saved.error;
});

test("snapshotOf: a copy without the stats and the folder, the original untouched", () => {
  const data = gear("a", "Rope");
  const copy = snapshotOf(data);
  assert.equal(copy._stats, undefined);
  assert.equal(copy.folder, undefined);
  assert.equal(copy.name, "Rope");
  assert.deepEqual(data._stats, { createdTime: 1 });
  copy.system.quantity = 9;
  assert.equal(data.system.quantity, 1);
});

test("deleteWithUndo: nothing to delete does nothing", async () => {
  const actor = makeActor([]);
  await deleteWithUndo(actor, []);
  assert.deepEqual(actor.deleted, []);
  assert.equal(globalThis.document.body.children.length, 0);
});

test("deleteWithUndo: a non-owner and a non-inventory item are deleted plainly, with no toast", async () => {
  const stranger = makeActor([gear("a", "Rope")], { isOwner: false });
  await deleteWithUndo(stranger, [stranger.items.get("a")]);
  assert.deepEqual(stranger.deleted, [["a"]]);
  const owner = makeActor([{ _id: "t", name: "Brave", type: "trait", system: {} }]);
  await deleteWithUndo(owner, [owner.items.get("t")]);
  assert.deepEqual(owner.deleted, [["t"]]);
  assert.equal(globalThis.document.body.children.length, 0);
  assert.equal(consoleLog.length, 0);
});

test("deleteWithUndo: one non-inventory item among the items makes the whole deletion plain", async () => {
  const actor = makeActor([gear("a", "Rope"), { _id: "t", name: "Brave", type: "trait", system: {} }]);
  await deleteWithUndo(actor, [actor.items.get("a"), actor.items.get("t")]);
  assert.deepEqual(actor.deleted, [["a", "t"]]);
  assert.equal(globalThis.document.body.children.length, 0);
});

test("deleteWithUndo: an item of the inventory is deleted and a toast offers Undo, logged to the console with the JSON that restores it", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  assert.equal(actor.items.has("a"), false);
  assert.equal(actor.items.has("b"), true);
  const toast = tray().children[0];
  assert.equal(tray().attrs["aria-live"], "polite");
  assert.equal(toast.children[0].textContent, 'SCARMARK.Undo.deletedItem{"name":"Rope"}');
  assert.equal(buttonOf(toast).textContent, "SCARMARK.Undo.undo");
  const group = consoleLog.find(entry => entry[0] === "group");
  assert.match(group[1], /\[Scarmark delete\] .* \| item \| Rope$/);
  const json = JSON.parse(consoleLog.find(entry => entry[1] === "JSON to restore:")[2]);
  assert.equal(json.actorUuid, "Actor.hero");
  assert.equal(json.changedCount, 1);
  assert.equal(json.items[0].status, "deleted");
  assert.equal(json.items[0].uuid, "Actor.hero.Item.a");
  assert.equal(json.items[0].data.name, "Rope");
});

test("deleteWithUndo: several items give one toast titled by the first, and a container says so", async () => {
  const actor = makeActor([gear("a", "Rope"), { _id: "c", name: "Sack", type: "container", system: { container: "" } }]);
  await deleteWithUndo(actor, [actor.items.get("a"), actor.items.get("c")]);
  assert.equal(tray().children.length, 1);
  assert.equal(tray().children[0].children[0].textContent, 'SCARMARK.Undo.deletedContainer{"name":"Rope"}');
  assert.match(consoleLog.find(entry => entry[0] === "group")[1], /\| container \| Rope \(\+1\)$/);
});

test("the toast goes away after five seconds, not before, and its record with it", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  mock.timers.tick(4999);
  assert.equal(tray().children.length, 1);
  mock.timers.tick(1);
  assert.equal(tray().children.length, 0);
});

test("the close button takes the toast away at once", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  const toast = tray().children[0];
  toast.children[2].listeners.click();
  assert.equal(tray().children.length, 0);
});

test("at most five toasts stand: the oldest goes when a sixth comes", async () => {
  const actor = makeActor(Array.from({ length: 6 }, (_, i) => gear(`i${i}`, `Item ${i}`)));
  for (let i = 0; i < 6; i++) await deleteWithUndo(actor, [actor.items.get(`i${i}`)]);
  assert.equal(tray().children.length, 5);
  assert.equal(tray().children[0].children[0].textContent, 'SCARMARK.Undo.deletedItem{"name":"Item 1"}');
  assert.equal(tray().children[4].children[0].textContent, 'SCARMARK.Undo.deletedItem{"name":"Item 5"}');
});

test("the toasts share one tray, and a tray that left the page is made again", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  await deleteWithUndo(actor, [actor.items.get("b")]);
  assert.equal(globalThis.document.body.children.length, 1);
  tray().remove();
  const more = makeActor([gear("c", "Pot")]);
  await deleteWithUndo(more, [more.items.get("c")]);
  assert.equal(globalThis.document.body.children.length, 1);
  assert.equal(tray().children.length, 1);
});

test("Undo brings the item back with its old id, without the stats and folder, and the toast says so", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  const toast = tray().children[0];
  const button = buttonOf(toast);
  await button.listeners.click();
  assert.equal(actor.items.get("a").name, "Rope");
  assert.equal(actor.created.length, 1);
  assert.deepEqual(actor.created[0].options, { keepId: true, keepEmbeddedIds: true });
  assert.equal(actor.created[0].rows[0]._stats, undefined);
  assert.equal(actor.created[0].rows[0].folder, undefined);
  assert.equal(toast.children[0].textContent, 'SCARMARK.Undo.restored{"name":"Rope"}');
  assert.equal(toast.children.includes(button), false, "the Undo button is gone");
  assert.deepEqual(errors, []);
});

test("Undo while the restore still runs does nothing a second time", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  const button = buttonOf(tray().children[0]);
  let finish;
  actor.onCreate = rows => new Promise(resolve => { finish = () => { rows.forEach(row => actor.items.set(row._id, new FakeItem(row, actor))); resolve(); }; });
  const first = button.listeners.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, "SCARMARK.Undo.restoring");
  await button.listeners.click();
  assert.equal(actor.created.length, 1);
  finish();
  await first;
  assert.equal(actor.created.length, 1);
});

test("Undo is refused when the character is gone or the user no longer owns it, and the button comes back", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  const button = buttonOf(tray().children[0]);
  actor.isOwner = false;
  await button.listeners.click();
  assert.equal(actor.created.length, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /SCARMARK\.Undo\.failed.*SCARMARK\.Undo\.notOwner/);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, "SCARMARK.Undo.undo");
  stubState.uuids.delete("Actor.hero");
  await button.listeners.click();
  assert.match(errors[1], /SCARMARK\.Undo\.noActor/);
  stubState.uuids.set("Actor.hero", { documentName: "Item" });
  await button.listeners.click();
  assert.match(errors[2], /SCARMARK\.Undo\.noActor/, "a uuid that is not an Actor is not one");
});

test("Undo when the id is taken again: refused, and the item that blocks it is not deleted (regression)", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  const button = buttonOf(tray().children[0]);
  actor.deleted.length = 0;
  actor.items.set("a", new FakeItem(gear("a", "Somebody else's item"), actor));
  await button.listeners.click();
  assert.ok(errors[0].includes('SCARMARK.Undo.idTaken{\\"id\\":\\"a\\"}'));
  assert.equal(actor.items.get("a").name, "Somebody else's item");
  assert.deepEqual(actor.deleted, [], "nothing was deleted by the rollback");
  assert.equal(actor.created.length, 0);
});

test("Undo with two items, one id taken: the other is not made either, and the item that was there stays", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  await deleteWithUndo(actor, [actor.items.get("a"), actor.items.get("b")]);
  actor.deleted.length = 0;
  actor.items.set("b", new FakeItem(gear("b", "Another"), actor));
  await buttonOf(tray().children[0]).listeners.click();
  assert.equal(actor.items.has("a"), false);
  assert.equal(actor.items.get("b").name, "Another");
  assert.deepEqual(actor.deleted, []);
});

test("Undo that creates fewer items than asked is rolled back: only what it made is deleted", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  await deleteWithUndo(actor, [actor.items.get("a"), actor.items.get("b")]);
  actor.deleted.length = 0;
  actor.onCreate = rows => { actor.items.set(rows[0]._id, new FakeItem(rows[0], actor)); };
  await buttonOf(tray().children[0]).listeners.click();
  assert.match(errors[0], /SCARMARK\.Undo\.notAll/);
  assert.deepEqual(actor.deleted, [["a"]]);
  assert.equal(actor.items.size, 0);
});

test("Undo when creating throws: nothing was made, so nothing is deleted, and the error is shown", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await deleteWithUndo(actor, [actor.items.get("a")]);
  actor.deleted.length = 0;
  actor.onCreate = () => { throw new Error("server said no"); };
  const button = buttonOf(tray().children[0]);
  await button.listeners.click();
  assert.match(errors[0], /server said no/);
  assert.deepEqual(actor.deleted, []);
  assert.equal(button.disabled, false);
});

test("Undo does not delete an item that was already there under the id of the record when the restore fails later", async () => {
  // a was deleted, b only changed (kept); the restore fails in extra.after: only a (made by it) is rolled back, b stays.
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp", { system: { quantity: 1, container: "a" } })]);
  const before = [actor.items.get("a").toObject(), actor.items.get("b").toObject()];
  await withUndo(actor, before, async () => {
    await actor.deleteEmbeddedDocuments("Item", ["a"]);
    actor.items.get("b").system.container = "";
  }, { label: "container", restoreFields: ["system.container"], extra: { after: () => { throw new Error("after failed"); } } });
  actor.deleted.length = 0;
  actor.itemUpdates.length = 0;
  await buttonOf(tray().children[0]).listeners.click();
  assert.match(errors[0], /after failed/);
  assert.deepEqual(actor.deleted, [["a"]]);
  assert.equal(actor.items.has("b"), true);
  // b got its container back, then the rollback put the field back as it was.
  assert.deepEqual(actor.itemUpdates.map(update => update.changes), [{ "system.container": "a" }, { "system.container": "" }]);
  assert.equal(actor.items.get("b").system.container, "");
});

test("withUndo: the fields of a kept item are put back on Undo (a container unpacked), and the items that went are made again", async () => {
  const actor = makeActor([gear("box", "Box"), gear("rope", "Rope", { system: { quantity: 1, container: "box" } })]);
  const before = [actor.items.get("box").toObject(), actor.items.get("rope").toObject()];
  await withUndo(actor, before, async () => {
    actor.items.get("rope").system.container = "";
    await actor.deleteEmbeddedDocuments("Item", ["box"]);
  }, { label: "container", restoreFields: ["system.container"] });
  assert.equal(tray().children[0].children[0].textContent, 'SCARMARK.Undo.deletedContainer{"name":"Box"}');
  await buttonOf(tray().children[0]).listeners.click();
  assert.equal(actor.items.has("box"), true);
  assert.equal(actor.items.get("rope").system.container, "box");
  assert.deepEqual(errors, []);
});

test("withUndo: a field that is already as it was is not written again", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  const before = [actor.items.get("a").toObject(), actor.items.get("b").toObject()];
  await withUndo(actor, before, () => actor.deleteEmbeddedDocuments("Item", ["a"]), { restoreFields: ["system.container"] });
  await buttonOf(tray().children[0]).listeners.click();
  assert.deepEqual(actor.itemUpdates, []);
});

test("withUndo: the extra check refuses the Undo before anything changes; extra.after runs once the items are back", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  const order = [];
  let allowed = false;
  await withUndo(actor, [actor.items.get("a").toObject()], () => actor.deleteEmbeddedDocuments("Item", ["a"]), {
    extra: { check: () => { order.push("check"); if (!allowed) throw new Error("parts are gone"); }, after: act => { order.push(`after:${act.items.has("a")}`); } }
  });
  const button = buttonOf(tray().children[0]);
  actor.deleted.length = 0;
  await button.listeners.click();
  assert.match(errors[0], /parts are gone/);
  assert.equal(actor.created.length, 0);
  assert.deepEqual(actor.deleted, [], "no rollback delete");
  allowed = true;
  await button.listeners.click();
  assert.deepEqual(order, ["check", "check", "after:true"]);
  assert.equal(actor.items.has("a"), true);
});

test("withUndo: when the operation throws, the toast is still offered for what it changed and the error is rethrown", async () => {
  const actor = makeActor([gear("a", "Rope"), gear("b", "Lamp")]);
  const before = [actor.items.get("a").toObject(), actor.items.get("b").toObject()];
  await assert.rejects(withUndo(actor, before, async () => {
    await actor.deleteEmbeddedDocuments("Item", ["a"]);
    throw new Error("half done");
  }), /half done/);
  assert.equal(tray().children.length, 1);
  await buttonOf(tray().children[0]).listeners.click();
  assert.equal(actor.items.has("a"), true);
});

test("withUndo: an operation that changed nothing offers no toast and writes no log", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await withUndo(actor, [actor.items.get("a").toObject()], async () => {}, { restoreFields: ["system.container"] });
  assert.equal(globalThis.document.body.children.length, 0);
  assert.equal(consoleLog.length, 0);
});

test("withUndo: an operation that throws before changing anything offers no toast, but still throws", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await assert.rejects(withUndo(actor, [actor.items.get("a").toObject()], () => { throw new Error("nope"); }), /nope/);
  assert.equal(globalThis.document.body.children.length, 0);
});

test("withUndo: no documents, or an actor the uuid does not resolve, gives no toast", async () => {
  const actor = makeActor([gear("a", "Rope")]);
  await withUndo(actor, [], async () => {});
  assert.equal(globalThis.document.body.children.length, 0);
  const ghost = { uuid: "Actor.ghost" };
  await withUndo(ghost, [gear("x", "Gone")], async () => {});
  assert.equal(globalThis.document.body.children.length, 0);
});

test("withUndo: invalid arguments throw before the operation runs", async () => {
  const actor = makeActor([]);
  let ran = false;
  const op = async () => { ran = true; };
  await assert.rejects(withUndo(null, [], op), /invalid arguments/);
  await assert.rejects(withUndo({}, [], op), /invalid arguments/);
  await assert.rejects(withUndo(actor, "no", op), /invalid arguments/);
  await assert.rejects(withUndo(actor, [], null), /invalid arguments/);
  assert.equal(ran, false);
});
