/**
 * "Update from library": find the copies of action compendium entries, library effects and library items in the world, show what would change, and make them identical to their parents again (the pure rules are in rules/library-sync.mjs).
 *
 * The window shows a report first; nothing is written until the GM picks a button. A copy whose parent is gone is only listed, never changed or removed. An item on a character (gear and containers) is replaced with its library item, keeping its quantity, container and carried flag: the item it remembers, or else the single item of the item compendiums with its name (a match by name, which Update also records as its link). Copies that were made before actions remembered their parent can be linked by name (a single match only).
 *
 * Out of scope: the contents of compendiums (open the pack's items from a world copy), and effects already put on characters (those are running game state, not a definition).
 */
import { ACTION_ENTRY_TYPE, LIBRARY_ITEM_TYPES } from "../config/index.mjs";
import { planActionRefresh, planRelinks, effectRefresh, effectParentOf, itemParentOf, itemLibraryMatch, planItemRefresh, kindOf } from "../rules/index.mjs";
import { listActionLibrary } from "./action-library.mjs";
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

/** The stored actions of an entry of the action compendium as { name, actions }, or null when the uuid names nothing of the kind. */
async function loadEntry(uuid) {
  const entry = await fromUuid(uuid).catch(() => null);
  if (!entry || entry.type !== ACTION_ENTRY_TYPE) return null;
  return { name: entry.name, actions: structuredClone(entry._source?.system?.actions ?? entry.system.actions ?? []) };
}

/** The item compendiums a character's item can have come from: those of the system and of the world (not of modules). */
const itemPacks = () => Array.from(game.packs ?? []).filter(pack => pack.documentName === "Item" && ["system", "world"].includes(pack.metadata?.packageType));

/** Every gear item and container of those compendiums as { uuid, name, type } (the candidates of a match by name). */
async function loadItemLibrary() {
  const lists = await Promise.all(itemPacks().map(async pack => Array.from(await pack.getIndex({ fields: ["type"] }))));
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
async function loadLibrary() {
  const listed = await listActionLibrary();
  const loaded = await Promise.all(listed.map(async ({ uuid }) => ({ uuid, entry: await loadEntry(uuid) })));
  return loaded.filter(({ entry }) => entry).map(({ uuid, entry }) => ({ uuid, ...entry }));
}

/**
 * Work out what an update would do, without writing anything.
 *
 * @param {{document: foundry.abstract.Document, where: string}[]} [targets] the documents to look at (default: collectTargets())
 * @returns {Promise<{entries: object[], counts: object}>} entries: [{ document, where, actions, relinks, effects, item }] for the documents where something would happen or something is wrong (`item` is the plan of an item that is a copy of a library item, or null); counts: update, effectUpdate, link, ambiguous, noEntry, noAction, effectNoEntry, itemUpdate, itemNoEntry, itemWrongKind, itemRenamed, itemAmbiguous
 */
export async function buildReport(targets = collectTargets()) {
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

  // The parents are looked up at the same time, not one after the other (a world can have many).
  const entries = new Map(await Promise.all([...entryUuids].map(async uuid => [uuid, await loadEntry(uuid)])));
  const effects = new Map(await Promise.all([...effectUuids].map(async uuid => [uuid, (await fromUuid(uuid).catch(() => null))?.toObject() ?? null])));
  // The library item of each item of a character, then the library items themselves.
  const candidates = targets.filter(({ document }) => isLibraryCandidate(document)).map(({ document }) => document);
  const itemLibrary = candidates.some(document => !itemParentOf(document._source)) ? await loadItemLibrary() : [];
  const itemParents = new Map(candidates.map(document => [document, parentOfItem(document, itemLibrary)]));
  const itemUuids = new Set([...itemParents.values()].filter(found => found?.uuid).map(found => found.uuid));
  const items = new Map(await Promise.all([...itemUuids].map(async uuid => [uuid, (await fromUuid(uuid).catch(() => null))?.toObject() ?? null])));
  const library = wantsLibrary ? await loadLibrary() : [];

  const counts = { update: 0, effectUpdate: 0, link: 0, ambiguous: 0, noEntry: 0, noAction: 0, effectNoEntry: 0, itemUpdate: 0, itemNoEntry: 0, itemWrongKind: 0, itemRenamed: 0, itemAmbiguous: 0 };
  const report = [];
  for (const { document, where } of targets) {
    const stored = document._source.system.actions ?? [];
    const copies = libraryCopies(document);
    const ownCopies = Object.fromEntries(copies.map(({ effect, source }) => [effect.id, source]));
    const name = (index) => stored[index]?.name || stored[index]?.kind || `#${index + 1}`;

    const actions = planActionRefresh(stored, uuid => entries.get(uuid), ownCopies)
      .filter(plan => ["update", "noEntry", "noAction"].includes(plan.status))
      .map(plan => ({ ...plan, name: name(plan.index) }));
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
    if (item) counts[ITEM_COUNT[item.status]]++;

    for (const plan of actions) counts[plan.status]++;
    for (const plan of relinks) counts[plan.status === "link" ? "link" : "ambiguous"]++;
    for (const plan of effectPlans) counts[plan.status === "update" ? "effectUpdate" : "effectNoEntry"]++;
    if (actions.length || relinks.length || effectPlans.length || item) report.push({ document, where, actions, relinks, effects: effectPlans, item });
  }
  return { entries: report, counts };
}

/** Replace an item with its library item as planned (planItemRefresh): its own data first (and the link, for an item matched by name), then its effects. */
async function writeItem(document, { update, effects, link = "" }) {
  const data = link ? { ...update, "_stats.compendiumSource": link } : update;
  if (Object.keys(data).length) await document.update(data);
  if (effects.updates.length) await document.updateEmbeddedDocuments("ActiveEffect", effects.updates.map(plan => ({ _id: plan.id, ...plan.update })));
  if (effects.creates.length) await document.createEmbeddedDocuments("ActiveEffect", effects.creates);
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
      if (update && entry.item?.status === "update") {
        await writeItem(entry.document, entry.item);
        done.items++;
        continue;
      }
      const effectUpdates = update ? entry.effects.filter(plan => plan.status === "update") : [];
      if (effectUpdates.length) {
        await entry.document.updateEmbeddedDocuments("ActiveEffect", effectUpdates.map(plan => ({ _id: plan.id, ...plan.update })));
        done.effects += effectUpdates.length;
      }
      const actions = structuredClone(entry.document._source.system.actions ?? []);
      let changed = 0;
      let linked = 0;
      if (update) for (const plan of entry.actions) if (plan.status === "update") { actions[plan.index] = plan.next; changed++; }
      if (relink) for (const plan of entry.relinks) {
        if (plan.status !== "link" || actions[plan.index]?.source) continue;
        actions[plan.index] = { ...actions[plan.index], source: plan.source, sourceId: plan.sourceId };
        linked++;
      }
      if (changed || linked) await entry.document.update({ "system.actions": actions });
      done.actions += changed;
      done.linked += linked;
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

/**
 * Update the copies of library entries: look, show the report, and write what the GM picks. Without `documents` the whole world is searched (the macro); the Update link of an Actions panel passes its own document.
 *
 * @param {foundry.abstract.Document[]|null} [documents] only these documents, or the whole world
 */
export async function updateFromLibrary(documents = null) {
  if (!game.user.isGM) return warn("SCARMARK.Sync.gmOnly");
  const targets = documents ? documents.filter(holdsCopies).map(document => ({ document, where: document.name })) : collectTargets();
  const report = await buildReport(targets);
  const { counts } = report;
  const canUpdate = counts.update + counts.effectUpdate + counts.itemUpdate > 0;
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
