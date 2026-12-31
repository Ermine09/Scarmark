// The trash icon of an item row (sheets/actions/item-rows.mjs deleteItem): a second click while the first deletion still waits for the server deletes nothing more.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { deleteItem } from "../module/sheets/actions/item-rows.mjs";

/** A sheet whose actor deletes only when told to (`finish`), as the server answers later. */
function sheetWith(item) {
  const calls = [];
  let finish;
  const document = {
    isOwner: true,
    items: { get: (id) => (id === item.id ? item : undefined) },
    deleteEmbeddedDocuments: (type, ids) => { calls.push(ids); return new Promise(resolve => { finish = resolve; }); }
  };
  return { sheet: { document }, calls, finish: () => finish() };
}
const trash = (id) => ({ closest: () => ({ dataset: { itemId: id } }) });

test("deleteItem: a double click on the trash deletes once; once done, the item can be deleted again", async () => {
  // A trait: deleted plainly, no Undo toast.
  const item = { id: "i1", uuid: "Actor.a.Item.i1", type: "trait", system: {} };
  const { sheet, calls, finish } = sheetWith(item);
  const first = deleteItem.call(sheet, { detail: 1 }, trash("i1"));
  deleteItem.call(sheet, { detail: 2 }, trash("i1"));
  assert.deepStrictEqual(calls, [["i1"]]);
  finish();
  await first;
  deleteItem.call(sheet, { detail: 1 }, trash("i1"));
  assert.strictEqual(calls.length, 2);
});
