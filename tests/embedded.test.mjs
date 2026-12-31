// Deleting embedded documents that something else may be deleting too (helpers/embedded.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { deleteEmbeddedIfThere } from "../module/helpers/embedded.mjs";

/** A document whose embedded collection is a set of ids; deleting an id that is not there throws like Foundry. `during` runs while the delete is going on (another workflow deleting the same ones). */
function holder(ids, { during } = {}) {
  const set = new Set(ids);
  const calls = [];
  return {
    calls,
    items: set,
    effects: set,
    async deleteEmbeddedDocuments(type, wanted) {
      calls.push(wanted);
      during?.(set);
      for (const id of wanted) if (!set.has(id)) throw new Error(`undefined id [${id}] does not exist in the EmbeddedCollection collection.`);
      for (const id of wanted) set.delete(id);
    }
  };
}

test("deleteEmbeddedIfThere: deletes the ones that are there, leaves out the ones that are gone", async () => {
  const doc = holder(["a", "b"]);
  await deleteEmbeddedIfThere(doc, "ActiveEffect", ["a", "x", "b"]);
  assert.deepStrictEqual(doc.calls, [["a", "b"]]);
  assert.strictEqual(doc.effects.size, 0);
});

test("deleteEmbeddedIfThere: nothing there, nothing asked of Foundry", async () => {
  const doc = holder([]);
  await deleteEmbeddedIfThere(doc, "ActiveEffect", ["x"]);
  assert.deepStrictEqual(doc.calls, []);
});

test("deleteEmbeddedIfThere: somebody else deleted them meanwhile - what was asked is true, no error", async () => {
  const doc = holder(["a", "b"], { during: set => { set.delete("a"); set.delete("b"); } });
  await deleteEmbeddedIfThere(doc, "ActiveEffect", ["a", "b"]);
  assert.strictEqual(doc.effects.size, 0);
});

test("deleteEmbeddedIfThere: a failure that leaves them there is thrown", async () => {
  const doc = { effects: new Set(["a"]), deleteEmbeddedDocuments: async () => { throw new Error("permission denied"); } };
  await assert.rejects(deleteEmbeddedIfThere(doc, "ActiveEffect", ["a"]), /permission denied/);
});
