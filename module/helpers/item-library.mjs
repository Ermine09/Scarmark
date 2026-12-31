/** The item library: the items of the compendiums of this system and of the world that an Add button of an actor sheet offers, and copying one onto the actor. */
import { SYSTEM_ID } from "../constants.mjs";
import { nameKey } from "../rules/names.mjs";
import { libraryGroups, mergedEntries, ownPacks, shortName } from "./packs.mjs";
import { collator } from "./i18n.mjs";
import { itemEntryMatches } from "../view/add-menu.mjs";

/** The fields an index entry needs for itemEntryMatches. */
const INDEX_FIELDS = ["type", "system.category", "system.rune", "system.consumable", "system.religion"];

/**
 * The compendium items an Add button offers, grouped by compendium (see libraryGroups).
 *
 * @param {object} spec what the button adds (see itemEntryMatches); `exclude(entry)` (optional) leaves an entry out, e.g. a skill the character has already
 */
export function listItemLibrary(spec) {
  return libraryGroups("Item", { fields: INDEX_FIELDS, accept: entry => itemEntryMatches(entry, spec) && !spec.exclude?.(entry) });
}

/** The data of an item to keep or put somewhere else: a plain copy without the fields that belong to its place (id, stats, folder, ownership, sort), outside any container. */
export function itemCopyData(item) {
  const data = item.toObject();
  for (const key of ["_id", "_stats", "folder", "ownership", "sort"]) delete data[key];
  if (data.system && "container" in data.system) data.system.container = "";
  return data;
}

/** The data of a library item to keep with something (a part of an item, the result of a formula): a copy without the fields that belong to its place; null when the uuid no longer resolves to an item. */
export async function librarySnapshot(uuid) {
  const entry = await fromUuid(uuid);
  return entry?.documentName === "Item" ? itemCopyData(entry) : null;
}

/** The copy data of the library items the uuids name (what no longer resolves to an item is left out). */
async function copyDataOf(uuids) {
  const entries = await Promise.all(uuids.map(uuid => fromUuid(uuid)));
  return entries.filter(entry => entry?.documentName === "Item").map(itemCopyData);
}

/** Put a copy of a library item on an actor; returns it, or null when the uuid no longer resolves to an item. The copy keeps its data and effects; it starts outside any container. */
export async function copyLibraryItem(actor, uuid) {
  const [data] = await copyDataOf([uuid]);
  if (!data) return null;
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  return created ?? null;
}

/** Every tag the items of the Item compendiums of the system and of the world carry, sorted: what a tag field can pick from. */
export async function libraryTags() {
  const tags = new Set();
  for (const pack of ownPacks("Item")) {
    for (const entry of await pack.getIndex({ fields: ["system.tags"] })) for (const tag of entry.system?.tags ?? []) tags.add(tag);
  }
  return [...tags].sort((a, b) => collator().compare(a, b));
}

/** Every item of the Item compendiums of the system and of the world as `{ uuid, name, type, img, tags, value }`, one per name (a world item wins over a system one of the same name, see mergedEntries): what a shop can be stocked from. */
export async function libraryItems() {
  const byName = new Map();
  for (const name of new Set(ownPacks("Item").map(pack => shortName(pack.collection)))) {
    for (const { uuid, name: itemName, img, index } of await mergedEntries(`${SYSTEM_ID}.${name}`, "Item", ["type", "system.tags", "system.value"])) {
      const key = nameKey(itemName);
      if (byName.has(key)) continue;
      byName.set(key, { uuid, name: itemName, type: index.type, img, tags: index.system?.tags ?? [], value: Number(index.system?.value) || 0 });
    }
  }
  return [...byName.values()];
}

/** Put copies of library items on an actor in one go (loose, outside any container); returns how many were made. */
export async function copyLibraryItems(actor, uuids) {
  const data = await copyDataOf(uuids);
  if (data.length) await actor.createEmbeddedDocuments("Item", data);
  return data.length;
}
