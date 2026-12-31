/** Where the system reads its compendium content: a world compendium of the same name as a system one adds to it and wins on a name clash (a GM's own skill or alteration next to the shipped ones). */

import { SYSTEM_ID } from "../constants.mjs";
import { keyOf } from "../rules/names.mjs";
import { nameKey } from "../rules/names.mjs";
import { collator } from "./i18n.mjs";

/** Lowercase, collapse whitespace and fold every Unicode dash to "-", so spellings that differ only in case, spacing or dash kind compare equal (rules/names.mjs nameKey, the one name key of the system). */
export const normalizeName = nameKey;

/** Compares two things by their `name` (for sort), the way the user's language orders names (see collator). */
export const compareNames = (a, b) => collator().compare(a.name, b.name);

/** The part of a pack id after the package: "actions" for "scarmark.actions" and for "world.actions". */
export const shortName = (collection) => String(collection).slice(String(collection).indexOf(".") + 1);

/** The uuid of the entry `id` of a pack (what an index entry without a uuid of its own is given). */
export const packEntryUuid = (pack, id) => `Compendium.${pack.collection}.${pack.documentName}.${id}`;

/** Whether a reference (a uuid, or the id of a document of an item) points into a compendium. */
export const isCompendiumUuid = (reference) => String(reference ?? "").startsWith("Compendium.");

/** Whether a pack is a world compendium (id "world.<name>"). */
export const isWorldPack = (pack) => String(pack?.collection).startsWith("world.");

/** Whether a document may be written: it is not in a compendium, or its compendium is not locked (a sheet fills in missing choices only then). */
export const inUnlockedPack = (document) => !document.pack || !game.packs.get(document.pack)?.locked;

/**
 * The compendiums of one kind of document that belong to this system or to the world (not the ones of modules).
 *
 * @param {string} documentName e.g. "Item", "ActiveEffect"
 * @param {{ visible?: boolean }} [options] visible (default true): only the packs this user may see
 */
export const ownPacks = (documentName, { visible = true } = {}) => (game.packs?.filter(pack => pack.documentName === documentName && (pack.metadata?.packageName === SYSTEM_ID || isWorldPack(pack)) && (!visible || pack.visible !== false)) ?? []);

/**
 * The packs behind a system pack id, in priority order: the world pack of the same short name first (`world.actions` for `scarmark.actions`), then the system pack. Only packs of one kind of document are returned (the given one, else the kind of the system pack, else of the world pack), and only packs this user may see.
 *
 * @param {string} systemPackId e.g. PACKS.actions
 * @param {string} [documentName] e.g. "ActiveEffect": only packs of this kind
 * @returns {CompendiumCollection[]} zero, one or two packs
 */
function packsFor(systemPackId, documentName) {
  const system = game.packs?.get?.(systemPackId);
  const world = game.packs?.get?.(`world.${shortName(systemPackId)}`);
  const kind = documentName ?? system?.documentName ?? world?.documentName;
  return [world, system].filter(pack => pack && pack.visible !== false && pack.documentName === kind);
}

/**
 * The entries of all packs behind a system pack id, one per normalized name: the world entry wins, the system entry fills the gaps. Each entry knows its pack, so a document can be fetched from the right one.
 *
 * @param {string} systemPackId e.g. PACKS.actions
 * @param {string} [documentName] e.g. "ActiveEffect": only packs of this kind (see packsFor)
 * @param {string[]} [fields] more fields the index entries are asked for (each entry hands its index entry on as `index`)
 * @returns {Promise<{name: string, key: string, id: string, img?: string, uuid: string, pack: CompendiumCollection, index: object}[]>}
 */
export async function mergedEntries(systemPackId, documentName, fields = []) {
  const byName = new Map();
  for (const pack of packsFor(systemPackId, documentName)) {
    const index = await pack.getIndex({ fields: ["flags.world.smCsOriginal", "flags.scarmark.key", ...fields] });
    for (const entry of index) {
      if (!entry.name) continue;
      const key = normalizeName(entry.name);
      if (byName.has(key)) continue;
      byName.set(key, { name: entry.name, key: keyOf(entry), id: entry._id, img: entry.img, uuid: entry.uuid ?? packEntryUuid(pack, entry._id), pack, index: entry });
    }
  }
  return [...byName.values()];
}

/** The entries of the compendium behind a system pack id (see mergedEntries) as [{ uuid, name, img }], sorted by name: what a picker of library entries lists. */
export async function listEntries(systemPackId, documentName) {
  const entries = (await mergedEntries(systemPackId, documentName)).map(({ uuid, name, img }) => ({ uuid, name, img }));
  return entries.sort(compareNames);
}

/**
 * The standalone compendiums of this system and of the world that hold one kind of document, as the groups an Add menu lists: [{ label, entries: [{ uuid, name, img }] }], groups and entries sorted by name. A world compendium of the same name as a system one adds its entries to the group and wins on a name clash; a world compendium with no system counterpart is a group of its own. Packs the user may not see and groups left empty are left out.
 *
 * @param {string} documentName e.g. "ActiveEffect", "Item"
 * @param {object} [options]
 * @param {string[]} [options.skip] short names of packs that are not offered
 * @param {(entry: object) => boolean} [options.accept] keeps an entry of the index (see `fields`)
 * @param {string[]} [options.fields] the index fields `accept` reads
 */
export async function libraryGroups(documentName, { skip = [], accept = () => true, fields = [] } = {}) {
  const packs = ownPacks(documentName).filter(p => !skip.includes(shortName(p.collection)));
  const groups = [];
  for (const packName of new Set(packs.map(p => shortName(p.collection)))) {
    const systemId = `${SYSTEM_ID}.${packName}`;
    const entries = (await mergedEntries(systemId, documentName, fields)).filter(entry => accept(entry.index)).map(({ uuid, name, img }) => ({ uuid, name, img }));
    entries.sort(compareNames);
    const label = (packs.find(p => p.collection === systemId) ?? packs.find(p => p.collection === `world.${packName}`)).metadata.label;
    if (entries.length) groups.push({ label, entries });
  }
  return groups.sort((a, b) => collator().compare(a.label, b.label));
}

/** Write into a compendium, unlocking it for the write when it is locked (a system one) and locking it again after, whatever the write did. Returns what the write returned. */
export async function writeUnlocked(pack, write) {
  const locked = pack.locked;
  if (locked) await pack.configure({ locked: false });
  try {
    return await write();
  } finally {
    if (locked) await pack.configure({ locked: true });
  }
}
