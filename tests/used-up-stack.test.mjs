// A stack of gear, weapons, missiles or armor that reaches quantity 0 does not stay in the inventory (rules/inventory.mjs isUsedUpStack, helpers/inventory.mjs setItemQuantity and the updateItem hook removeUsedUpStack).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { isUsedUpStack } from "../module/rules/index.mjs";
import { setItemQuantity, removeUsedUpStack } from "../module/helpers/inventory.mjs";

const fakeItem = (type, quantity, parent = { documentName: "Actor" }) => {
  const calls = [];
  return { type, parent, system: { quantity }, calls, delete: async () => { calls.push("delete"); }, update: async (data) => { calls.push(data); } };
};

test("isUsedUpStack: a type that stacks at 0 or less; other quantities, other types and no number are not", () => {
  for (const type of ["gear", "weapon", "missile", "armor"]) assert.ok(isUsedUpStack(type, 0), type);
  assert.ok(isUsedUpStack("gear", -1));
  assert.ok(!isUsedUpStack("gear", 1));
  assert.ok(!isUsedUpStack("container", 0), "a container does not stack");
  assert.ok(!isUsedUpStack("skill", 0));
  assert.ok(!isUsedUpStack("gear", undefined));
  assert.ok(!isUsedUpStack("gear", NaN));
});

test("setItemQuantity: a positive quantity is written, 0 deletes the item", async () => {
  const some = fakeItem("gear", 5);
  await setItemQuantity(some, 4);
  assert.deepStrictEqual(some.calls, [{ "system.quantity": 4 }]);
  const last = fakeItem("missile", 1);
  await setItemQuantity(last, 0);
  assert.deepStrictEqual(last.calls, ["delete"]);
  const box = fakeItem("container", 1);
  await setItemQuantity(box, 0);
  assert.deepStrictEqual(box.calls, [{ "system.quantity": 0 }], "a container is only updated");
});

test("removeUsedUpStack: deletes an item of an actor saved with quantity 0, only on the client that made the change", async () => {
  const saved = globalThis.game.user;
  globalThis.game.user = { id: "me" };
  try {
    const zero = fakeItem("gear", 0);
    removeUsedUpStack(zero, { system: { quantity: 0 } }, {}, "me");
    await Promise.resolve();
    assert.deepStrictEqual(zero.calls, ["delete"]);

    const other = fakeItem("gear", 0);
    removeUsedUpStack(other, { system: { quantity: 0 } }, {}, "someone-else");
    assert.deepStrictEqual(other.calls, [], "another user's change is deleted by that user's client");

    const unrelated = fakeItem("gear", 0);
    removeUsedUpStack(unrelated, { name: "Purse" }, {}, "me");
    assert.deepStrictEqual(unrelated.calls, [], "only a change of the quantity counts (an old empty stack is not swept up by a rename)");

    const positive = fakeItem("gear", 2);
    removeUsedUpStack(positive, { system: { quantity: 2 } }, {}, "me");
    assert.deepStrictEqual(positive.calls, []);

    const world = fakeItem("gear", 0, null);
    removeUsedUpStack(world, { system: { quantity: 0 } }, {}, "me");
    assert.deepStrictEqual(world.calls, [], "an item of the Items directory is not inventory");
  } finally { globalThis.game.user = saved; }
});
