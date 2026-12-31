/** Actions shared by every list of owned items on an actor sheet (gear, traits, skills): create one, open one, delete one. Called by ApplicationV2 with the sheet as `this`. */
import { hasDestroyContent } from "../../rules/index.mjs";
import { deleteWithUndo } from "../../helpers/undo-delete.mjs";
import { trashGear } from "../../helpers/destroy.mjs";
import { openAddMenu } from "../effect-menu.mjs";
import { listItemLibrary, copyLibraryItem } from "../../helpers/item-library.mjs";
import { warn, fail } from "../../helpers/notify.mjs";

/** The id of the item row a clicked element sits in. */
const rowItemId = (target) => target.closest("[data-item-id]")?.dataset.itemId;

/**
 * An action that adds one owned item: `nameKey` is the lang key of its default name, `data` adds the type and any system values. The button opens the Add menu (the blank item first, then the items of the compendiums that fit, with a search); with nothing in the compendiums to pick from, a blank item is added at once.
 *
 * @param {string} nameKey
 * @param {object} data
 * @param {object|((sheet: ApplicationV2, target: HTMLElement) => object)} [library] what the button offers from the compendiums, as listItemLibrary takes it (a function when it depends on the clicked button or the actor); by default the compendium items of the type of `data`
 */
export const addItem = (nameKey, data, library = { type: data.type }) => async function createItem(event, target) {
  const blank = () => this.document.createEmbeddedDocuments("Item", [{ name: game.i18n.localize(nameKey), ...data }]);
  const type = game.i18n.localize(`TYPES.Item.${data.type}`).toLocaleLowerCase(game.i18n.lang);
  openAddMenu(this, target, {
    blankLabel: game.i18n.format("SCARMARK.AddMenu.blank", { type }),
    groups: await listItemLibrary(typeof library === "function" ? library(this, target) : library),
    cls: "item-add-menu",
    onPick: async (uuid) => {
      if (!uuid) return blank();
      if (await copyLibraryItem(this.document, uuid) === null) warn("SCARMARK.AddMenu.itemMissing");
    }
  });
};

/** An action that calls `fn(actor, itemId)` with the id of the clicked item row; nothing happens outside a row. */
export const rowAction = (fn) => function onRow(event, target) {
  const itemId = rowItemId(target);
  if (itemId) return fn(this.document, itemId);
};

/** An action that calls `fn(actor, item)` with the item of the clicked row; nothing happens when the row has no item. */
export const rowItemAction = (fn) => rowAction((actor, itemId) => {
  const item = actor.items.get(itemId);
  if (item) return fn(actor, item);
});

/** The actor the rows of an actor sheet belong to. */
const actorOwner = (sheet) => sheet.document;

/** An action that opens the sheet of the item row that was clicked; `owner(sheet)` gives the actor that has the item. */
export const openItemOf = (owner) => function openRow(event, target) {
  owner(this)?.items.get(rowItemId(target))?.sheet.render({ force: true });
};

/** An action that takes the clicked row's item out of its container; `owner(sheet)` gives the actor that has the item. */
export const ejectItemOf = (owner) => function ejectRow(event, target) {
  owner(this)?.items.get(rowItemId(target))?.update({ "system.container": "" });
};

/** Open the sheet of the item row that was clicked. */
export const openItem = openItemOf(actorOwner);

/** Take the item row that was clicked out of its container. */
export const ejectItem = ejectItemOf(actorOwner);

/** The items being deleted, by uuid: a second click on the trash (a double click, or a click before the row is gone) while the first deletion still waits for the server would delete the item again, and the server would answer that it does not exist. */
const deleting = new Set();

/** The single click on a trash icon that waits to be told apart from a double click, by item id. */
const pendingTrash = new Map();
const DOUBLE_CLICK_MS = 300;

/** Delete the item row that was clicked. */
export function deleteItem(event, target) {
  const item = this.document.items.get(rowItemId(target));
  if (!item || deleting.has(item.uuid)) return;
  const report = (done) => {
    deleting.add(item.uuid);
    return done.catch(error => fail("deleting an item", "SCARMARK.Undo.failed", error)).finally(() => deleting.delete(item.uuid));
  };
  // An item with parts or "when destroyed" actions is destroyed (the ways of its Parts tab); anything else is just deleted, with an Undo and no message.
  if (item.type !== "gear" || !this.document.isOwner || !hasDestroyContent({ parts: item.system.parts, actions: item.system.actions })) return report(deleteWithUndo(this.document, [item]));
  // One click on the trash deletes the item plainly, whatever its parts and ways are (after a moment, to see whether a second click comes); a double click takes it apart (Rozebrat): its ways, its parts, its "when destroyed" actions.
  globalThis.clearTimeout(pendingTrash.get(item.id));
  if (event.detail >= 2) {
    pendingTrash.delete(item.id);
    return report(trashGear(this.document, item));
  }
  pendingTrash.set(item.id, globalThis.setTimeout(() => {
    pendingTrash.delete(item.id);
    report(deleteWithUndo(this.document, [item]));
  }, DOUBLE_CLICK_MS));
}
