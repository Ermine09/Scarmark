/**
 * Inventory operations that change documents: a lock against overlapping changes, splitting and merging stacks, and moving items (with a container's contents) between actors.
 * The calculations behind them are pure and live in rules/inventory.mjs.
 */
import { fieldValue } from "./form-fields.mjs";
import { STACK_TYPES } from "../config/index.mjs";
import { containerTree, splitQuantity, splitOneQuantity, isUsedUpStack, stackSignature, mergeCandidates, isMeasuredItem, mergedLump, splitLump, descendantsOf, canStoreInto, movedOf, fullContainer, quiverRefusal, ownWeight, contentsWeight, buildTransferCopies, isProtectedItem, isPolearm } from "../rules/index.mjs";
import { localizer } from "./i18n.mjs";
import { esc } from "./escape.mjs";
import { warn } from "./notify.mjs";

const T = localizer("SCARMARK.Inventory");

/** UUIDs of the actors a change is running on (one change at a time per actor). */
const busy = new Set();

/**
 * Run `fn` while the given actors are locked. Throws when an actor is missing, the user is not its owner, or a change is already running on it (error.code "SCARMARK_BUSY").
 *
 * @param {Actor[]} actors
 * @param {() => Promise<*>} fn
 */
export async function locked(actors, fn) {
  const requested = actors.filter(Boolean);
  if (!requested.length) throw new Error(T("noActor"));
  const unique = [...new Map(requested.map(actor => [actor.uuid, actor])).values()];
  if (!unique.every(actor => actor.isOwner)) throw new Error(T("needOwner"));
  const keys = unique.map(actor => actor.uuid);
  if (keys.some(key => busy.has(key))) {
    const error = new Error(T("busy"));
    error.code = "SCARMARK_BUSY";
    throw error;
  }
  keys.forEach(key => busy.add(key));
  try {
    return await fn();
  } finally {
    keys.forEach(key => busy.delete(key));
  }
}

/** Like `locked`, but reports an error to the user (a warning when busy) instead of throwing. */
export async function runLocked(actors, fn) {
  try {
    return await locked(actors, fn);
  } catch (error) {
    console.error("Scarmark | inventory", error);
    if (error?.code === "SCARMARK_BUSY") ui.notifications.warn(error.message);
    else ui.notifications.error(error?.message || T("failed"));
    return undefined;
  }
}

/** Set the quantity of an item; a stack that reaches 0 is deleted instead (see rules/inventory.mjs isUsedUpStack). Use this wherever the system lowers a quantity. */
export async function setItemQuantity(item, quantity) {
  if (isUsedUpStack(item.type, quantity)) return item.delete();
  return item.update({ "system.quantity": quantity });
}

/**
 * updateItem: an item on an actor whose quantity was just saved as 0 (or less) is deleted, whoever changed it (the sheet, a macro, an action). Only the client that made the change deletes, so it happens once.
 */
export function removeUsedUpStack(item, changes, options, userId) {
  if (userId !== game.user.id || item.parent?.documentName !== "Actor") return;
  if (!foundry.utils.hasProperty(changes, "system.quantity") || !isUsedUpStack(item.type, item.system.quantity)) return;
  item.delete().catch(error => console.error("Scarmark | removing a used-up stack failed", error));
}

/** Can this item be stacked (is it in STACK_TYPES)? */
export const isStackable = (item) => STACK_TYPES.includes(item?.type);

/** What belongs to the original item and is left out of a copy of it. */
const COPY_DROPS = ["_id", "_stats", "folder", "ownership"];

/** The data of a new item made from a stack item: a copy of it with its own `quantity` and without what belongs to the original. */
export function stackCopyOf(item, quantity) {
  const copy = item.toObject();
  for (const key of COPY_DROPS) delete copy[key];
  copy.system.quantity = quantity;
  return copy;
}

/** The item update option of a change that only moves units between the stacks of one container (a merge, a rollback): the container gets no heavier overall, so its capacity is not checked (refuseOverfilling). A new object each time: Foundry writes into the options of an update (parent), so a shared or frozen one fails ("object is not extensible"). */
export const repack = () => ({ scarmarkRepack: true });

/** Put the quantity of a stack back after a step that came after changing it failed. A restore that fails is only logged: the caller throws the error that made it necessary. */
export async function restoreQuantity(item, quantity, what) {
  try {
    await item.update({ "system.quantity": quantity }, repack());
  } catch (rollback) {
    console.error(`Scarmark | ${what} rollback`, rollback);
  }
}

/** Move `parts.moved` of a stack into a new item and keep `parts.keep` (the rest of `quantity`). Undoes the first step if creating the new item fails. Returns the new item. */
async function splitOff(actor, item, quantity, parts) {
  const copy = stackCopyOf(item, parts.moved);
  await item.update({ "system.quantity": parts.keep });
  try {
    const [created] = await actor.createEmbeddedDocuments("Item", [copy]);
    return created;
  } catch (error) {
    await restoreQuantity(item, quantity, "split");
    throw error;
  }
}

/**
 * Split exactly one unit off a stack into its own item, for a change that belongs to one physical thing, not to however many are stacked together (an alteration, a repair: sharpening one knife of a pair must not sharpen both). Undoes the first step if creating the new item fails.
 *
 * @param {Actor} actor
 * @param {string} id the item to split
 * @returns {Promise<Item>} the new one-unit item to act on, or the item itself when its quantity is already 1 (or it does not stack: nothing to split)
 */
export async function splitOneUnit(actor, id) {
  const before = actor.items.get(id);
  // The common case (quantity already 1, or an item that does not stack) needs no lock at all: nothing is about to change.
  if (!before || !isStackable(before) || !splitOneQuantity(Number(before.system?.quantity))) return before;
  return locked([actor], async () => {
    const item = actor.items.get(id);
    const quantity = Number(item?.system?.quantity);
    const parts = item ? splitOneQuantity(quantity) : null;
    return parts ? splitOff(actor, item, quantity, parts) : item;
  });
}

/** Split a stack in two: half (rounded up) stays, the rest becomes a new item. */
export async function splitStack(actor, id) {
  await runLocked([actor], async () => {
    const item = actor.items.get(id);
    // A measured lump splits in two halves of its amount; a stack of units splits by quantity.
    if (item && isMeasuredItem(item.system.tags) && Number(item.system.quantity) === 1) {
      const halves = splitLump(item.system);
      if (!halves) return;
      const before = { "system.weight": item.system.weight, "system.value": item.system.value };
      const copy = stackCopyOf(item, 1);
      copy.system.weight = halves.moved.weight;
      copy.system.value = halves.moved.value;
      await item.update({ "system.weight": halves.keep.weight, "system.value": halves.keep.value }, repack());
      try { await actor.createEmbeddedDocuments("Item", [copy]); } catch (error) { await item.update(before, repack()); throw error; }
      ui.notifications.info(T("split", { name: item.name, keep: `${halves.keep.weight} kg`, moved: `${halves.moved.weight} kg` }));
      return;
    }
    const quantity = Number(item?.system.quantity);
    const parts = item ? splitQuantity(quantity) : null;
    if (!parts) return;
    await splitOff(actor, item, quantity, parts);
    ui.notifications.info(T("split", { name: item.name, keep: parts.keep, moved: parts.moved }));
  });
}

/** Merge every stack identical to this one (same name, container and properties; only the quantity differs) into this item. Repairs the quantity if deleting the others fails. */
export async function mergeStacks(actor, id) {
  await runLocked([actor], async () => {
    const item = actor.items.get(id);
    if (!item) return;

    const { peers, matches } = mergeCandidates(actor.items.contents, item, i => stackSignature(i.toObject()));
    if (matches.length < 2) {
      if (peers.length > 1) ui.notifications.warn(T("mergeDiffers"));
      return;
    }

    const others = matches.filter(i => i.id !== id);

    // Lumps of a measured substance merge by their amounts: one lump with the weight and the value of all of them.
    if (isMeasuredItem(item.system.tags)) {
      const lump = mergedLump(matches.map(i => i.system));
      const before = { "system.quantity": item.system.quantity, "system.weight": item.system.weight, "system.value": item.system.value };
      await item.update({ "system.quantity": 1, "system.weight": lump.weight, "system.value": lump.value }, repack());
      try {
        await actor.deleteEmbeddedDocuments("Item", others.map(i => i.id));
        if (others.some(i => actor.items.has(i.id))) throw new Error(T("mergeLeft"));
      } catch (error) {
        await item.update(before, repack());
        throw error;
      }
      ui.notifications.info(T("mergedLumps", { name: item.name, count: matches.length, total: `${lump.weight} kg` }));
      return;
    }

    const total = matches.reduce((n, i) => n + Number(i.system.quantity), 0);
    if (!Number.isSafeInteger(total)) throw new Error(T("tooMany"));

    await item.update({ "system.quantity": total }, repack());
    try {
      await actor.deleteEmbeddedDocuments("Item", others.map(i => i.id));
      if (others.some(i => actor.items.has(i.id))) throw new Error(T("mergeLeft"));
    } catch (error) {
      const remaining = others.filter(i => actor.items.has(i.id));
      const repaired = total - remaining.reduce((n, i) => n + Number(i.system.quantity), 0);
      await restoreQuantity(item, repaired, "merge");
      throw error;
    }
    ui.notifications.info(T("merged", { name: item.name, count: matches.length, total }));
  });
}

/** The container item with this id on an actor, or null. */
export const getContainer = (actor, id) => {
  const item = actor?.items.get(id);
  return item?.type === "container" ? item : null;
};

/**
 * preUpdateItem: a container is not moved into a container where the nesting rule says no (by the item sheet, a macro, anything): the change is refused with a notice.
 */
export function refuseDeepNesting(item, changes) {
  const place = foundry.utils.getProperty(changes, "system.container");
  const actor = item.parent;
  if (!place || item.type !== "container" || actor?.documentName !== "Actor") return true;
  if (canStoreInto(actor.items.contents, place, movedOf(actor.items.contents, item, true))) return true;
  warn("SCARMARK.Container.cannotNest");
  return false;
}

const QUIVER_WARNINGS = { kind: "SCARMARK.Container.quiverKind", count: "SCARMARK.Container.quiverFull" };

/** A polearm (the Polearm box of a weapon) goes into no container: its shaft sticks out of any bag. */
const sticksOut = (item) => item.type === "weapon" && isPolearm(item);

/**
 * preUpdateItem: no polearm goes into a container, a quiver or bolt case takes only its own ammunition and at most QUIVER_CAPACITY pieces (rules/inventory.mjs quiverRefusal), and nothing goes into a container that has no room for it (rules/inventory.mjs fullContainer): neither an item that is moved in (by the store dialog, a drop, the item sheet, a macro) nor more units of a stack that is in it. What is already over the capacity stays, and can be taken out.
 */
export function refuseOverfilling(item, changes, options) {
  const actor = item.parent;
  if (actor?.documentName !== "Actor" || options?.scarmarkRepack) return true;
  const current = item.system.container ?? "";
  const place = foundry.utils.getProperty(changes, "system.container") ?? current;
  const quantity = Number(item.system.quantity ?? 1);
  const next = Number(foundry.utils.getProperty(changes, "system.quantity") ?? quantity);
  const moved = place !== current;
  if (!place || (!moved && !(next > quantity))) return true;
  if (moved && sticksOut(item)) {
    warn("SCARMARK.Container.polearm");
    return false;
  }
  const unit = quantity > 0 ? ownWeight(item) / quantity : 0;
  const added = moved ? unit * next + contentsWeight(actor.items.contents, item.id) : unit * (next - quantity);
  const refusal = quiverRefusal(actor.items.contents, place, item, next, item.id);
  if (refusal) {
    warn(QUIVER_WARNINGS[refusal]);
    return false;
  }
  if (!fullContainer(actor.items.contents, place, added, moved ? item.id : undefined)) return true;
  warn("SCARMARK.Container.full");
  return false;
}

/**
 * Move an item to another actor (or into a container of the same actor), taking a container's contents along.
 *
 * Between actors the copies are created first and checked, and only then are the originals deleted; if anything fails the copies (or the restored originals) are cleaned up again. A container takes everything stored in it, containers inside it and their contents too. A container goes into another container only where the nesting rule allows (rules/inventory.mjs canStoreInto: a pouch in a backpack, no purse in that pouch); where it does not, it lands at the top level.
 *
 * @param {Actor} source the actor that has the item now
 * @param {Actor} target the actor that gets it (may be the same actor)
 * @param {string} id the moved item's id on the source
 * @param {string} [place] id of the container on the target to put it in ("" for none)
 * @param {{anyWeight?: boolean}} [options] anyWeight: the capacity of `place` is not checked (a taken chest keeps what it held)
 *
 * A move into a container that has no room, or of a polearm into any container, does nothing but tell the user; with anyWeight a polearm lands outside the container.
 */
export async function containerTransfer(source, target, id, place = "", { anyWeight = false } = {}) {
  const item = source?.items.get(id);
  if (!item) throw new Error(T("missingItem"));
  // Skills, natural weapons and natural armor stay with their character unless a GM moves them.
  if (source.uuid !== target.uuid && [item, ...descendantsOf(source.items.contents, id)].some(isProtectedItem) && !game.user?.isGM) throw new Error(T("protected"));
  const where = placeFor(source, target, item, place, anyWeight);
  if (where === null) return;
  if (source.uuid === target.uuid) {
    await item.update({ "system.container": where, "system.carried": true }, anyWeight ? repack() : {});
    return;
  }
  await moveBetweenActors(source, target, id, where);
}

/** The container of the target an item may go into, "" for none: the one asked for unless the nesting rule, a polearm (with `anyWeight`) or a lack of room puts it outside. Null when the move is refused (the user is told); throws when the container is not on the target. */
function placeFor(source, target, item, place, anyWeight = false) {
  const id = item.id;
  if (place && !getContainer(target, place)) throw new Error(T("noTargetContainer"));
  if (place && !canStoreInto(target.items.contents, place, movedOf(source.items.contents, item, source.uuid === target.uuid))) place = "";
  if (place && sticksOut(item)) {
    if (!anyWeight) {
      warn("SCARMARK.Container.polearm");
      return null;
    }
    place = "";
  }
  if (place && !anyWeight) {
    const refusal = quiverRefusal(target.items.contents, place, item, Number(item.system.quantity ?? 1), source.uuid === target.uuid ? id : undefined);
    if (refusal) {
      warn(QUIVER_WARNINGS[refusal]);
      return null;
    }
    const added = ownWeight(item) + contentsWeight(source.items.contents, id);
    if (fullContainer(target.items.contents, place, added, source.uuid === target.uuid ? id : undefined)) {
      warn("SCARMARK.Container.full");
      return null;
    }
  }
  return place;
}

/** Move an item with what it holds to another actor: the copies are created and checked first, the originals deleted after; when a step fails the copies (or the restored originals) are cleaned up again, and when even that fails the user is told to check by hand. */
async function moveBetweenActors(source, target, id, place) {
  const snapshot = () => {
    const root = source.items.get(id);
    if (!root) return [];
    return [root, ...descendantsOf(source.items.contents, id)].map(doc => doc.toObject());
  };

  const originals = snapshot();
  const before = JSON.stringify(originals);
  const { copies, ids } = buildTransferCopies(originals, id, place, new Set(target.items.map(doc => doc.id)), () => foundry.utils.randomID());
  const newIds = [...ids.values()];
  let deleting = false;

  try {
    await target.createEmbeddedDocuments("Item", copies, { keepId: true });

    const valid = copies.every(data => {
      const created = target.items.get(data._id);
      return created
        && created.type === data.type
        && created.name === data.name
        && created.system.container === data.system.container
        && Number(created.system.quantity ?? 1) === Number(data.system.quantity ?? 1);
    });
    if (!valid) throw new Error(T("targetIncomplete"));

    if (JSON.stringify(snapshot()) !== before || (place && !getContainer(target, place))) throw new Error(T("changedDuringMove"));

    deleting = true;
    await source.deleteEmbeddedDocuments("Item", originals.map(data => data._id));
    if (originals.some(data => source.items.has(data._id))) throw new Error(T("sourceNotRemoved"));
  } catch (error) {
    // The source is gone completely: the move is done.
    if (deleting && originals.every(data => !source.items.has(data._id))) return;

    try {
      if (deleting) {
        const missing = originals.filter(data => !source.items.has(data._id));
        if (missing.length) await source.createEmbeddedDocuments("Item", missing, { keepId: true });
        if (originals.some(data => !source.items.has(data._id))) throw new Error(T("sourceNotRestored"));
      }
      const created = newIds.filter(newId => target.items.has(newId));
      if (created.length) await target.deleteEmbeddedDocuments("Item", created);
      if (newIds.some(newId => target.items.has(newId))) throw new Error(T("copiesLeft"));
    } catch (rollbackError) {
      console.error("Scarmark | transfer needs a manual check", { error, rollbackError, source: source.uuid, target: target.uuid, originals, newIds });
      throw new Error(T("moveFailed"));
    }
    throw error;
  }
}

/**
 * preCreateItem: an item created on an actor must not point at a container that is not on that actor (it was dropped from a container of another actor). Moves made by containerTransfer (keepId) are left alone.
 */
export function clearStaleContainer(item, data, options) {
  const ref = item.system?.container;
  if (!ref || options?.keepId || item.parent?.documentName !== "Actor") return;
  if (item.parent.items.has(ref)) return;
  item.updateSource({ "system.container": "" });
}

/**
 * Re-order an item within one list: place `source` before or after `target` among the listed rows and renumber their `sort` (only the items whose number changes are written).
 *
 * @param {Actor} actor
 * @param {string} sourceId the dragged item
 * @param {string} targetId the row it was dropped on
 * @param {string[]} rowIds the item ids of the list, in displayed order (must include the source)
 * @param {boolean} below true to place it after the target row
 * @returns {Promise<Item[]>} the updated items (none when nothing changes)
 */
export async function reorderItems(actor, sourceId, targetId, rowIds, below) {
  const items = actor.items;
  const source = items.get(sourceId);
  if (!source || targetId === sourceId || !rowIds.includes(sourceId)) return [];

  const ordered = rowIds.map(id => items.get(id)).filter(i => i && i.id !== sourceId);
  let index = ordered.findIndex(i => i.id === targetId);
  if (below) index += 1;
  ordered.splice(index, 0, source);

  const density = CONST.SORT_INTEGER_DENSITY ?? 100000;
  const updates = ordered
    .map((item, i) => ({ _id: item.id, sort: (i + 1) * density }))
    .filter(u => items.get(u._id).sort !== u.sort);
  if (!updates.length) return [];
  return actor.updateEmbeddedDocuments("Item", updates);
}

/** After an item was dropped on `target` and created there: delete the original when it came from another actor (a drag between actors moves, a drop from the world or a compendium copies). */
export async function deleteMovedOriginal(target, item, created) {
  const source = item.parent;
  if (created && source?.documentName === "Actor" && source.uuid !== target.uuid) {
    await item.delete().catch(err => console.warn("Scarmark | could not remove moved item from source", err));
  }
}

/** Store an item into a container of the same actor, chosen via a dialog (there may be several). */
export async function storeIntoContainer(actor, item) {
  if (sticksOut(item)) {
    warn("SCARMARK.Container.polearm");
    return;
  }
  const all = actor.items.filter(i => i.type === "container");
  if (!all.length) {
    warn("SCARMARK.Container.noContainers");
    return;
  }
  // A container is offered only if the item may go into it (not itself, not one it holds, not one that is already inside another) and there is room for it, with what it holds, in it and in the containers it sits in. They come in the order of the Containers section of the Gear tab.
  const items = actor.items.contents;
  const moved = movedOf(items, item, true);
  const added = ownWeight(item) + contentsWeight(items, item.id);
  const refusalOf = (box) => quiverRefusal(items, box.id, item, Number(item.system.quantity ?? 1), item.id);
  const fits = (box) => box.id !== item.system.container && canStoreInto(items, box.id, moved) && !refusalOf(box) && !fullContainer(items, box.id, added, item.id);
  const containers = containerTree(items).filter(({ box }) => fits(box));
  if (!containers.length) {
    warn(all.some(box => canStoreInto(items, box.id, moved)) ? "SCARMARK.Container.full" : "SCARMARK.Container.cannotNest");
    return;
  }

  const options = containers
    .map(({ box, depth }) => `<option value="${box.id}">${"&nbsp;&nbsp;&nbsp;".repeat(depth)}${esc(box.name)}</option>`)
    .join("");
  const chosen = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("SCARMARK.Container.storeTitle") },
    content: `
      <div class="form-group">
        <label for="sm-store-container">${game.i18n.localize("SCARMARK.Container.storeInto")}</label>
        <select id="sm-store-container" name="container">${options}</select>
      </div>`,
    ok: {
      label: game.i18n.localize("SCARMARK.Container.store"),
      callback: (event, button) => fieldValue(button.form, "container")
    },
    rejectClose: false
  });
  if (chosen) item.update({ "system.container": chosen });
}

/**
 * Unpack: take an item out of its container, or empty a container (everything stored directly in it goes back to the inventory). A container that is itself stored in another one is taken out of that one instead (a pouch out of the backpack, with what it holds).
 * Items whose container no longer exists are taken out too.
 */
export async function unpackItem(actor, item) {
  if (item.type !== "container" || actor.items.has(item.system.container)) return void item.update({ "system.container": "" });
  const stored = actor.items.filter(other => other.system?.container === item.id && other.id !== item.id);
  if (stored.length) await actor.updateEmbeddedDocuments("Item", stored.map(i => ({ _id: i.id, "system.container": "" })));
}
