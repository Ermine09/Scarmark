/**
 * "Update from library": make the copies of library entries identical to their parents again. Pure: the helper (helpers/library-sync.mjs) reads the documents and writes what these functions return.
 *
 * An item dragged from a compendium onto a character remembers its library item (`_stats.compendiumSource`); the update replaces the character's copy with it, except what is the copy's own (LIBRARY_KEPT_FIELDS).
 *
 * An action copied from the action compendium remembers its parent (`source`: the uuid of the entry, `sourceId`: the id of the action inside it). An effect an action picked from the effect library remembers its parent in the flag FLAGS.librarySource. A copy is made identical to its parent except for what belongs to the copy itself: the action keeps its id and its link, the effect keeps its id and the flags the system manages on it.
 */
import { FLAGS } from "../constants.mjs";
import { nameKey } from "./names.mjs";
import { LIBRARY_ITEM_TYPES, LIBRARY_KEPT_FIELDS } from "../config/index.mjs";
import { canonical } from "./inventory.mjs";
import { actionsFromEntry } from "./actions.mjs";
import { femaleNameOf } from "./effect-forms.mjs";
import { REMOVE } from "./removal.mjs";
import { trapEffectIds } from "./trap-actors.mjs";

const isObject = (value) => Boolean(value) && typeof value === "object";

/** Whether two plain values hold the same data (key order does not matter). */
export const sameData = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

const isLibraryUuid = (reference) => String(reference ?? "").startsWith("Compendium.");

/**
 * The action of an entry that a copy came from: the one with the remembered id, or, for a copy that remembers no id, the only action the entry has. Null when the entry no longer has it.
 *
 * @param {object[]|undefined} entryActions the stored actions of the entry
 * @param {string} sourceId the id the copy remembers ("" for none)
 * @returns {object|null}
 */
export function parentAction(entryActions, sourceId) {
  const list = (entryActions ?? []).filter(isObject);
  if (sourceId) return list.find(action => action.id === sourceId) ?? null;
  return list.length === 1 ? list[0] : null;
}

/**
 * The copy made identical to its parent again: everything of the parent, with the copy's own id and link. An add-effect action whose effect is the item's own copy of the very library effect the parent names keeps pointing at that copy.
 *
 * @param {object} child the stored action of the document
 * @param {object} parent the action of the entry
 * @param {string} entryName the name of the entry (an unnamed action takes it, as when it was copied)
 * @param {Object<string, string>} [ownCopies] effect id -> uuid of the library effect it is a copy of, for the effects of the document
 * @returns {object}
 */
export function refreshedAction(child, parent, entryName, ownCopies = {}) {
  const next = { ...parent, id: child.id, name: parent.name || entryName, source: child.source, sourceId: child.sourceId };
  if (isLibraryUuid(parent.effect) && !isLibraryUuid(child.effect) && ownCopies[child.effect] === parent.effect) next.effect = child.effect;
  return next;
}

/**
 * What an update would do to each action of a document.
 *
 * Each result is { index, status } with status "same" (already identical), "update" (plus `next`, the action as it should be), "unlinked" (the action has no parent), "noEntry" (the parent entry is gone) or "noAction" (the entry no longer has that action).
 *
 * @param {object[]|undefined} actions the stored actions of the document
 * @param {(uuid: string) => ({name: string, actions: object[]}|null|undefined)} entryOf the entry a uuid names
 * @param {Object<string, string>} [ownCopies] see refreshedAction
 * @returns {Array<{index: number, status: string, next?: object}>}
 */
export function planActionRefresh(actions, entryOf, ownCopies = {}) {
  return (actions ?? []).map((action, index) => {
    if (!action?.source) return { index, status: "unlinked" };
    const entry = entryOf(action.source);
    if (!entry) return { index, status: "noEntry" };
    const parent = parentAction(entry.actions, action.sourceId);
    if (!parent) return { index, status: "noAction" };
    const next = refreshedAction(action, parent, entry.name, ownCopies);
    // An action that waits for a test of the entry waits for this document's copy of that test (the ids differ), or keeps what it waited for when there is no copy.
    if (parent.outcomeOf) next.outcomeOf = actions.find(other => other?.source === action.source && other.sourceId === parent.outcomeOf)?.id ?? action.outcomeOf ?? "";
    return sameData(action, next) ? { index, status: "same" } : { index, status: "update", next };
  });
}

/**
 * The actions an entry has that a document holding copies of the entry lacks (an action added to a bundle such as "Full bath" after it was copied): new copies of them, linked to the entry, to be added to the document. A document whose copies of an entry remember no id (copied before the ids were kept) is left alone: there is no telling which of the entry's actions it has.
 *
 * @param {object[]|undefined} actions the stored actions of the document
 * @param {(uuid: string) => ({name: string, actions: object[]}|null|undefined)} entryOf the entry a uuid names
 * @param {() => string} newId makes an id
 * @returns {{index: -1, status: "add", next: object}[]}
 */
export function missingEntryActions(actions, entryOf, newId) {
  const bySource = new Map();
  for (const action of actions ?? []) {
    if (action?.source) (bySource.get(action.source) ?? bySource.set(action.source, new Set()).get(action.source)).add(action.sourceId ?? "");
  }
  const out = [];
  for (const [uuid, ids] of bySource) {
    const entry = entryOf(uuid);
    if (!entry || ids.has("")) continue;
    const missing = (entry.actions ?? []).filter(action => action?.id && !ids.has(action.id));
    for (const next of actionsFromEntry(missing, entry.name, newId, uuid)) out.push({ index: -1, status: "add", next });
  }
  return out;
}

/**
 * The parent an unlinked action would get by name: the entry whose action has the same name (an unnamed one has the name of its entry) and the same kind. Only a single match counts; two entries with the same name make the action "ambiguous" and it is left alone.
 *
 * @param {object[]|undefined} actions the stored actions of the document
 * @param {Array<{uuid: string, name: string, actions: object[]}>} library the entries of the action compendium
 * @param {(action: object) => string} kindOf the kind of an action (rules/actions.mjs kindOf)
 * @returns {Array<{index: number, status: "link"|"ambiguous"|"none", source?: string, sourceId?: string}>} one result per unlinked action
 */
export function planRelinks(actions, library, kindOf) {
  const out = [];
  (actions ?? []).forEach((action, index) => {
    if (!action || action.source || !nameKey(action.name)) return;
    const matches = [];
    for (const entry of library) {
      const list = (entry.actions ?? []).filter(isObject);
      for (const candidate of list) {
        if (nameKey(candidate.name || entry.name) !== nameKey(action.name) || kindOf(candidate) !== kindOf(action)) continue;
        // An action with no id can only be found again when it is the only one of its entry.
        if (!candidate.id && list.length > 1) continue;
        matches.push({ source: entry.uuid, sourceId: candidate.id ?? "" });
      }
    }
    if (matches.length === 1) out.push({ index, status: "link", ...matches[0] });
    else out.push({ index, status: matches.length ? "ambiguous" : "none" });
  });
  return out;
}

/** The keys of an effect that its parent decides (what the effect is and does, not where it sits or when it started). */
const EFFECT_KEYS = ["name", "img", "description", "changes", "duration", "statuses", "tint", "system"];

/** The flags of the system a copy of a library effect keeps for itself: what the system put there, not the library: the action that owns it, where it came from, and the expiry a running effect was given. */
const MANAGED_FLAGS = [FLAGS.ownedByAction, FLAGS.carriedBy, FLAGS.librarySource, FLAGS.expireWorldTime, FLAGS.maleName];

/** Whether a compendium uuid names an effect (an ActiveEffect of a compendium). */
const isEffectUuid = (uuid) => /^Compendium\..+\.ActiveEffect\./.test(String(uuid ?? ""));

/**
 * The library effect an effect was copied from, as a uuid, or "" when it has no parent. Three places remember it: the flag of an item's copy (FLAGS.librarySource, made when an action picks a library effect), the compendium an effect was dragged out of (`_stats.compendiumSource`), and the origin of an effect put on a character from the library (the Add menu stamps it). On a character the flag is not used: an effect an item's action put there carries it along from the item's copy and may have been changed since (a drink adds its toxicity), so it is not a plain copy of the library effect. An alteration an alter action put on an item (FLAGS.improvedBy) is not a library copy either.
 *
 * @param {object} effect the stored effect (plain data)
 * @param {boolean} onItem whether the effect sits on an item (and not on a character)
 * @returns {string}
 */
export function effectParentOf(effect, onItem) {
  const own = effect.flags?.[FLAGS.scope] ?? {};
  if (own[FLAGS.improvedBy]) return "";
  if (onItem && own[FLAGS.librarySource]) return own[FLAGS.librarySource];
  return [effect._stats?.compendiumSource, effect.origin].find(isEffectUuid) ?? "";
}

/** Whether an effect is running a countdown: it was given an expiry (FLAGS.expireWorldTime) or started on a combat round or turn. A refresh leaves the timer of such an effect as it is, so it never restarts or lengthens a countdown. */
const isRunning = (effect) => effect.flags?.[FLAGS.scope]?.[FLAGS.expireWorldTime] !== undefined || ["combat", "round", "turn"].some(key => effect.start?.[key] !== null && effect.start?.[key] !== undefined);

/**
 * What to change on a copy of a library effect (on an item or on a character) to make it identical to the library effect again (as plain effect data). The copy keeps its own `transfer`, its start, its id and the flags the system manages on it (FLAGS.ownedByAction, FLAGS.librarySource, FLAGS.expireWorldTime); the flags of the system that are the parent's own are taken over, including their removal. An effect that is running a countdown also keeps its duration.
 *
 * @param {object} child the stored effect of the item
 * @param {object} parent the library effect as plain data
 * @returns {{status: "same"}|{status: "update", update: object}} `update` is flat (dotted keys), ready for updateEmbeddedDocuments without the _id
 */
export function effectRefresh(child, parent) {
  const update = {};
  const running = isRunning(child);
  const own = child.flags?.[FLAGS.scope] ?? {};
  // A copy in the female form (it remembers the male one, rules/effect-forms.mjs) keeps that form of the parent's name.
  const female = own[FLAGS.maleName] !== undefined && femaleNameOf(parent);
  for (const key of EFFECT_KEYS) {
    if (key === "duration" && running) continue;
    const wanted = key === "name" && female ? female : parent[key];
    if (key in parent && !sameData(child[key], wanted)) update[key] = structuredClone(wanted);
  }
  if (female && own[FLAGS.maleName] !== parent.name) update[`flags.${FLAGS.scope}.${FLAGS.maleName}`] = parent.name;
  const wanted = Object.fromEntries(Object.entries(parent.flags?.[FLAGS.scope] ?? {}).filter(([key]) => !MANAGED_FLAGS.includes(key)));
  for (const key of MANAGED_FLAGS) if (key in own) wanted[key] = own[key];
  for (const [key, value] of Object.entries(wanted)) {
    if (!sameData(own[key], value)) update[`flags.${FLAGS.scope}.${key}`] = structuredClone(value);
  }
  for (const key of Object.keys(own)) {
    if (!(key in wanted)) update[`flags.${FLAGS.scope}.${key}`] = REMOVE;
  }
  return Object.keys(update).length ? { status: "update", update } : { status: "same" };
}

/** Whether a compendium uuid names an item (an Item of a compendium). */
const isItemUuid = (uuid) => /^Compendium\..+\.Item\./.test(String(uuid ?? ""));

/**
 * The library item a stored item was copied from, as a uuid, or "" when it has no parent. Foundry stamps `_stats.compendiumSource` when an item is dragged out of a compendium; worlds that are older have `flags.core.sourceId`.
 *
 * @param {object} item the stored item (plain data)
 * @returns {string}
 */
export const itemParentOf = (item) => [item?._stats?.compendiumSource, item?.flags?.core?.sourceId].find(isItemUuid) ?? "";

/**
 * The library item an item of a character matches by name: the single item of the library with its name and kind. Two matches are "ambiguous" and it is left alone; none means the item is the character's own.
 *
 * @param {{name: string, type: string}} child the stored item of the character
 * @param {Array<{uuid: string, name: string, type: string}>} library the gear items and containers of the item compendiums
 * @returns {{status: "link", uuid: string}|{status: "ambiguous", uuids: string[]}|{status: "none"}}
 */
export function itemLibraryMatch(child, library) {
  const matches = library.filter(entry => entry.type === child.type && nameKey(entry.name) === nameKey(child.name));
  if (matches.length === 1) return { status: "link", uuid: matches[0].uuid };
  return matches.length ? { status: "ambiguous", uuids: matches.map(entry => entry.uuid) } : { status: "none" };
}

/** Make the results of a trap (`settings`, changed in place) name the copy's own effect `to` where they name the library's `from`. */
function renameTrapEffect(settings, from, to) {
  for (const row of Object.values(settings?.behaviors ?? {})) for (const action of row.actions ?? []) if (action.effect && action.effect === from) action.effect = to;
}

/**
 * What an update would do to an item that is a copy of a library item: its icon and data become the library item's (actions included), except LIBRARY_KEPT_FIELDS, which stay the copy's own, and the actions when the library item has none (the copy keeps its own). Only an item that still has the name of its library item is replaced: a link only says where an item was copied from, and an item renamed after the copy ("Pet Rock" made into "Singing Stone") is the character's own variation, so it is "renamed" and left alone. The effects follow by name: the ones of the library item that the copy has are refreshed (effectRefresh), the ones it lacks are added, and an effect only the copy has is left alone.
 *
 * @param {object} child the stored item of the character
 * @param {object} parent the library item as plain data
 * @param {object[]} [childEffects] the stored effects of the copy
 * @returns {{status: "wrongKind"}|{status: "renamed"}|{status: "same"}|{status: "update", update: object, effects: {updates: {id: string, update: object}[], creates: object[]}}} `update` holds the keys to write (name, img, system: the name only differs in case or spacing)
 */
export function planItemRefresh(child, parent, childEffects = []) {
  if (parent.type !== child.type || !LIBRARY_ITEM_TYPES.includes(child.type)) return { status: "wrongKind" };
  if (nameKey(child.name) !== nameKey(parent.name)) return { status: "renamed" };
  const system = structuredClone(parent.system ?? {});
  for (const key of LIBRARY_KEPT_FIELDS) if (key in (child.system ?? {})) system[key] = child.system[key];
  // A library item that has no actions does not take the copy's own away: only a library item that has some replaces them.
  if (!system.actions?.length && child.system?.actions?.length) system.actions = structuredClone(child.system.actions);
  const update = {};
  if (child.name !== parent.name) update.name = parent.name;
  if (child.img !== parent.img) update.img = parent.img;

  const effects = { updates: [], creates: [] };
  const trapIds = trapEffectIds(parent.system?.trap);
  for (const effect of parent.effects ?? []) {
    // The results of a trap name their effects by id, so those keep theirs (writeItem); any other new effect gets one of its own.
    const named = trapIds.has(effect._id);
    const own = childEffects.find(candidate => candidate.name === effect.name) ?? (named ? childEffects.find(candidate => candidate._id === effect._id) : undefined);
    if (!own) {
      const { _id, ...data } = structuredClone(effect);
      effects.creates.push(named ? { _id, ...data } : data);
      continue;
    }
    if (own._id !== effect._id) renameTrapEffect(system.trap, effect._id, own._id);
    const plan = effectRefresh(own, effect);
    if (plan.status === "update") effects.updates.push({ id: own._id, update: plan.update });
  }
  if (!sameData(child.system, system)) update.system = system;
  const changes = Object.keys(update).length || effects.updates.length || effects.creates.length;
  return changes ? { status: "update", update, effects } : { status: "same" };
}
