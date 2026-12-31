// Items with a limited number of uses (honing oil, a wand): which uses spend one, and what one use does to the stack. Pure rules, rules/uses.mjs spendsOnUse and afterUse; the Foundry side is helpers/item-uses.mjs spendUse.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { spendsOnUse, isLimitedUse, hasNoUsesLeft, parseUses, afterUse } from "../module/rules/index.mjs";
import { spendUse, emptyOnZeroUses } from "../module/helpers/item-uses.mjs";
import { useItem } from "../module/helpers/actions/run.mjs";
import ScarmarkGearSheet from "../module/sheets/item-gear-sheet.mjs";
import ScarmarkGearData from "../module/data/item-gear.mjs";
import { itemTooltip } from "../module/view/item-tooltip.mjs";

test("spendsOnUse: an item with limited uses is spent when its use did something, or when it has no actions at all", () => {
  const oil = { uses: 1 };
  assert.strictEqual(spendsOnUse(oil, 1, 1), true, "its action altered the knife");
  assert.strictEqual(spendsOnUse(oil, 2, 3), true);
  assert.strictEqual(spendsOnUse(oil, 0, 0), true, "no actions: using it is the point");
  assert.strictEqual(spendsOnUse({ uses: 5 }, 1, 1), true, "a wand with 5 uses");
});

test("spendsOnUse: a refused or cancelled use leaves the uses alone, and an unlimited item is never spent", () => {
  assert.strictEqual(spendsOnUse({ uses: 1 }, 1, 0), false, "the dialog was closed, or the alteration was refused");
  assert.strictEqual(spendsOnUse({ uses: -1 }, 1, 1), false, "a whetstone lasts");
  assert.strictEqual(spendsOnUse({}, 0, 0), false);
  assert.strictEqual(spendsOnUse(undefined, 0, 0), false);
});

test("isLimitedUse and hasNoUsesLeft", () => {
  assert.ok(isLimitedUse({ uses: 1 }) && isLimitedUse({ uses: 7 }));
  assert.ok(!isLimitedUse({ uses: -1 }) && !isLimitedUse({ uses: 0 }) && !isLimitedUse({}));
  assert.ok(hasNoUsesLeft({ uses: 0 }));
  assert.ok(!hasNoUsesLeft({ uses: -1 }) && !hasNoUsesLeft({ uses: 3 }) && !hasNoUsesLeft({}));
});

test("afterUse: unlimited changes nothing; a single item loses a use; a stack splits one item off; the last use removes the item (or one of the stack)", () => {
  assert.deepStrictEqual(afterUse({ quantity: 5, uses: -1 }), { kind: "none" });
  assert.deepStrictEqual(afterUse({ quantity: 1, uses: undefined }), { kind: "none" });
  assert.deepStrictEqual(afterUse({ quantity: 1, uses: 5 }), { kind: "decrement", uses: 4 });
  assert.deepStrictEqual(afterUse({ quantity: 5, uses: 2 }), { kind: "split", uses: 1 });
  assert.deepStrictEqual(afterUse({ quantity: 1, uses: 1 }), { kind: "remove" }, "the last use of a single item deletes it");
  assert.deepStrictEqual(afterUse({ quantity: 5, uses: 1 }), { kind: "shrink" }, "the last use of one of a stack only shrinks the stack, no empty copy");
  assert.deepStrictEqual(afterUse({ quantity: 1, uses: 0 }), { kind: "none" }, "an empty item has nothing to spend");
});

test("a magic wand with 5 uses goes 5, 4, 3, 2, 1 and is then gone", () => {
  const steps = [];
  let uses = 5;
  for (;;) {
    const plan = afterUse({ quantity: 1, uses });
    if (plan.kind === "remove") break;
    steps.push(plan.uses);
    uses = plan.uses;
  }
  assert.deepStrictEqual(steps, [4, 3, 2, 1]);
  assert.strictEqual(uses, 1, "the last use is the one that removes it");
});

/** A gear item on an actor that records what is written to it, with the actor's other items. */
function stackOf({ quantity, uses, others = [] }) {
  const writes = [];
  const make = (id, q, u) => {
    const data = { _id: id, name: "Beer", type: "gear", img: "i.png", system: { quantity: q, uses: u, container: "", usable: true }, effects: [], flags: {} };
    return { id, type: "gear", name: "Beer", system: data.system, toObject: () => structuredClone(data), update: async (change) => { writes.push([id, change]); } };
  };
  const item = make("a", quantity, uses);
  const peers = others.map(([id, q, u]) => make(id, q, u));
  const created = [];
  const actor = { documentName: "Actor", isOwner: true, uuid: "Actor.x", items: Object.assign([item, ...peers], { get: (id) => [item, ...peers].find(i => i.id === id) }), createEmbeddedDocuments: async (type, data) => { created.push(data); } };
  Object.assign(actor.items, { find: Array.prototype.find });
  item.parent = actor;
  return { item, peers, actor, writes, created };
}

test("spendUse: 5 beers of 2 uses become 4 beers of 2 uses and 1 beer of 1 use", async () => {
  const { item, writes, created } = stackOf({ quantity: 5, uses: 2 });
  await spendUse(item);
  assert.deepStrictEqual(writes, [["a", { "system.quantity": 4 }]]);
  assert.strictEqual(created.length, 1);
  assert.deepStrictEqual([created[0][0].system.quantity, created[0][0].system.uses], [1, 1]);
  assert.strictEqual(created[0][0]._id, undefined, "the new item gets its own id");
});

test("spendUse: the item taken out joins an identical partly used item that is already there", async () => {
  const { item, writes, created } = stackOf({ quantity: 4, uses: 2, others: [["b", 1, 1]] });
  await spendUse(item);
  assert.deepStrictEqual(writes, [["a", { "system.quantity": 3 }], ["b", { "system.quantity": 2 }]]);
  assert.deepStrictEqual(created, []);
});

test("spendUse: a single item loses a use, unlimited does nothing, the last use deletes the item", async () => {
  const single = stackOf({ quantity: 1, uses: 5 });
  await spendUse(single.item);
  assert.deepStrictEqual(single.writes, [["a", { "system.uses": 4 }]]);

  const unlimited = stackOf({ quantity: 3, uses: -1 });
  await spendUse(unlimited.item);
  assert.deepStrictEqual(unlimited.writes, []);

  const lastOne = stackOf({ quantity: 1, uses: 1 });
  let deleted = 0;
  lastOne.item.delete = async () => { deleted += 1; };
  await spendUse(lastOne.item);
  assert.deepStrictEqual(lastOne.writes, [], "nothing is written to an item that is deleted");
  assert.strictEqual(deleted, 1, "the item is deleted");
});

test("spendUse: the last use of one item of a stack only takes one off the stack; no empty item is made", async () => {
  const { item, writes, created } = stackOf({ quantity: 3, uses: 1 });
  let deleted = false;
  item.delete = async () => { deleted = true; };
  await spendUse(item);
  assert.deepStrictEqual(writes, [["a", { "system.quantity": 2 }]]);
  assert.deepStrictEqual(created, [], "no empty copy");
  assert.ok(!deleted, "the rest of the stack stays");
});

test("spendUse: a stack of two with 1 use each ends with one item that still has its use, then none", async () => {
  const first = stackOf({ quantity: 2, uses: 1 });
  await spendUse(first.item);
  assert.deepStrictEqual(first.writes, [["a", { "system.quantity": 1 }]]);
  const second = stackOf({ quantity: 1, uses: 1 });
  let deleted = false;
  second.item.delete = async () => { deleted = true; };
  await spendUse(second.item);
  assert.ok(deleted);
});

test("migrateData: the old One-use only checkbox becomes uses 1, an unticked one unlimited, an item that has uses keeps them", () => {
  assert.deepStrictEqual(ScarmarkGearData.migrateData({ usedUp: true, quantity: 2 }), { uses: 1, quantity: 2 });
  assert.deepStrictEqual(ScarmarkGearData.migrateData({ usedUp: false }), { uses: -1 });
  assert.deepStrictEqual(ScarmarkGearData.migrateData({ usedUp: true, uses: 3 }), { uses: 3 });
  assert.deepStrictEqual(ScarmarkGearData.migrateData({ quantity: 1 }), { quantity: 1 });
});

test("the item tooltip shows the uses left of a usable item with limited uses, and nothing for an unlimited one", () => {
  const facts = (system) => itemTooltip({ type: "gear", name: "Wand", system: { usable: true, quantity: 1, ...system } }, [], { t: key => key })
    .sections.filter(s => s.type === "facts").flatMap(s => s.items);
  assert.deepStrictEqual(facts({ uses: 3 }).find(f => f.label === "uses"), { label: "uses", value: "3" });
  assert.strictEqual(facts({ uses: -1 }).find(f => f.label === "uses"), undefined);
});

test("emptyOnZeroUses: Uses left typed as 0 unticks Usable in the same update; any other value is left alone", () => {
  const changes = { system: { uses: 0 } };
  emptyOnZeroUses({ type: "gear", system: { quantity: 5, uses: 2 } }, changes);
  assert.deepStrictEqual(changes, { system: { uses: 0, usable: false } }, "the item stays, it is only no longer usable");

  const other = { system: { uses: 4 } };
  emptyOnZeroUses({ type: "gear", system: { quantity: 5, uses: 2 } }, other);
  assert.deepStrictEqual(other, { system: { uses: 4 } });

  const unrelated = { name: "Beer" };
  emptyOnZeroUses({ type: "gear", system: { uses: 0 } }, unrelated);
  assert.deepStrictEqual(unrelated, { name: "Beer" });

  const spell = { system: { uses: 0 } };
  emptyOnZeroUses({ type: "spell", system: { uses: 3 } }, spell);
  assert.deepStrictEqual(spell, { system: { uses: 0 } }, "only gear has uses: another type that happens to have a uses field is left alone");
});

test("parseUses: the field shows ∞ for unlimited; ∞, -1, unlimited or nothing mean unlimited, a whole number of 0 or more is that many uses, anything else is no number of uses", () => {
  for (const unlimited of ["∞", " ∞ ", "-1", -1, "", "  ", undefined, "unlimited", "Inf", "infinite"]) assert.strictEqual(parseUses(unlimited), -1, String(unlimited));
  assert.strictEqual(parseUses("3"), 3);
  assert.strictEqual(parseUses(5), 5);
  assert.strictEqual(parseUses("0"), 0);
  for (const bad of ["abc", "2.5", "-2", "1e1x", "info", "2∞", "no unlimited"]) assert.strictEqual(parseUses(bad), null, bad);
});

test("useItem: an item with no uses left says so and unticks Usable again; nothing is run", async () => {
  const warnings = [];
  const saved = globalThis.ui.notifications.warn;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  try {
    const writes = [];
    const empty = { name: "Wand", parent: { documentName: "Actor", id: "a", name: "Mara" }, system: { usable: true, uses: 0, quantity: 1, actions: [{ id: "x", kind: "message", when: "used", message: "Zap" }] }, update: async (data) => { writes.push(data); } };
    await useItem(empty);
    assert.match(warnings.join(" "), /noUsesLeft/);
    assert.deepStrictEqual(writes, [{ "system.usable": false }]);
  } finally { globalThis.ui.notifications.warn = saved; }
});

test("the gear sheet turns what was typed in Uses left back into a number before Foundry validates the form", () => {
  const sheet = Object.create(ScarmarkGearSheet.prototype);
  const submit = (uses) => sheet._processFormData({}, {}, { object: { system: { quantity: 2, uses } } }).system;
  assert.deepStrictEqual(submit("∞"), { quantity: 2, uses: -1 }, "the unchanged field of an unlimited item is saved with every other edit");
  assert.deepStrictEqual(submit("0"), { quantity: 2, uses: 0 });
  assert.deepStrictEqual(submit("7"), { quantity: 2, uses: 7 });
  assert.deepStrictEqual(submit("abc"), { quantity: 2 }, "text that is no number of uses is dropped, the field keeps its value");
  assert.deepStrictEqual(sheet._processFormData({}, {}, { object: { name: "Torch" } }), { name: "Torch" }, "a form without the field is left alone");
});
