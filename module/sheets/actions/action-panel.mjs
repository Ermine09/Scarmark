/**
 * The Actions panel: a reusable, self-contained piece of UI that edits a list of actions ("when <trigger> <do> ...") stored at any data path of a document. Like the Effects tab it lists the actions by name only, each with an on/off switch (a switched-off action does not fire) and a bin; a click on the name opens the window that edits the action (action-editor.mjs: its name and the lines below). A row drags out as a copy of its action, and an Action entry dropped on the panel adds its action (action-drag.mjs). The Add link offers a blank action and the entries of the action compendium (helpers/action-library.mjs). It is not tied to item sheets. To put it on a sheet:
 *   1. give the data model the field: `actions: actionsField()` (data/shared-fields.mjs), or any other path;
 *   2. wrap the sheet class: `class MySheet extends ActionsPanelMixin(HandlebarsApplicationMixin(DocumentSheetV2))` (adds the click actions and context.actionsPanel);
 *   3. put `{{> "systems/scarmark/templates/common/actions-panel.hbs" panel=actionsPanel}}` in a template (tab, section, dialog) and list ACTIONS_PANEL_TEMPLATES in that part's `templates`.
 * The panel finds its data path from the markup (data-actions-path), so several panels, each with its own path, can live on one sheet (give each its own context key: prepareActionsPanel(document, path, { library, tests, alterations, macros })).
 * The "do" roll-down chooses what the action does:
 *   change        rewrite numbers once: about the character, a skill or attribute of the player's choice, or an item the player picks; one row per change (stat, set / add / multiply, number). Nothing stays behind (rules/change-action.mjs); what lingers is a library effect, put on by "add effect"
 *   add effect    an effect of the effect library (used as it is, by its uuid; an older action may still name an effect of the item itself), on self or the selected tokens
 *   roll test     an attribute or skill test of the carrying character (helpers/action-tests.mjs), rolled by itself with the Foundry dice: the roll goes in the card with its outcome, and the actions that wait for that outcome (When: after a test) are done right after it
 *   alter         a kind of item (weapon or armor), then one alteration from the compendium of that kind (helpers/alterations.mjs); using the item asks which of the character's items of that kind gets it
 *   send message  a text posted to the chat
 *   remove effect an effect of the effect library taken off the target (self or a selected token; for a weapon's "wounds" trigger, the one that was hit)
 *   apply injury  an Injury item with the fields of its sheet and a place (two for both sides) put on the target; the Condition aftermath follows the card (helpers/actions/injury.mjs)
 *   roll table    a table of the compendium "Scarmark Tables" (and a world compendium of the same name), rolled once; Foundry posts the result (helpers/roll-tables.mjs, helpers/actions/tables.mjs)
 *   run macro     a macro of the world or of a compendium, run as the character that acts (helpers/macros.mjs; the used, consumed and inspected triggers)
 * Traps: the Actions panel of one behavior of a trap (rules/trap-actors.mjs isTrapRowPath) offers only the twelve results of its rolls, and no other panel offers them (sheets/trap-form.mjs).
 * "When: after a test" (Outcomes) makes an action wait for an outcome of a test action of the same list: the lines "test:" (the tests it can wait for, never one that waits for it) and "is:" (critical success, success, failure, critical failure, any success, any failure). It is offered only when the list has a test to wait for. Such an action takes its kinds and its "on" from the trigger of the test at the top of its chain, and the list shows a chain as a tree: the actions that wait for a test under it, indented (rules/pipeline.mjs chainOrder); the When column says "After <test>: <outcome>", or why it never runs.
 * The "when" and "on" roll-downs come from config/actions.mjs: an option can require a flag of the document (e.g. "Consumed" needs system.consumable), so the lists follow the item's checkboxes, and "on" is only shown for a trigger that asks for a target. The kinds on offer follow the trigger too (a weapon's "hit" only removes effects), and an entry of the action compendium (item type action) is offered every trigger.
 */
import { FLAGS } from "../../constants.mjs";
import { EFFECT_TAGS, INJURY_CAUSES, ACTION_TARGETS, ACTION_TARGET_RANGE, ACTION_DEFAULTS, ACTION_TRIGGERS, ACTION_TRIGGER_OUTCOME, ACTION_OUTCOMES, ACTION_KINDS, ALTERABLE_ITEM_TYPES, ACTION_ENTRY_TYPE, REGION_ITEM_TYPE, ACTION_TRIGGER_REGION, ACTION_KIND_CHANGE, ACTION_KIND_REMOVE, ACTION_CHANGE_ABOUT, GENDERED_LANGUAGES, ACTION_TRIGGER_USED, ACTION_TRIGGER_CONSUMED, ACTION_TRIGGER_DESTROYED, ACTION_KIND_DESTROY } from "../../config/index.mjs";
import { REMOVE_BY_TAG, asksTarget, kindOf, isEffectAction, isTestAction, isAlterAction, isMessageAction, isRemoveAction, isMacroAction, isTableAction, isAddRegionAction, getPath, isInjuryAction, parseActionTest, isFollower, chainOf, chainOrder, testsToWaitFor, isChangeAction, isTrapRowPath, groupBySet, setOf } from "../../rules/index.mjs";
import { fail, warn } from "../../helpers/notify.mjs";
import { listEffectLibrary } from "../../helpers/effect-library.mjs";
import { listActionTests } from "../../helpers/action-tests.mjs";
import { skillLabel } from "../../helpers/skills.mjs";
import { offeredRef } from "../../view/skill-refs.mjs";
import { listAlterations } from "../../helpers/alterations.mjs";
import { listMacros } from "../../helpers/macros.mjs";
import { listRollTables } from "../../helpers/roll-tables.mjs";
import { listRegionLibrary } from "../../helpers/regions.mjs";
import { listActionLibrary, copyLibraryActions } from "../../helpers/action-library.mjs";
import { saveActionToCompendium } from "../../helpers/save-to-compendium.mjs";
import { loadActionFromCompendium } from "../../helpers/load-from-compendium.mjs";
import { updateFromLibrary } from "../../helpers/library-sync.mjs";
import { openActionMenu } from "./action-menu.mjs";
import { openActionEditor } from "./action-editor.mjs";
import { openTrapEffect, deleteTrapAction } from "./trap-effects.mjs";
import { storedActions } from "./stored-actions.mjs";
import { injuryFields, injurySummary } from "./injury-fields.mjs";
import { wireActionsDrag } from "./action-drag.mjs";
import { changeChoices, rowTypes } from "./change-rows.mjs";
import { inUnlockedPack } from "../../helpers/packs.mjs";

export { ACTIONS_PANEL_TEMPLATE, ACTION_FIELDS_TEMPLATE, ACTION_FIELDS_TEMPLATES, ACTIONS_PANEL_TEMPLATES } from "./action-templates.mjs";

/** Where an action list lives unless a sheet says otherwise. */
/** The triggers whose actions fall into buttons: the text of the button is the action's set. */
const SET_TRIGGERS = [ACTION_TRIGGER_USED, ACTION_TRIGGER_CONSUMED, ACTION_TRIGGER_DESTROYED];
const DEFAULT_ACTIONS_PATH = "system.actions";

/** The only option of a roll-down that has nothing to choose from yet. */
const nothingToPick = () => ({ value: "", label: game.i18n.localize("SCARMARK.Action.nothingToPick"), selected: true });

/** A roll-down: its form field name, and its options with the selected one marked. There is never a blank choice: with nothing stored (or a stored value the list has not got) the first option is the chosen one, and settleActions writes it into the action. */
function rollDown(name, value, options) {
  const listed = options.map(option => ({ ...option, selected: option.value === value }));
  if (!listed.length) return { name, options: [nothingToPick()] };
  if (!listed.some(option => option.selected)) listed[0].selected = true;
  return { name, options: listed };
}

/** A roll-down of the entries of a table of config with no blank option: one of them is always chosen (the trap settings, which the region is made from). */
const choiceDown = (name, value, table) => ({ name, options: Object.entries(table).map(([key, entry]) => ({ value: key, label: game.i18n.localize(entry.label), selected: key === value })) });

/** A roll-down whose options come in labelled groups; like rollDown it has no blank choice (the first option of the first group is chosen when nothing else is). */
function groupedRollDown(name, value, groups) {
  const listed = groups.map(group => ({ label: group.label, options: group.options.map(option => ({ ...option, selected: option.value === value })) })).filter(group => group.options.length);
  const empty = !listed.length;
  if (!empty && !listed.some(group => group.options.some(option => option.selected))) listed[0].options[0].selected = true;
  return { name, grouped: true, empty, groups: listed };
}

/** The options of compendium entries: the uuid is the value, the name the label. */
const entryOptions = (entries) => entries.map(entry => ({ value: entry.uuid, label: entry.name }));

/** Groups of entries ({ label, entries }) as groups of roll-down options. */
const groupOptions = (groups) => groups.map(group => ({ label: group.label, options: entryOptions(group.entries) }));

/** The option of a stored choice that the list does not have any more (its compendium entry is gone), so the row shows "<name> (missing)" and a save keeps the choice instead of blanking it. `name` is the one the item remembered, if any. */
const missingOption = (value, name) => ({ value, label: game.i18n.format("SCARMARK.Action.entryMissing", { name: name || "?" }) });

/** `groups` plus a group of its own with the missing option of the stored value, when there is a stored value and no group has it. */
const groupsWithMissing = (groups, value, name) => (value && !groups.some(group => group.options.some(option => option.value === value))
  ? [...groups, { label: game.i18n.localize("SCARMARK.Action.entryMissingGroup"), options: [missingOption(value, name)] }]
  : groups);

/** `options` plus the missing option of the stored value, when there is a stored value and the options lack it. */
const withMissing = (options, value, name) => (value && !options.some(option => option.value === value) ? [...options, missingOption(value, name)] : options);

/** The options of a table of config/actions.mjs that this document is offered: those whose flag it has and whose item types and kinds of document match; the one the action has stays. An entry of the action compendium is offered everything: it does not know yet which item it will be put on. "After a test" (`chained`) is not one of them: a row offers it when its list has a test to wait for (actionRow). The panel of a behavior of a trap actor (`path`, rules/trap-actors.mjs isTrapRowPath) is offered the triggers marked `row` only, and no other panel is offered those. */
function offeredOptions(document, table, current, path = "") {
  const data = document._source ?? document;
  const rowPanel = isTrapRowPath(document.documentName, document.type, path);
  return Object.entries(table)
    .filter(([key, option]) => (!option.chained && !option.retired) || key === current)
    .filter(([key, option]) => table !== ACTION_TRIGGERS || key === current || (rowPanel ? option.row === true : option.row !== true))
    // What a saved region does is set off when a token meets it: its actions have that one trigger.
    .filter(([key]) => document.type !== REGION_ITEM_TYPE || key === ACTION_TRIGGER_REGION || key === current)
    .filter(([key, option]) => document.type === ACTION_ENTRY_TYPE || ((!option.requires || getPath(data, option.requires)) && (!option.types || option.types.includes(document.type)) && (!option.documents || option.documents.includes(document.documentName))) || key === current)
    .map(([value, option]) => ({ value, label: game.i18n.localize(option.label) }));
}

/** A new action: a change action (what an item does to a character), nothing chosen yet, and the trigger the document is offered when it is offered only one (a chest: inspected; a region behavior: the region). */
export function blankAction(document, id, path = DEFAULT_ACTIONS_PATH) {
  const triggers = offeredOptions(document, ACTION_TRIGGERS, "", path);
  return { ...structuredClone(ACTION_DEFAULTS), id, kind: ACTION_KIND_CHANGE, when: triggers.length === 1 ? triggers[0].value : "" };
}

/** The change rows of a change action with every stat and type the action offers now: picking another "about" turns a row whose stat it no longer offers into its first stat, and a type it no longer offers into add. */
export function offeredChanges(action) {
  const { groups, types } = changeChoices(action);
  const keys = new Set(groups.flatMap(group => group.options.map(([key]) => key)));
  const first = groups[0]?.options[0]?.[0] ?? "";
  return (action.changes ?? []).map(change => {
    const key = keys.has(change.key) ? change.key : first;
    return { ...change, key, type: rowTypes(key, types).includes(change.type) ? change.type : "add" };
  });
}

/** The lines of a change action: what it is about and one row per change (stat, type, number). */
function changeFields(action, prefix) {
  const { groups, types } = changeChoices(action);
  const options = groups.map(group => ({ label: group.label, options: group.options.map(([value, label]) => ({ value, label })) }));
  return {
    prefix,
    about: choiceDown(`${prefix}.about`, action.about, ACTION_CHANGE_ABOUT),
    // Only a change about a wound: any wound, or only one kind of wound (blunt, piercing...). Blank is a real choice here, so it is built by hand.
    woundAspect: action.about === "wound" ? { name: `${prefix}.woundAspect`, options: [{ value: "", label: game.i18n.localize("SCARMARK.Action.woundAspectAny") }, ...Object.entries(INJURY_CAUSES).map(([value, label]) => ({ value, label: game.i18n.localize(label) }))].map(option => ({ ...option, selected: option.value === (action.woundAspect ?? "") })) } : null,
    rows: Array.from(action.changes ?? [], (change, index) => ({
      index,
      key: groupedRollDown(`${prefix}.changes.${index}.key`, change.key, options),
      type: rollDown(`${prefix}.changes.${index}.type`, change.type, rowTypes(change.key, types).map(type => ({ value: type, label: game.i18n.localize(`SCARMARK.Effect.changeType.${type}`) }))),
      value: { name: `${prefix}.changes.${index}.value`, value: change.value ?? 0 }
    }))
  };
}

/** The name a test action shows in the "test:" roll-down and the When column: its own name, else the skill or attribute it rolls. */
const testName = (action) => action.name || skillLabel(parseActionTest(action.test)?.name ?? "") || game.i18n.localize("SCARMARK.Action.unnamed");

/** The label of the option with this value in a list of options or of groups of options, else "". */
const labelOf = (list, value) => (value ? [...list.flatMap(entry => entry.options ?? [entry])].find(option => option.value === value)?.label ?? "" : "");

/** The words of the What column: the kind of the action and what it is about ("add effect: Firm grip", "roll test: Stealth", "change: 2 rows"); the kind alone when there is nothing to name yet. */
function whatLabel(action, { addGroups, libraryGroups, removalLibrary = libraryGroups, alterations, macroGroups, tableOptions, regionOptions, entryNames }) {
  // An action of a button (use, consume, destroy) with a text for it shows that text and nothing more: the button is what the user sees.
  if (SET_TRIGGERS.includes(action.when) && setOf(action)) return setOf(action);
  const kind = kindOf(action);
  const named = (list, value) => labelOf(list, value) || (value ? entryNames[action.id] ?? "" : "");
  const detail = {
    effect: () => labelOf(addGroups, action.effect),
    remove: () => named(removalLibrary, action.effect),
    test: () => skillLabel(parseActionTest(action.test)?.name ?? ""),
    alter: () => named(alterations[action.targetItem] ?? [], action.alteration),
    message: () => (action.message ?? "").trim().slice(0, 40),
    macro: () => named(macroGroups, action.macro),
    table: () => named(tableOptions, action.rollTable),
    addRegion: () => named(regionOptions, action.regionEntry),
    injury: () => action.injuryName ?? "",
    change: () => (action.changes?.length ? game.i18n.format("SCARMARK.Action.whatChanges", { count: action.changes.length }) : "")
  }[kind]?.() ?? "";
  const name = game.i18n.localize(ACTION_KINDS[kind]?.label ?? "");
  return detail ? `${name}: ${detail}` : name;
}

/** The lang key of what is wrong with a chain (rules/pipeline.mjs chainOf `problem`). */
const CHAIN_PROBLEMS = { missing: "SCARMARK.Action.chainMissing", notTest: "SCARMARK.Action.chainNotTest", loop: "SCARMARK.Action.chainLoop", deep: "SCARMARK.Action.chainDeep" };

/** The When column of an action that waits for an outcome: "After <test>: <outcome>", or why it never runs. */
function followerWhen(actions, action, chain) {
  if (chain.problem) return game.i18n.localize(CHAIN_PROBLEMS[chain.problem]);
  const test = actions.find(other => other.id === action.outcomeOf);
  const outcome = ACTION_OUTCOMES[action.outcome];
  return game.i18n.format("SCARMARK.Action.whenAfter", { test: testName(test), outcome: outcome ? game.i18n.localize(outcome.label) : "?" });
}

/** What every row of the panel chooses from, worked out once per panel: the effects, tests and alterations on offer, the kinds of item, and the roll-downs that follow the flags of the document (an option can require a flag, see config/actions.mjs). `actions` is the stored list, for the actions that wait for a test of it. */
function choicesFor(document, { actions, library, tests, alterations, macros, tables, regions = [], path = DEFAULT_ACTIONS_PATH }) {
  const data = document._source ?? document;
  const own = Array.from(document.effects ?? []).map(effect => ({ value: effect.id, label: effect.name }));
  // Only the library effects can be removed (an effect of the item itself is not a name another actor has).
  const libraryGroups = groupOptions(library);
  // A remove action can also name a tag: every effect with it comes off (rules/actions.mjs REMOVE_BY_TAG).
  const tagGroup = { label: game.i18n.localize("SCARMARK.Action.removeByTag"), options: EFFECT_TAGS.map(tag => ({ value: `${REMOVE_BY_TAG}${tag}`, label: game.i18n.localize(`SCARMARK.EffectTag.${tag}`) })) };
  return {
    actions,
    removalLibrary: [tagGroup, ...libraryGroups],
    tests,
    alterations,
    libraryGroups,
    macroGroups: groupOptions(macros),
    tableOptions: entryOptions(tables),
    regionOptions: entryOptions(regions),
    effectGroups: [...(own.length ? [{ label: game.i18n.localize("SCARMARK.Action.thisItem"), options: own, own: true }] : []), ...libraryGroups],
    // The names the item remembers for the entries its actions name (helpers/actions/entries.mjs), to label an entry that is gone.
    entryNames: data.flags?.[FLAGS.scope]?.[FLAGS.entryNames] ?? {},
    alterable: ALTERABLE_ITEM_TYPES.map(type => ({ value: type, label: game.i18n.localize(`TYPES.Item.${type}`) })),
    kindOptions: Object.entries(ACTION_KINDS).map(([value, kind]) => ({ value, label: game.i18n.localize(kind.label) })),
    offered: (table, current) => offeredOptions(document, table, current, path)
  };
}

/** What the parts of a row share: the kind, where the action sits in its chain, the kinds and the effect groups on offer. */
function rowState(action, { actions, libraryGroups, removalLibrary = libraryGroups, effectGroups, kindOptions, entryNames }) {
  const kind = kindOf(action);
  const isRemove = isRemoveAction(action);
  // An action that waits for a test acts for the trigger at the top of its chain.
  const follower = isFollower(action);
  const chain = follower ? chainOf(actions, action) : { root: action, depth: 0, problem: "" };
  const when = follower ? (chain.root?.when ?? "") : action.when;
  const trigger = ACTION_TRIGGERS[when];
  // The kinds on offer follow the trigger (a weapon's "wounds" only removes effects, a consumed item no longer offers a new add-effect action); the one the action has stays.
  const kinds = kindOptions.filter(option => option.value === kind || (!ACTION_KINDS[option.value]?.retired && (!trigger?.kinds || trigger.kinds.includes(option.value)) && !trigger?.retiredKinds?.includes(option.value) && (!ACTION_KINDS[option.value]?.only || ACTION_KINDS[option.value].only.includes(when))));
  return {
    kind, isRemove, follower, chain, when, trigger, kinds,
    waitable: testsToWaitFor(actions, action),
    // A library effect to remove, or a macro, that is no longer listed stays in its roll-down as "<name> (missing)".
    removalGroups: isRemove ? groupsWithMissing(removalLibrary, action.effect, entryNames[action.id]) : libraryGroups,
    // An add-effect action offers the effect library; the item's own effects only the one an older action already names (what an item does to a character is a change action now).
    addGroups: effectGroups.map(group => (group.own ? { ...group, options: group.options.filter(option => option.value === action.effect) } : group)).filter(group => group.options.length)
  };
}

/** The head of a row: its name, what it does and when, the trigger, the outcome it waits for and its kind. */
function rowHead(action, prefix, { actions, alterations, macroGroups, tableOptions, regionOptions, libraryGroups, entryNames, offered }, { kind, follower, chain, trigger, kinds, waitable, addGroups }) {
  return {
    prefix,
    id: action.id,
    label: action.name || game.i18n.localize("SCARMARK.Action.unnamed"),
    // What the action does (add effect: Firm grip, ...): the "What" column of the panel.
    whatLabel: whatLabel(action, { addGroups, libraryGroups, alterations, macroGroups, tableOptions, regionOptions, entryNames }),
    // What sets the action off (Owned, Inspected, Used, ...): the tooltip of the row.
    whenLabel: follower ? followerWhen(actions, action, chain) : (trigger ? game.i18n.localize(trigger.label) : ""),
    name: { name: `${prefix}.name`, value: action.name ?? "" },
    disabled: action.disabled === true,
    when: rollDown(`${prefix}.when`, action.when, [...offered(ACTION_TRIGGERS, action.when), ...(!follower && waitable.length ? [{ value: ACTION_TRIGGER_OUTCOME, label: game.i18n.localize(ACTION_TRIGGERS[ACTION_TRIGGER_OUTCOME].label) }] : [])]),
    isFollower: follower,
    outcomeOf: rollDown(`${prefix}.outcomeOf`, action.outcomeOf, withMissing(waitable.map(test => ({ value: test.id, label: testName(test) })), action.outcomeOf, "")),
    outcome: rollDown(`${prefix}.outcome`, action.outcome, Object.entries(ACTION_OUTCOMES).map(([value, outcome]) => ({ value, label: game.i18n.localize(outcome.label) }))),
    kind: { name: `${prefix}.kind`, options: kinds.map(option => ({ ...option, selected: option.value === kind })) }
  };
}

/** Which kind of action a row is: the flags the template shows its fields by. */
function rowFlags(action, { isRemove }) {
  return {
    isTest: isTestAction(action),
    isAlter: isAlterAction(action),
    isMessage: isMessageAction(action),
    isRemove,
    isMacro: isMacroAction(action),
    isTable: isTableAction(action),
    isAddRegion: isAddRegionAction(action),
    isInjury: isInjuryAction(action),
    isEffect: isEffectAction(action),
    isChange: isChangeAction(action)
  };
}

/** The roll-downs and field sets of a row, one per kind of action (the template shows the one of its kind). */
function rowRollDowns(action, prefix, { tests, alterations, alterable, macroGroups, tableOptions, regionOptions, entryNames }, { addGroups, removalGroups }) {
  // The alterations on offer are the ones of the kind of item picked.
  const alterationOptions = withMissing(entryOptions(alterations[action.targetItem] ?? []), action.alteration, entryNames[action.id]);
  return {
    test: groupedRollDown(`${prefix}.test`, offeredRef(action.test, tests.flatMap(group => group.options.map(option => option.value))), tests),
    targetItem: rollDown(`${prefix}.targetItem`, action.targetItem, alterable),
    alteration: rollDown(`${prefix}.alteration`, action.alteration, alterationOptions),
    effect: groupedRollDown(`${prefix}.effect`, action.effect, addGroups),
    change: isChangeAction(action) ? changeFields(action, prefix) : null,
    removal: groupedRollDown(`${prefix}.effect`, action.effect, removalGroups),
    macro: groupedRollDown(`${prefix}.macro`, action.macro, groupsWithMissing(macroGroups, action.macro, entryNames[action.id])),
    injury: isInjuryAction(action) ? injuryFields(action, prefix) : null,
    injurySummary: isInjuryAction(action) ? injurySummary(action) : "",
    effectName: isEffectAction(action) ? [...addGroups, ...removalGroups].flatMap(group => group.options).find(option => option.value === action.effect)?.label ?? "" : "",
    rollTable: rollDown(`${prefix}.rollTable`, action.rollTable, withMissing(tableOptions, action.rollTable, entryNames[action.id])),
    regionEntry: rollDown(`${prefix}.regionEntry`, action.regionEntry, withMissing(regionOptions, action.regionEntry, entryNames[action.id]))
  };
}

/** The message, button text, target and range fields of a row. */
function rowTail(action, prefix, { kind, when }, { offered }) {
  return {
    message: { name: `${prefix}.message`, value: action.message ?? "" },
    // The two-forms box shows in a gendered interface language, and wherever it is already ticked (so it can be unticked).
    messageForms: { name: `${prefix}.messageForms`, checked: action.messageForms === true, placeholder: action.messageForms === true ? "SCARMARK.Action.messageFormsPlaceholder" : "SCARMARK.Action.messagePlaceholder", shown: action.messageForms === true || GENDERED_LANGUAGES.includes(game.i18n.lang) },
    messageSecret: { name: `${prefix}.messageSecret`, checked: action.messageSecret === true },
    set: { name: `${prefix}.set`, value: setOf(action) },
    // The text of the button the action belongs to: asked only where there are buttons (use, consume, destroy), or when the action has one already.
    showSet: SET_TRIGGERS.includes(when) || Boolean(setOf(action)),
    showOn: asksTarget(when, { kind }),
    on: rollDown(`${prefix}.on`, action.on, offered(ACTION_TARGETS, action.on).filter(option => kind === ACTION_KIND_REMOVE || !ACTION_TRIGGERS[when]?.targets || ACTION_TRIGGERS[when].targets.includes(option.value) || option.value === action.on)),
    showRange: asksTarget(when, { kind }) && action.on === ACTION_TARGET_RANGE,
    range: { name: `${prefix}.range`, value: action.range ?? ACTION_DEFAULTS.range }
  };
}

/** The row of one action: its roll-downs, named by the data path so the sheet's own form submit saves them (submitOnChange). */
function actionRow(action, prefix, choices) {
  const state = rowState(action, choices);
  return { ...rowHead(action, prefix, choices, state), ...rowFlags(action, state), ...rowRollDowns(action, prefix, choices, state), ...rowTail(action, prefix, state, choices) };
}

/**
 * The view model of the panel for the actions stored at `path` of `document`: one row per action with its roll-downs, named so the sheet's own form submit saves them (submitOnChange).
 *
 * @param {foundry.abstract.Document} document the item or actor that owns the list
 * @param {string} [path] data path of the list, e.g. "system.actions"
 * @param {object} [lists]
 * @param {{label: string, entries: {uuid: string, name: string}[]}[]} [lists.library] the effect library (listEffectLibrary)
 * @param {{label: string, options: {value: string, label: string}[]}[]} [lists.tests] the test groups (listActionTests)
 * @param {Object<string, {uuid: string, name: string}[]>} [lists.alterations] item type -> its alterations (listAlterations)
 * @param {{label: string, entries: {uuid: string, name: string}[]}[]} [lists.macros] the macros (listMacros)
 * @param {{uuid: string, name: string}[]} [lists.tables] the tables a roll-table action can roll (listRollTables)
 * @returns {{path: string, rows: object[]}}
 */
export function prepareActionsPanel(document, path = DEFAULT_ACTIONS_PATH, { library = [], tests = [], alterations = {}, macros = [], tables = [], regions = [] } = {}) {
  const actions = storedActions(document, path);
  const choices = choicesFor(document, { actions, library, tests, alterations, macros, tables, regions, path });
  // The rows in the order of the chains (a test, then the actions that wait for it, indented); each keeps the index of its action in the stored list, which the clicks and the form fields use.
  const rows = groupBySet(chainOrder(actions).map(({ index, depth }) => ({ ...actionRow(actions[index], `${path}.${index}`, choices), index, depth, setKey: setOf(actions[index]) })))
    .map(row => ({ ...row, setHeading: row.setHeading === null ? null : (row.setHeading || game.i18n.localize("SCARMARK.Action.defaultSet")) }));
  // canSync: only the GM is offered the Update from library link (helpers/library-sync.mjs).
  return { path, canSync: Boolean(globalThis.game?.user?.isGM), rows };
}

/** The data path of the panel a clicked element sits in. */
const pathOf = (target) => target.closest("[data-actions-path]")?.dataset.actionsPath;

/** Add an action to the list of this panel: a blank one, or the actions of an entry of the action compendium. With nothing in the compendium the blank one is added at once (openAddMenu); otherwise a menu offers both. */
async function onCreateAction(event, target) {
  const path = pathOf(target);
  if (!path) return;
  const add = async (uuid) => {
    const actions = storedActions(this.document, path);
    if (uuid) {
      const copies = await copyLibraryActions(uuid);
      if (!copies) return warn("SCARMARK.Action.libraryMissing");
      actions.push(...copies);
    } else {
      actions.push(blankAction(this.document, foundry.utils.randomID(), path));
    }
    await this.document.update({ [path]: actions });
  };
  openActionMenu(this, target, add, await listActionLibrary());
}

/** The option a roll-down shows as chosen ("" for a roll-down with nothing to choose from). */
const chosenOf = (field) => (field.grouped ? field.groups.flatMap(group => group.options) : field.options).find(option => option.selected)?.value ?? "";

/** The stored fields a row has a roll-down for: [stored field, whether this row uses it, the roll-down of the row]. */
const SETTLED_FIELDS = [
  ["when", () => true, row => row.when],
  ["outcomeOf", row => row.isFollower, row => row.outcomeOf],
  ["outcome", row => row.isFollower, row => row.outcome],
  ["test", row => row.isTest, row => row.test],
  ["targetItem", row => row.isAlter, row => row.targetItem],
  ["alteration", row => row.isAlter, row => row.alteration],
  ["effect", row => row.isEffect || row.isRemove, row => (row.isRemove ? row.removal : row.effect)],
  ["macro", row => row.isMacro, row => row.macro],
  ["rollTable", row => row.isTable, row => row.rollTable],
  ["regionEntry", row => row.isAddRegion, row => row.regionEntry],
  ["on", row => row.showOn, row => row.on]
];

/**
 * Write the choice a roll-down shows into every action that has none stored: a roll-down has no blank option, so what it shows (its first option) has to be what the action really has, or the action would run with nothing while the sheet says otherwise. A choice that depends on another (the alteration on the kind of item) settles on the render after the one it depends on.
 *
 * @param {foundry.abstract.Document} document
 * @param {string} path data path of the list
 * @param {object} lists the lists of the panel (actionLists)
 * @returns {Promise<boolean>} whether something was written
 */
export async function settleActions(document, path, lists) {
  const stored = storedActions(document, path);
  let changed = false;
  for (const row of prepareActionsPanel(document, path, lists).rows) {
    const action = stored[row.index];
    for (const [field, uses, downOf] of SETTLED_FIELDS) {
      const value = !action[field] && uses(row) ? chosenOf(downOf(row)) : "";
      if (value) {
        action[field] = value;
        changed = true;
      }
    }
  }
  if (changed) await document.update({ [path]: stored });
  return changed;
}

/** The panel and the row a click was in: the data path of the list and the index of the action; null when the click was not in a row of a panel. */
function rowOf(target) {
  const path = pathOf(target);
  const index = Number(target.closest("[data-index]")?.dataset.index);
  return path && Number.isInteger(index) ? { path, index } : null;
}

/** Switch the action of this row on or off: a switched-off action stays in the list and does not fire. */
function onToggleAction(event, target) {
  const row = rowOf(target);
  const actions = row && storedActions(this.document, row.path);
  if (!actions?.[row.index]) return;
  actions[row.index].disabled = !actions[row.index].disabled;
  this.document.update({ [row.path]: actions });
}

/** Make the copies of library entries and library effects of this document identical to their parents again (shows what would change first). */
function onUpdateFromLibrary() {
  return updateFromLibrary([this.document]);
}

/** Save the action of this row to a compendium (the dialog asks which). */
function onSaveAction(event, target) {
  const row = rowOf(target);
  const action = row && storedActions(this.document, row.path)[row.index];
  if (action) saveActionToCompendium(this.document, action);
}

/** Make the action of this row the same as its action compendium entry (asks first, helpers/load-from-compendium.mjs). */
function onLoadAction(event, target) {
  const row = rowOf(target);
  if (row) loadActionFromCompendium(this.document, row.path, row.index);
}

/** Delete the action of this row. */
function onDeleteAction(event, target) {
  const row = rowOf(target);
  if (!row) return;
  if (isTrapRowPath(this.document.documentName, this.document.type, row.path)) deleteTrapAction(this.document, row.path, row.index).catch(error => fail("changing a trap", "SCARMARK.Trap.saveFailed", error));
  else this.document.update({ [row.path]: storedActions(this.document, row.path).filter((action, i) => i !== row.index) });
}

/** The lists every panel row chooses from (the effect library, tests, alterations, macros and tables). */
export async function actionLists() {
  return { library: await listEffectLibrary(), tests: await listActionTests(), alterations: await listAlterations(), macros: await listMacros(), tables: await listRollTables(), regions: await listRegionLibrary() };
}

/** An injury of a trap is edited as an injury, not as an action: its window has only the fields of the injury. */
const injuryOnlyOnTraps = (row, document, path) => (row?.isInjury && isTrapRowPath(document.documentName, document.type, path) ? { ...row, injuryOnly: true, label: row.injury.name.value } : row);

/** Open the window that edits the action of this row (its name and lines), or the sheet of a trap's effect. The window finds the action by its id, so it keeps working when other actions are added or deleted. */
function onEditAction(event, target) {
  const row = rowOf(target);
  const document = this.document;
  const action = row && storedActions(document, row.path)[row.index];
  if (!action?.id) return;
  const { path } = row;
  const actionId = action.id;
  // An effect of a trap is edited on the effect sheet.
  if (isEffectAction(action) && action.effect && isTrapRowPath(document.documentName, document.type, path)) {
    openTrapEffect(document, path, action, this.isEditable && inUnlockedPack(document)).catch(error => fail("changing a trap", "SCARMARK.Trap.saveFailed", error));
    return;
  }
  const indexOf = () => storedActions(document, path).findIndex(action => action.id === actionId);
  openActionEditor({
    document,
    actionId,
    prepare: async () => {
      const index = indexOf();
      return index < 0 ? null : injuryOnlyOnTraps(prepareActionsPanel(document, path, await actionLists()).rows.find(row => row.index === index) ?? null, document, path);
    },
    save: async (fields) => {
      const index = indexOf();
      if (index < 0) return;
      const actions = storedActions(document, path);
      const prefix = `${path}.${index}.`;
      const wasWhen = actions[index].when;
      // A change row is a nested field (changes.<n>.key): set it by its path.
      for (const [key, value] of Object.entries(fields)) if (key.startsWith(prefix)) foundry.utils.setProperty(actions[index], key.slice(prefix.length), value);
      // An action given the destroyed trigger becomes the blank destroy action (the kind stays changeable).
      if (fields[`${prefix}when`] === ACTION_TRIGGER_DESTROYED && wasWhen !== ACTION_TRIGGER_DESTROYED) actions[index].kind = ACTION_KIND_DESTROY;
      if (isChangeAction(actions[index])) actions[index].changes = offeredChanges(actions[index]);
      await document.update({ [path]: actions });
    }
  });
}

/** Give a document sheet class the Actions panel: its click actions, the drag and drop of the rows and context.actionsPanel (the panel at DEFAULT_ACTIONS_PATH). Handlers are called by ApplicationV2 with the sheet as `this`; DEFAULT_OPTIONS merge down the class chain. */
export const ActionsPanelMixin = (Base) => class extends Base {
  static DEFAULT_OPTIONS = {
    actions: { createAction: onCreateAction, editAction: onEditAction, deleteAction: onDeleteAction, toggleAction: onToggleAction, saveAction: onSaveAction, loadAction: onLoadAction, updateFromLibrary: onUpdateFromLibrary }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.actionsPanel = prepareActionsPanel(this.document, DEFAULT_ACTIONS_PATH, await actionLists());
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    wireActionsDrag(this, storedActions);
    if (this.isEditable && inUnlockedPack(this.document)) {
      actionLists().then(lists => settleActions(this.document, DEFAULT_ACTIONS_PATH, lists)).catch(error => console.warn("Scarmark | could not fill in the choices of the actions", error));
    }
  }
};
