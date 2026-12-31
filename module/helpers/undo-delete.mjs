/**
 * Undo of a deletion: after an item of a character is deleted from the sheet, a toast offers "Undo" for a few seconds. Every deletion is also logged to the console (F12) with the JSON that restores it.
 *
 * Opt in: code that deletes on behalf of the user calls deleteWithUndo (one or more items) or withUndo (an operation that deletes or moves several, such as unpacking a container). Deletions the system makes itself (a transfer to a chest, a used-up stack) never ask, so an undo cannot duplicate an item that went somewhere else.
 */
import { DROP_ITEM_TYPES } from "../config/index.mjs";
import { fail } from "./notify.mjs";
import { localizer } from "./i18n.mjs";

const TOAST_MS = 5000;
const MAX_TOASTS = 5;
const T = localizer("SCARMARK.Undo");

const records = new Map();
let tray = null;

/** A copy of an item's data fit to be created again (the stats and the folder belong to the old document). */
export const snapshotOf = (data) => {
  const copy = foundry.utils.deepClone(data);
  delete copy._stats;
  delete copy.folder;
  return copy;
};

/** The data that changed or is gone: what an undo would give back. */
const changedItems = (actor, documents, fields) => documents.filter(data => {
  const current = actor?.items.get(data._id);
  return !current || fields.some(path => JSON.stringify(foundry.utils.getProperty(current, path)) !== JSON.stringify(foundry.utils.getProperty(data, path)));
});

/** Write the operation to the console with the JSON that restores it. Returns whether anything changed. */
function logOperation(actorUuid, documents, label, fields) {
  const actor = fromUuidSync(actorUuid);
  const changed = changedItems(actor, documents, fields);
  if (!changed.length) return false;
  const time = new Date();
  const title = documents.length === 1 ? documents[0].name : `${documents[0].name} (+${documents.length - 1})`;
  const log = {
    timestamp: time.toISOString(), localTime: time.toLocaleString(), user: game.user.name, actor: actor?.name ?? actorUuid, actorUuid, operation: label, changedCount: changed.length,
    items: documents.map(data => ({ name: data.name, type: data.type, id: data._id, uuid: `${actorUuid}.Item.${data._id}`, status: actor?.items.has(data._id) ? "kept or changed" : "deleted", data }))
  };
  console.groupCollapsed(`[Scarmark delete] ${log.localTime} | ${label} | ${title}`);
  console.log("Data:", log.items);
  console.log("JSON to restore:", JSON.stringify(log, null, 2));
  console.groupEnd();
  return true;
}

/** The corner of the screen the toasts stand in. */
function trayElement() {
  if (tray?.isConnected) return tray;
  tray = document.createElement("div");
  tray.className = "sm-undo-tray";
  tray.setAttribute("aria-live", "polite");
  Object.assign(tray.style, { position: "fixed", right: "16px", bottom: "16px", zIndex: "100000", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px", pointerEvents: "none", maxWidth: "min(440px, calc(100vw - 32px))" });
  document.body.append(tray);
  return tray;
}

/** Take a toast away (its time is up, or it was closed). */
function removeToast(record) {
  globalThis.clearTimeout(record.timer);
  record.element.remove();
  records.delete(record.id);
}

/** Bring the deleted items back with their old ids, and put back the fields an operation changed on items that stayed. A failed restore is rolled back. */
async function restore(record) {
  const actor = fromUuidSync(record.actorUuid);
  if (!actor || actor.documentName !== "Actor") throw new Error(T("noActor"));
  if (!actor.isOwner) throw new Error(T("notOwner"));
  const applied = [];
  // The ids this restore creates: the only items a rollback may delete (an item that was already there under an id of the record is not ours).
  let made = [];
  // What came out of the item must still be there to be taken back (it throws when not), before anything is changed.
  await record.extra?.check?.(actor);
  try {
    for (const id of record.missingIds) if (actor.items.has(id)) throw new Error(T("idTaken", { id }));
    const toRestore = record.documents.filter(data => !actor.items.has(data._id));
    if (toRestore.length) {
      made = toRestore.map(data => data._id);
      await actor.createEmbeddedDocuments("Item", toRestore.map(snapshotOf), { keepId: true, keepEmbeddedIds: true });
      if (toRestore.some(data => !actor.items.has(data._id))) throw new Error(T("notAll"));
    }
    for (const data of record.documents) {
      if (!record.keptIds.has(data._id)) continue;
      const item = actor.items.get(data._id);
      if (!item) throw new Error(T("missingItem", { name: data.name ?? data._id }));
      const changes = {};
      for (const path of record.restoreFields) {
        const old = foundry.utils.getProperty(data, path);
        const current = foundry.utils.getProperty(item, path);
        if (JSON.stringify(current) === JSON.stringify(old)) continue;
        changes[path] = old ?? "";
        applied.push({ item, path, value: current ?? "" });
      }
      if (Object.keys(changes).length) await item.update(changes);
    }
    await record.extra?.after?.(actor);
  } catch (error) {
    for (const change of applied.reverse()) {
      try { if (actor.items.has(change.item.id)) await change.item.update({ [change.path]: change.value }); } catch (rollback) { console.error("Scarmark undo: field rollback", rollback); }
    }
    const created = made.filter(id => actor.items.has(id));
    if (created.length) {
      try { await actor.deleteEmbeddedDocuments("Item", created); } catch (rollback) { console.error("Scarmark undo: document rollback", rollback); }
    }
    throw error;
  }
}

/** The parts of a toast: the box, its message, the Undo button and the close button. Styled inline (the toast is not part of a window). */
function buildToast(message) {
  const toast = document.createElement("div");
  Object.assign(toast.style, { display: "flex", alignItems: "center", gap: "12px", padding: "10px 12px", border: "1px solid var(--color-border-light-2, #777)", borderRadius: "6px", background: "var(--color-cool-5, #242424)", color: "var(--color-light-1, #f0f0f0)", boxShadow: "0 4px 14px rgba(0,0,0,.35)", font: "13px/1.35 sans-serif", pointerEvents: "auto", width: "max-content", maxWidth: "100%" });
  const text = document.createElement("span");
  text.textContent = message;
  text.style.flex = "1 1 auto";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = T("undo");
  Object.assign(button.style, { flex: "0 0 auto", padding: "5px 10px", border: "1px solid var(--color-border-light-2, #999)", borderRadius: "4px", background: "var(--button-background-color, #555)", color: "inherit", cursor: "pointer", fontWeight: "600" });
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.title = T("close");
  Object.assign(close.style, { flex: "0 0 auto", padding: "0 3px", border: "0", background: "transparent", color: "inherit", opacity: ".7", cursor: "pointer", fontSize: "18px" });
  toast.append(text, button, close);
  return { toast, message: text, button, close };
}

/** Keep the tray to MAX_TOASTS: the oldest toasts go. */
function trimTray(area) {
  while (area.children.length > MAX_TOASTS) {
    const oldest = [...records.values()].find(entry => entry.element === area.firstElementChild);
    if (oldest) removeToast(oldest); else area.firstElementChild.remove();
  }
}

/** The toast with the Undo button, for five seconds from its start. */
function showToast(actorUuid, documents, label, restoreFields, extra) {
  const actor = fromUuidSync(actorUuid);
  if (!actor || !documents.length) return;
  const snapshots = documents.map(snapshotOf);
  if (!logOperation(actorUuid, snapshots, label, restoreFields)) return;
  const record = {
    id: foundry.utils.randomID(), actorUuid, documents: snapshots, restoreFields, extra, element: null, timer: null, busy: false,
    missingIds: new Set(snapshots.filter(data => !actor.items.has(data._id)).map(data => data._id)),
    keptIds: new Set(snapshots.filter(data => actor.items.has(data._id)).map(data => data._id))
  };
  const name = snapshots[0].name ?? "";
  const { toast, message, button, close } = buildToast(label === "container" ? T("deletedContainer", { name }) : T("deletedItem", { name }));
  const area = trayElement();
  area.append(toast);
  record.element = toast;
  records.set(record.id, record);

  button.addEventListener("click", async () => {
    if (record.busy) return;
    record.busy = true;
    button.disabled = true;
    button.textContent = T("restoring");
    try {
      await restore(record);
      message.textContent = T("restored", { name });
      button.remove();
    } catch (error) {
      console.error("Scarmark undo", error);
      fail("restoring a deleted item", "SCARMARK.Undo.failed", error);
      record.busy = false;
      button.disabled = false;
      button.textContent = T("undo");
    }
  });
  close.addEventListener("click", () => removeToast(record));
  record.timer = globalThis.setTimeout(() => removeToast(record), TOAST_MS);
  trimTray(area);
}

/**
 * Do an operation that deletes or changes several items of a character, then offer one Undo for all of them.
 *
 * @param {Actor} actor
 * @param {object[]} documents the data (toObject) of the items before the operation
 * @param {() => Promise<unknown>} operation
 * @param {{label?: string, restoreFields?: string[], extra?: {check?: (actor: Actor) => Promise<void>|void, after?: (actor: Actor) => Promise<void>|void}}} [options] label "container" says so in the toast; restoreFields are the paths an undo puts back on the items that stayed; extra.check refuses the undo by throwing (before anything changes), extra.after does the rest of the undo once the items are back (the parts that came out of a destroyed item go again)
 */
export async function withUndo(actor, documents, operation, { label = "item", restoreFields = [], extra } = {}) {
  if (!actor?.uuid || !Array.isArray(documents) || typeof operation !== "function") throw new Error("withUndo: invalid arguments");
  let error = null;
  try { await operation(); } catch (caught) { error = caught; }
  showToast(actor.uuid, documents, label, restoreFields, extra);
  if (error) throw error;
}

/** Delete items of one character the way the trash icon does, and offer the Undo. Only the owner of the character gets the toast. */
export async function deleteWithUndo(actor, items) {
  if (!items.length) return;
  // Only things of the inventory come back; a trait or a skill is deleted as ever.
  if (!actor.isOwner || !items.every(item => DROP_ITEM_TYPES.includes(item.type))) return actor.deleteEmbeddedDocuments("Item", items.map(item => item.id));
  const documents = items.map(item => item.toObject());
  const label = items.some(item => item.type === "container") ? "container" : "item";
  await withUndo(actor, documents, () => actor.deleteEmbeddedDocuments("Item", items.map(item => item.id)), { label });
}
