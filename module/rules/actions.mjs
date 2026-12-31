/** Actions of an item: which of them a trigger sets off. Pure. */
import { ACTION_KIND_DESTROY, ACTION_KIND_CHANGE, ACTION_KIND_ADD_REGION, ACTION_TRIGGER_OWNED, ACTION_TRIGGER_CARRIED, ACTION_TRIGGERS, ACTION_KINDS, ACTION_KIND_EFFECT, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE, ACTION_KIND_REMOVE, ACTION_KIND_MACRO, ACTION_KIND_TABLE, ACTION_TARGET_SELF, ACTION_TARGET_HIT, ACTION_KIND_INJURY, GENDER_FORMS_SEPARATOR, FEMALE_GENDER } from "../config/index.mjs";
import { libraryNameOf } from "./effect-forms.mjs";
import { nameKey } from "./names.mjs";

/** Whether an action is of one kind (an action with no kind adds an effect, see isEffectAction). */
const isKind = (kind) => (action) => action.kind === kind;
export const isTestAction = isKind(ACTION_KIND_TEST); // rolls a test
export const isAlterAction = isKind(ACTION_KIND_ALTER); // changes an item once (repair armor, ...)
export const isMessageAction = isKind(ACTION_KIND_MESSAGE); // sends a chat message
export const isRemoveAction = isKind(ACTION_KIND_REMOVE); // takes an effect off a target
export const isMacroAction = isKind(ACTION_KIND_MACRO); // runs a macro
export const isDestroyAction = isKind(ACTION_KIND_DESTROY); // the blank action of a destroyed item
export const isTableAction = isKind(ACTION_KIND_TABLE); // rolls a table
export const isAddRegionAction = isKind(ACTION_KIND_ADD_REGION); // places a saved region
export const isInjuryAction = isKind(ACTION_KIND_INJURY); // puts an injury on a character

/** A remove action whose `effect` starts with this takes off every effect that carries the tag after it ("tag:otrava"), instead of one library effect. */
export const REMOVE_BY_TAG = "tag:";

/** The tag a remove action names ("tag:otrava" is "otrava"), or "" when it names a library effect. */
export const removalTag = (action) => (String(action?.effect ?? "").startsWith(REMOVE_BY_TAG) ? String(action.effect).slice(REMOVE_BY_TAG.length).trim() : "");

/** The kind of an action as the config names it (an action without a kind adds an effect). */
export const kindOf = (action) => action.kind || ACTION_KIND_EFFECT;

/** Whether an action adds an effect to a character (the kind of the actions before there were kinds, so also one with no kind or an unknown one). */
export const isEffectAction = (action) => !Object.hasOwn(ACTION_KINDS, action.kind) || action.kind === ACTION_KIND_EFFECT;

/** What an action names to do: the stored field its kind says (config/actions.mjs ACTION_KINDS), trimmed; an action of no kind or an unknown one reads as an add-effect action. */
function whatOf(action) {
  // A destroy action names nothing: it is the way itself, so it is always finished.
  if (action.kind === ACTION_KIND_DESTROY) return "destroy";
  const kind = ACTION_KINDS[kindOf(action)] ?? ACTION_KINDS[ACTION_KIND_EFFECT];
  return String(action[kind.field] ?? "").trim();
}

/** Whether an action names what it does (the field its kind needs is filled in). */
export const isFinishedAction = (action) => Boolean(whatOf(action));

/** The actions that are switched on, whose "when" is `trigger`, of a kind the trigger runs (finished or not). */
function switchedOn(actions, trigger, set) {
  const kinds = ACTION_TRIGGERS[trigger]?.kinds;
  return (actions ?? []).filter(action => !action.disabled && action.when === trigger && (set === undefined || setOf(action) === set) && (!kinds || kinds.includes(kindOf(action))));
}

/** The set an action belongs to: the name of the button it is part of ("Tear", "Clean"), "" for the plain one. */
export const setOf = (action) => String(action.set ?? "").trim();

/**
 * The switched-on actions of a trigger that name nothing to do yet (the field their kind needs is empty), which `actionsFor` leaves out. The runner warns about them, so a half-set action is not silent.
 *
 * @param {Array<{kind?: string, when?: string}>|undefined} actions the item's actions
 * @param {string} trigger a key of ACTION_TRIGGERS
 */
export const unfinishedActions = (actions, trigger, set) => switchedOn(actions, trigger, set).filter(action => !whatOf(action));

/**
 * The actions that fire on `trigger`: the ones that are switched on, whose "when" is that trigger, of a kind the trigger runs, and that name what they do (the field their kind needs is filled in).
 *
 * @param {Array<{kind?: string, effect?: string, test?: string, alteration?: string, macro?: string, message?: string, when?: string, disabled?: boolean}>|undefined} actions the item's actions
 * @param {string} trigger a key of ACTION_TRIGGERS
 */
export const actionsFor = (actions, trigger, set) => switchedOn(actions, trigger, set).filter(whatOf);

/** The sets of a trigger that have something to do, in the order the list first names them ("" is the plain one). An item with one set (or none) just does it; with several, the user picks (helpers/action-sets.mjs). */
export const actionSetsOf = (actions, trigger) => [...new Set(actionsFor(actions, trigger).map(setOf))];

/**
 * The actions of a compendium entry as new actions of another document: each gets a fresh id (`newId` gives one) and keeps its name, or takes the name of the entry when it has none. An action that waits for a test of the same entry (`outcomeOf`) waits for the copy of that test. Anything that is not an action is dropped.
 *
 * @param {object[]|undefined} actions the stored actions of the entry
 * @param {string} entryName the name of the entry
 * @param {() => string} newId makes an id
 * @param {string} [entryUuid] the uuid of the entry: each copy then remembers it and the id its action has in the entry (`source`, `sourceId`); without it (a copy of an action of another document) the copy keeps the link the action already has
 * @returns {object[]}
 */
export function actionsFromEntry(actions, entryName, newId, entryUuid = "") {
  const list = (actions ?? []).filter(action => action && typeof action === "object");
  const ids = new Map(list.map(action => [action, newId()]));
  const copyOf = new Map(list.filter(action => action.id).map(action => [action.id, ids.get(action)]));
  return list.map(action => ({
    ...action,
    id: ids.get(action),
    name: action.name || entryName,
    ...(action.outcomeOf && copyOf.has(action.outcomeOf) ? { outcomeOf: copyOf.get(action.outcomeOf) } : {}),
    ...(entryUuid ? { source: entryUuid, sourceId: action.id ?? "" } : {})
  }));
}

/**
 * What to change on the effects of an item so that the ones named by an "owned" action transfer to the owner, and the ones that did only because of such an action stop when the action is gone. An effect that transfers on its own (not marked as managed) is never touched.
 *
 * @param {{id: string, transfer: boolean, managed: boolean}[]} effects the item's effects; `managed` = made to transfer by an owned action
 * @param {Array<{effect?: string, when?: string}>|undefined} actions the item's actions
 * @returns {{id: string, transfer: boolean, managed: boolean}[]} the effects to update
 */
export function ownedEffectChanges(effects, actions) {
  const wanted = new Set(actionsFor(actions, ACTION_TRIGGER_OWNED).filter(isEffectAction).map(action => action.effect));
  const changes = [];
  for (const effect of effects) {
    if (wanted.has(effect.id) && !effect.transfer) changes.push({ id: effect.id, transfer: true, managed: true });
    else if (!wanted.has(effect.id) && effect.managed) changes.push({ id: effect.id, transfer: false, managed: false });
  }
  return changes;
}

/**
 * What to change on an actor so that it has the effect of every "carried" action of its carried items, once, and no other (helpers/actions/effects.mjs syncCarriedEffects). An effect is known by where it came from: the item, the action and the effect the action names.
 *
 * @param {{id: string, actions: object[]|undefined, carried: boolean}[]} items the actor's items
 * @param {{id: string, source: {item: string, action: string, effect: string}}[]} effects the actor's effects a carried action put there
 * @returns {{create: {item: string, action: string, effect: string}[], remove: string[]}} the sources to put an effect on for, the ids of the effects to delete
 */
export function carriedEffectChanges(items, effects) {
  const keyOf = (source) => `${source.item}|${source.action}|${source.effect}`;
  const wanted = new Map(items.filter(item => item.carried)
    .flatMap(item => actionsFor(item.actions, ACTION_TRIGGER_CARRIED).filter(isEffectAction).map(action => ({ item: item.id, action: action.id, effect: action.effect })))
    .map(source => [keyOf(source), source]));
  const remove = [];
  for (const effect of effects) {
    if (wanted.delete(keyOf(effect.source ?? {}))) continue;
    remove.push(effect.id);
  }
  return { create: [...wanted.values()], remove };
}

/**
 * Read the value of an action's test roll-down: "skill:<name>" (a d100 against that skill's ESL), "attribute:<key>" (against the attribute times the test multiplier), or an older bare skill name. Null for no test.
 *
 * @param {string|undefined} value
 * @returns {{type: "skill"|"attribute", name: string}|null}
 */
export function parseActionTest(value) {
  const text = String(value ?? "");
  if (!text) return null;
  const colon = text.indexOf(":");
  const type = text.slice(0, colon);
  if (colon > 0 && (type === "skill" || type === "attribute")) return { type, name: text.slice(colon + 1) };
  return { type: "skill", name: text };
}

/**
 * Whether the action asks "on what" (self or selected token): an add-effect, change or apply-injury action when its trigger says so (target), a remove-effect action when its trigger says "ask" (removeTarget).
 *
 * @param {string} trigger a key of ACTION_TRIGGERS
 * @param {{kind?: string}} action
 */
export function asksTarget(trigger, action) {
  const def = ACTION_TRIGGERS[trigger];
  if (isRemoveAction(action)) return def?.removeTarget === "ask";
  if (def?.targets) return isEffectAction(action) && def.target === true;   // consumed: only an add-effect action hands something to someone else; a change or an injury is for the one who drinks
  return (isEffectAction(action) || action.kind === ACTION_KIND_CHANGE || isInjuryAction(action)) && def?.target === true;
}

/**
 * Who the action acts on: the one hit for a trigger that says "hit", the action's own choice when it asks (an apply-injury action with no choice acts on the one who acts), else the actor that carries the item.
 *
 * @param {string} trigger a key of ACTION_TRIGGERS
 * @param {{kind?: string, on?: string}} action
 * @returns {string} ACTION_TARGET_SELF, ACTION_TARGET_HIT or the action's `on` (selectedToken, or empty when it was never chosen)
 */
export function targetOf(trigger, action) {
  if (isRemoveAction(action) && ACTION_TRIGGERS[trigger]?.removeTarget === "hit") return ACTION_TARGET_HIT;
  if (!asksTarget(trigger, action)) return ACTION_TARGET_SELF;
  const only = ACTION_TRIGGERS[trigger]?.targets;
  if (only && !isRemoveAction(action) && !only.includes(action.on)) return ACTION_TARGET_SELF;   // an action from before the choice existed
  // An injury that was not told who to injure injures the one who acts (an effect that was never told is reported, see helpers/actions/shared.mjs actionTargets).
  return isInjuryAction(action) && !action.on ? ACTION_TARGET_SELF : action.on;
}

/**
 * The effects a remove-effect action takes off: the ones put there from the library entry (same origin) and the ones with its name, ignoring case.
 *
 * @param {{id: string, name?: string, origin?: string}[]} effects the effects of the target
 * @param {{uuid: string, name: string}} entry the library entry the action names
 * @returns {string[]} the ids of the effects to remove
 */
export function effectsMatching(effects, { uuid, name }) {
  const wanted = nameKey(name);
  const named = (name) => nameKey(name) === wanted;
  // A copy in the female form is still the library effect of its male name (rules/effect-forms.mjs).
  return (effects ?? []).filter(effect => (uuid && effect.origin === uuid) || (wanted && (named(effect.name) || named(libraryNameOf(effect))))).map(effect => effect.id);
}

/** Whether a distance (in scene units) is within `tiles` grid squares, when a square is `unitsPerTile` units across. */
export const withinTiles = (distance, unitsPerTile, tiles) => unitsPerTile > 0 && Number(distance) / unitsPerTile <= Number(tiles) + 1e-9;

/** The form of a text with a male and a female form ("he fell|she fell", GENDER_FORMS_SEPARATOR) for a gender: the female form for "female", the male form for any other gender and for none; a text without the separator is both. Only the first separator divides: a later one stays in the female form. */
export function genderForm(text, gender) {
  const value = String(text ?? "");
  const at = value.indexOf(GENDER_FORMS_SEPARATOR);
  if (at < 0) return value;
  return gender === FEMALE_GENDER ? value.slice(at + GENDER_FORMS_SEPARATOR.length) : value.slice(0, at);
}

/** The text of a "send message" action with {character} (the one who acts) and {item} (the item or container actor that has the action) filled in. Each is replaced once, so a name that contains the other word stays as it is. A text with two forms (`forms`, the action's messageForms) is first cut to the form of the character's `gender` (genderForm). */
export function fillMessage(text, { character = "", item = "", gender = "", forms = false } = {}) {
  const values = { character, item };
  const own = forms ? genderForm(text, gender) : String(text ?? "");
  return own.trim().replace(/\{(character|item)\}/g, (_whole, word) => values[word]);
}

/**
 * The rows of the Actions panel grouped by set: the plain set first, then the named sets in the order the list first names them; a row that waits for a test stays under it (a block is a test row and the rows below it, deeper). With any named set, the first row of each group says its name in `setHeading`.
 *
 * @param {{setKey: string, depth: number}[]} rows in the order of the chains
 * @returns {object[]} the same rows, regrouped, with `setHeading` (the set name, "" for the plain set) on the first row of a group or null
 */
export function groupBySet(rows) {
  const blocks = [];
  for (const row of rows) {
    if (row.depth > 0 && blocks.length) blocks.at(-1).push(row);
    else blocks.push([row]);
  }
  const order = ["", ...new Set(blocks.map(block => block[0].setKey).filter(Boolean))];
  const named = order.length > 1;
  const out = [];
  for (const set of order) {
    const group = blocks.filter(block => block[0].setKey === set).flat();
    group.forEach((row, index) => out.push({ ...row, setHeading: named && index === 0 ? set : null }));
  }
  return out;
}
