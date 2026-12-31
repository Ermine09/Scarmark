/**
 * "Update from library": find the copies of action compendium entries, library effects and library items in the world, show what would change, and make them identical to their parents again (the pure rules are in rules/library-sync.mjs).
 *
 * The window shows a report first; nothing is written until the GM picks a button. A copy whose parent is gone is only listed, never changed or removed. An item on a character (gear and containers) is replaced with its library item, keeping its quantity, container and carried flag: the item it remembers, or else the single item of the item compendiums with its name (a match by name, which Update also records as its link). Copies that were made before actions remembered their parent can be linked by name (a single match only).
 *
 * Out of scope: the contents of compendiums (open the pack's items from a world copy). Update from library leaves the effects put on characters alone (running game state); "Synchronize children" of a library effect does not: it makes every effect of that name the same (reportFor, childrenByName).
 */
import { ACTION_ENTRY_TYPE, LIBRARY_ITEM_TYPES } from "../config/index.mjs";
import { withDeletions } from "./forced-deletion.mjs";
import { planActionRefresh, missingEntryActions, planRelinks, effectRefresh, effectParentOf, itemParentOf, itemLibraryMatch, planItemRefresh, kindOf, nameKey, libraryNameOf } from "../rules/index.mjs";
import { libraryEffectsNamed } from "./effect-names.mjs";
import { listActionLibrary, readActionEntry } from "./action-library.mjs";
import { ownPacks } from "./packs.mjs";
import { esc } from "./escape.mjs";
import { localizer } from "./i18n.mjs";
import { warn } from "./notify.mjs";

const T = localizer("SCARMARK.Sync");

/** Whether a document stores a list of actions. */
const hasActions = (document) => Array.isArray(document?._source?.system?.actions);

/** Whether a document is an item of a character of a kind that is replaced as a whole (see LIBRARY_ITEM_TYPES): it may be a copy of a library item. */
const isLibraryCandidate = (document) => document?.documentName === "Item" && document.parent?.documentName === "Actor" && LIBRARY_ITEM_TYPES.includes(document.type);

/** Whether a document can hold copies of library entries: it has a list of actions (its copies of action entries) or effects (its copies of library effects), or it is an item that may be a copy of a library item. A character has effects and no actions. */
const holdsCopies = (document) => hasActions(document) || Array.from(document?.effects ?? []).length > 0 || isLibraryCandidate(document);

/**
 * Every document of the world that holds actions or effects: the items of the world, the actors and their items, the actors of unlinked tokens and their items, and the region behaviors of the scenes. Action entries are the parents, so they are left out. Compendiums are not searched.
 *
 * @returns {{document: foundry.abstract.Document, where: string}[]}
 */
function collectTargets() {
  const out = [];
  const add = (document, where) => { if (holdsCopies(document)) out.push({ document, where }); };
  const addActor = (actor, where) => {
    add(actor, where);
    for (const item of actor.items) if (item.type !== ACTION_ENTRY_TYPE) add(item, `${where} > ${item.name}`);
  };
  for (const item of game.items) if (item.type !== ACTION_ENTRY_TYPE) add(item, item.name);
  for (const actor of game.actors) addActor(actor, actor.name);
  for (const scene of game.scenes) {
    for (const token of scene.tokens) if (!token.actorLink && token.actor) addActor(token.actor, `${scene.name}: ${token.name}`);
    for (const region of scene.regions) for (const behavior of region.behaviors) add(behavior, `${scene.name}: ${region.name}`);
  }
  return out;
}

/** The effects of a document that are copies of a library effect: [{ effect, source }] (rules/library-sync.mjs effectParentOf says where an effect remembers its parent). */
const libraryCopies = (document) => Array.from(document.effects ?? [])
  .map(effect => ({ effect, source: effectParentOf(effect._source, document.documentName === "Item") }))
  .filter(copy => copy.source);

/** The document a uuid names, or null; an error (a broken compendium, a bad uuid) is logged, so a parent that could not be read is not taken for one that is gone without a trace. */
const readParent = (uuid) => fromUuid(uuid).catch(error => {
  console.warn("Scarmark | update from library could not read", uuid, error);
  return null;
});

/** The stored actions of an entry of the action compendium as { name, actions }, or null when the uuid names nothing of the kind. */
export async function loadEntry(uuid) {
  const entry = await readActionEntry(uuid, readParent);
  return entry && { name: entry.name, actions: entry.actions };
}

/** Every gear item and container of those compendiums as { uuid, name, type } (the candidates of a match by name). */
async function loadItemLibrary() {
  const lists = await Promise.all(ownPacks("Item", { visible: false }).map(async pack => Array.from(await pack.getIndex({ fields: ["type"] }))));
  return lists.flat().filter(entry => LIBRARY_ITEM_TYPES.includes(entry.type)).map(({ uuid, name, type }) => ({ uuid, name, type }));
}

/** The library item of an item of a character: the one it remembers, else the single one with its name and kind. { uuid, via } when there is one, { ambiguous: uuids } when two match, null when it is the character's own. */
function parentOfItem(document, itemLibrary) {
  const own = itemParentOf(document._source);
  if (own) return { uuid: own, via: "link" };
  const match = itemLibraryMatch(document._source, itemLibrary);
  if (match.status === "link") return { uuid: match.uuid, via: "name" };
  return match.status === "ambiguous" ? { ambiguous: match.uuids } : null;
}

/** What an update would do to an item that is a copy of a library item: its library item is `parent` (plain data, null when it is gone). A match by name carries `link`, the uuid the update records on the item. */
function planOfItem(document, parent, link = "") {
  if (!parent) return { status: "noEntry" };
  const plan = planItemRefresh(document._source, parent, Array.from(document.effects ?? [], effect => effect._source));
  return plan.status === "update" && link ? { ...plan, link } : plan;
}

/** The counter of each status of an item plan that something is wrong with or would change. */
const ITEM_COUNT = { update: "itemUpdate", noEntry: "itemNoEntry", wrongKind: "itemWrongKind", renamed: "itemRenamed", ambiguous: "itemAmbiguous" };

/** The compendium a library item is in, as the id of the pack ("scarmark.currencies" from "Compendium.scarmark.currencies.Item.abc"). */
const packOf = (uuid) => String(uuid).replace(/^Compendium\./, "").replace(/\.Item\..*$/, "");

/** Every entry of the action compendium as { uuid, name, actions } (the candidates of a link by name). */
export async function loadLibrary() {
  const listed = await listActionLibrary();
  const loaded = await Promise.all(listed.map(async ({ uuid }) => ({ uuid, entry: await loadEntry(uuid) })));
  return loaded.filter(({ entry }) => entry).map(({ uuid, entry }) => ({ uuid, ...entry }));
}

/** The ids of the effects of a document that are copies of a library effect, each with the uuid of its parent: { effectId: parentUuid }. */
export const ownCopiesOf = (document) => Object.fromEntries(libraryCopies(document).map(({ effect, source }) => [effect.id, source]));

/** Look up everything the targets are copies of, at the same time (a world can have many): the action entries and library effects they name, the library item of each item of a character, and (when an action has no link) the whole action library. */
async function loadParents(targets) {
  const entryUuids = new Set();
  const effectUuids = new Set();
  let wantsLibrary = false;
  for (const { document } of targets) {
    for (const action of document._source.system.actions ?? []) {
      if (action?.source) entryUuids.add(action.source);
      else if (action?.name) wantsLibrary = true;
    }
    for (const { source } of libraryCopies(document)) effectUuids.add(source);
  }
  const entries = new Map(await Promise.all([...entryUuids].map(async uuid => [uuid, await loadEntry(uuid)])));
  const effects = new Map(await Promise.all([...effectUuids].map(async uuid => [uuid, (await readParent(uuid))?.toObject() ?? null])));
  // The library item of each item of a character, then the library items themselves.
  const candidates = targets.filter(({ document }) => isLibraryCandidate(document)).map(({ document }) => document);
  const itemLibrary = candidates.some(document => !itemParentOf(document._source)) ? await loadItemLibrary() : [];
  const itemParents = new Map(candidates.map(document => [document, parentOfItem(document, itemLibrary)]));
  const itemUuids = new Set([...itemParents.values()].filter(found => found?.uuid).map(found => found.uuid));
  const items = new Map(await Promise.all([...itemUuids].map(async uuid => [uuid, (await readParent(uuid))?.toObject() ?? null])));
  const library = wantsLibrary ? await loadLibrary() : [];
  return { entries, effects, itemParents, items, library };
}

/** What an update would do to one document, from the parents already read (loadParents); null when nothing would happen and nothing is wrong. */
function planDocument(document, where, parents) {
  const { entries, effects, itemParents, items, library } = parents;
  const stored = document._source.system.actions ?? [];
  const copies = libraryCopies(document);
  const name = (index) => stored[index]?.name || stored[index]?.kind || `#${index + 1}`;

  const actions = [
    ...planActionRefresh(stored, uuid => entries.get(uuid), ownCopiesOf(document))
      .filter(plan => ["update", "noEntry", "noAction"].includes(plan.status))
      .map(plan => ({ ...plan, name: name(plan.index) })),
    // The actions an entry gained after it was copied here (a bundle that got one more effect).
    ...missingEntryActions(stored, uuid => entries.get(uuid), () => foundry.utils.randomID()).map(plan => ({ ...plan, name: plan.next.name }))
  ];
  const relinks = planRelinks(stored, library, kindOf)
    .filter(plan => plan.status === "link" || plan.status === "ambiguous")
    .map(plan => ({ ...plan, name: name(plan.index) }));
  const effectPlans = [];
  for (const { effect, source } of copies) {
    const parent = effects.get(source);
    if (!parent) { effectPlans.push({ id: effect.id, name: effect.name, status: "noEntry" }); continue; }
    const plan = effectRefresh(effect._source, parent);
    if (plan.status === "update") effectPlans.push({ id: effect.id, name: effect.name, ...plan });
  }

  // An item that is replaced takes the actions and effects of its library item with it, so they are not planned on their own.
  const found = itemParents.get(document);
  let itemPlan = null;
  if (found?.ambiguous) itemPlan = { status: "ambiguous", uuids: found.ambiguous };
  else if (found) itemPlan = planOfItem(document, items.get(found.uuid), found.via === "name" ? found.uuid : "");
  if (itemPlan?.status === "update") { actions.length = 0; relinks.length = 0; effectPlans.length = 0; }
  const item = itemPlan && itemPlan.status !== "same" ? itemPlan : null;
  return actions.length || relinks.length || effectPlans.length || item ? { document, where, actions, relinks, effects: effectPlans, item } : null;
}

/** How many plans of each status a report holds (the counts of buildReport). */
export function countReport(entries) {
  const counts = { update: 0, add: 0, effectUpdate: 0, link: 0, ambiguous: 0, noEntry: 0, noAction: 0, effectNoEntry: 0, itemUpdate: 0, itemNoEntry: 0, itemWrongKind: 0, itemRenamed: 0, itemAmbiguous: 0 };
  for (const { actions, relinks, effects, item } of entries) {
    if (item) counts[ITEM_COUNT[item.status]]++;
    for (const plan of actions) counts[plan.status]++;
    for (const plan of relinks) counts[plan.status === "link" ? "link" : "ambiguous"]++;
    for (const plan of effects) counts[plan.status === "update" ? "effectUpdate" : "effectNoEntry"]++;
  }
  return counts;
}

/**
 * Work out what an update would do, without writing anything.
 *
 * @param {{document: foundry.abstract.Document, where: string}[]} [targets] the documents to look at (default: collectTargets())
 * @returns {Promise<{entries: object[], counts: object}>} entries: [{ document, where, actions, relinks, effects, item }] for the documents where something would happen or something is wrong (`item` is the plan of an item that is a copy of a library item, or null); counts: update, effectUpdate, link, ambiguous, noEntry, noAction, effectNoEntry, itemUpdate, itemNoEntry, itemWrongKind, itemRenamed, itemAmbiguous
 */
export async function buildReport(targets = collectTargets()) {
  const parents = await loadParents(targets);
  const entries = targets.map(({ document, where }) => planDocument(document, where, parents)).filter(Boolean);
  return { entries, counts: countReport(entries) };
}

/** Replace an item with its library item as planned (planItemRefresh): its own data first (and the link, for an item matched by name), then its effects. */
async function writeItem(document, { update, effects, link = "" }) {
  const data = withDeletions(link ? { ...update, "_stats.compendiumSource": link } : update);
  if (Object.keys(data).length) await document.update(data);
  if (effects.updates.length) await document.updateEmbeddedDocuments("ActiveEffect", effects.updates.map(plan => ({ _id: plan.id, ...withDeletions(plan.update) })));
  if (effects.creates.length) await document.createEmbeddedDocuments("ActiveEffect", effects.creates, { keepId: true });
}

/** Write the plans of one report entry that were asked for; returns what was done: { items, actions, effects, linked }. */
async function applyEntry(entry, { update, relink }) {
  if (update && entry.item?.status === "update") {
    await writeItem(entry.document, entry.item);
    return { items: 1, actions: 0, effects: 0, linked: 0 };
  }
  const effectUpdates = update ? entry.effects.filter(plan => plan.status === "update") : [];
  if (effectUpdates.length) await entry.document.updateEmbeddedDocuments("ActiveEffect", effectUpdates.map(plan => ({ _id: plan.id, ...withDeletions(plan.update) })));
  const actions = structuredClone(entry.document._source.system.actions ?? []);
  let changed = 0;
  let linked = 0;
  if (update) {
    for (const plan of entry.actions) if (plan.status === "update") { actions[plan.index] = plan.next; changed++; }
    for (const plan of entry.actions) if (plan.status === "add") { actions.push(plan.next); changed++; }
  }
  if (relink) for (const plan of entry.relinks) {
    if (plan.status !== "link" || actions[plan.index]?.source) continue;
    actions[plan.index] = { ...actions[plan.index], source: plan.source, sourceId: plan.sourceId };
    linked++;
  }
  if (changed || linked) await entry.document.update({ "system.actions": actions });
  return { items: 0, actions: changed, effects: effectUpdates.length, linked };
}

/**
 * Write what a report says. `update` makes the copies identical to their parents (items, actions and effects), `relink` links the unlinked copies that matched an entry by name (without changing them: the next report shows what differs).
 *
 * @returns {Promise<{items: number, actions: number, effects: number, linked: number, failed: string[]}>}
 */
export async function applyReport(report, { update = false, relink = false } = {}) {
  const done = { items: 0, actions: 0, effects: 0, linked: 0, failed: [] };
  for (const entry of report.entries) {
    try {
      const part = await applyEntry(entry, { update, relink });
      for (const key of Object.keys(part)) done[key] += part[key];
    } catch (error) {
      console.error("Scarmark | update from library failed for", entry.where, error);
      done.failed.push(entry.where);
    }
  }
  return done;
}

/** A titled list of lines for the window, or "" for no lines. */
const listBlock = (title, lines) => (lines.length
  ? `<details><summary>${esc(title)} (${lines.length})</summary><ul>${lines.map(line => `<li>${esc(line)}</li>`).join("")}</ul></details>`
  : "");

/** The window's content: what would change and what is wrong. */
function reportContent(report) {
  const lines = (pick) => report.entries.flatMap(entry => pick(entry).map(name => `${entry.where}: ${name}`));
  const items = (status) => report.entries.filter(entry => entry.item?.status === status).map(entry => {
    if (status === "ambiguous") return `${entry.where}: ${[...new Set(entry.item.uuids.map(packOf))].join(", ")}`;
    return entry.item.link ? `${entry.where} (${T("byName")})` : entry.where;
  });
  return [
    listBlock(T("willUpdateItems"), items("update")),
    listBlock(T("willUpdateActions"), lines(entry => entry.actions.filter(plan => plan.status === "update").map(plan => plan.name))),
    listBlock(T("willAddActions"), lines(entry => entry.actions.filter(plan => plan.status === "add").map(plan => plan.name))),
    listBlock(T("willUpdateEffects"), lines(entry => entry.effects.filter(plan => plan.status === "update").map(plan => plan.name))),
    listBlock(T("canLink"), lines(entry => entry.relinks.filter(plan => plan.status === "link").map(plan => plan.name))),
    listBlock(T("ambiguous"), lines(entry => entry.relinks.filter(plan => plan.status === "ambiguous").map(plan => plan.name))),
    listBlock(T("noEntry"), lines(entry => [...entry.actions.filter(plan => plan.status === "noEntry"), ...entry.effects.filter(plan => plan.status === "noEntry")].map(plan => plan.name))),
    listBlock(T("noAction"), lines(entry => entry.actions.filter(plan => plan.status === "noAction").map(plan => plan.name))),
    listBlock(T("itemNoEntry"), items("noEntry")),
    listBlock(T("itemWrongKind"), items("wrongKind")),
    listBlock(T("itemRenamed"), items("renamed")),
    listBlock(T("itemAmbiguous"), items("ambiguous"))
  ].join("") || `<p>${esc(T("nothing"))}</p>`;
}

/** Show a report in a dialog and write what the GM picks (applyReport); shared by updateFromLibrary (the whole world or one document) and syncChildrenOf (only the copies of one library entry). Nothing to show is still said, with no buttons to pick. */
async function runReport(report) {
  const { counts } = report;
  const canUpdate = counts.update + (counts.add ?? 0) + counts.effectUpdate + counts.itemUpdate > 0;
  const canLink = counts.link > 0;

  const buttons = [];
  if (canUpdate) buttons.push({ action: "update", label: T("buttonUpdate"), default: true });
  if (canLink) buttons.push({ action: "relink", label: T("buttonLink"), default: !canUpdate });
  buttons.push({ action: "close", label: T("buttonClose"), default: !canUpdate && !canLink });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: T("title") },
    content: reportContent(report),
    buttons,
    rejectClose: false
  });
  if (choice !== "update" && choice !== "relink") return null;

  const done = await applyReport(report, { update: choice === "update", relink: choice === "relink" });
  ui.notifications.info(T("done", { items: done.items, actions: done.actions, effects: done.effects, linked: done.linked }));
  if (done.failed.length) ui.notifications.error(T("failed", { where: done.failed.join(", ") }));
  return done;
}

/**
 * Update the copies of library entries: look, show the report, and write what the GM picks. Without `documents` the whole world is searched (the macro); the Update link of an Actions panel passes its own document.
 *
 * @param {foundry.abstract.Document[]|null} [documents] only these documents, or the whole world
 */
export async function updateFromLibrary(documents = null) {
  if (!game.user.isGM) return warn("SCARMARK.Sync.gmOnly");
  const targets = documents ? documents.filter(holdsCopies).map(document => ({ document, where: document.name })) : collectTargets();
  return runReport(await buildReport(targets));
}

/**
 * The effects of the world that have the name of a library effect and are not planned yet: since a name is unique across every effect compendium (rules/effect-names.mjs), an effect of that name anywhere (on a character, on an item, on a token's actor) is a child of it, whatever it remembers. Each gets the same refresh as a linked copy (effectRefresh: a running countdown and the flags the system keeps stay).
 *
 * @param {object} parent the library effect as plain data
 * @param {Map<foundry.abstract.Document, Set<string>>} planned document -> the ids of its effects already in the report
 * @returns {{document: foundry.abstract.Document, where: string, effects: object[]}[]}
 */
function childrenByName(parent, planned) {
  const key = nameKey(parent.name);
  const found = [];
  for (const { document, where } of collectTargets()) {
    const done = planned.get(document) ?? new Set();
    const effects = [];
    for (const effect of document.effects ?? []) {
      if (done.has(effect.id) || nameKey(libraryNameOf(effect._source)) !== key) continue;
      const plan = effectRefresh(effect._source, parent);
      if (plan.status === "update") effects.push({ id: effect.id, name: effect.name, ...plan });
    }
    if (effects.length) found.push({ document, where, effects });
  }
  return found;
}

/** The report of the whole world (buildReport), narrowed to only what is a copy of this one parent (an action compendium entry's uuid, matched by an action's `source`; or a library effect's uuid, matched by effectParentOf and, since names are unique, by its name): everything a document has that is not this parent's own is left out, and a document left with nothing is dropped. Relinking actions by name and the item library are not part of this.
 *
 * @param {string} parentUuid
 * @returns {Promise<{entries: object[], counts: object}>}
 */
export async function reportFor(parentUuid) {
  const { entries } = await buildReport();
  const narrowed = [];
  for (const entry of entries) {
    const stored = entry.document._source.system?.actions ?? [];
    const actions = entry.actions.filter(plan => (plan.next?.source ?? stored[plan.index]?.source) === parentUuid && (plan.status !== "add" || plan.next.source === parentUuid));
    const copyIds = new Set(libraryCopies(entry.document).filter(copy => copy.source === parentUuid).map(copy => copy.effect.id));
    const effects = entry.effects.filter(plan => copyIds.has(plan.id));
    if (actions.length || effects.length) narrowed.push({ ...entry, actions, relinks: [], effects, item: null });
  }
  const parent = String(parentUuid).includes(".ActiveEffect.") ? await readParent(parentUuid) : null;
  if (parent?.documentName === "ActiveEffect") {
    const planned = new Map(narrowed.map(entry => [entry.document, new Set(entry.effects.map(plan => plan.id))]));
    for (const child of childrenByName(parent.toObject(), planned)) {
      const entry = narrowed.find(other => other.document === child.document);
      if (entry) entry.effects.push(...child.effects);
      else narrowed.push({ document: child.document, where: child.where, actions: [], relinks: [], effects: child.effects, item: null });
    }
  }
  const counts = {
    update: narrowed.reduce((sum, entry) => sum + entry.actions.filter(plan => plan.status === "update" || plan.status === "add").length, 0),
    effectUpdate: narrowed.reduce((sum, entry) => sum + entry.effects.length, 0),
    itemUpdate: 0,
    link: 0
  };
  return { entries: narrowed, counts };
}

/**
 * "Synchronize children": like updateFromLibrary, but reached from the entry's own sheet (an action compendium entry, or an effect that lives in a compendium) and limited to the copies of that one entry, wherever they are in the world.
 *
 * @param {foundry.abstract.Document} parent the action compendium entry (an Item of type "action") or the library effect (an ActiveEffect), as it is in its compendium
 */
export async function syncChildrenOf(parent) {
  if (!game.user.isGM) return warn("SCARMARK.Sync.gmOnly");
  // Sync by name is only safe for a name no other library effect has.
  const twin = parent.documentName === "ActiveEffect" ? libraryEffectsNamed(parent.name, parent.uuid)[0] : null;
  if (twin) return warn("SCARMARK.Sync.nameNotUnique", { name: parent.name, pack: twin.pack.metadata.label });
  const report = await reportFor(parent.uuid);
  if (!report.entries.length) { ui.notifications.info(T("noChildren")); return null; }
  return runReport(report);
}
