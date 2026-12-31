/**
 * The view model of the effect sheet (sheets/effect-sheet.mjs, templates/effect/sheet.hbs): everything the template shows, worked out here so the template only loops and prints. Pure: the text comes through `localize`.
 */
import { CHARACTER_CHANGE_TYPES, SIMPLE_CHANGE_TYPES, ROLL_MOD_KEY_PREFIX, ROLL_OUTCOME_KEY_PREFIX, DURATION_UNITS, EFFECT_TARGET_CHARACTER, ITEM_MOD_DEFAULT_PRIORITY, ON_HIT_ITEM_TYPES, ALTERATION_REPAIR, ALTERABLE_ITEM_TYPES, EFFECT_DEFAULT_IMG, TRANSFER_ITEM_TYPES } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { option } from "./format.mjs";
import { offeredRef } from "./skill-refs.mjs";
import { effectFlags, rewriteTarget, shownDuration } from "../rules/index.mjs";


/** Roll-down groups with a blank group first (nothing chosen), the blank one marked when `current` is empty. */
const withBlank = (groups, current) => [{ label: "", options: [option("", "", current)] }, ...groups];

/** Stat groups as roll-down groups with the current key selected; a key no group offers (typed by hand, or left from another type) gets a group of its own so it is not lost. */
function keyGroups(groups, stored, t) {
  const current = offeredRef(stored, groups.flatMap(group => group.options.map(([value]) => value)));
  const result = groups.map(group => ({ label: group.label, options: group.options.map(([value, label]) => option(value, label, current)) })).filter(group => group.options.length);
  if (current && !result.some(group => group.options.some(entry => entry.selected))) result.push({ label: t("SCARMARK.Effect.otherKey"), options: [option(current, current, current)] });
  // No blank choice: a row with no stat shows the first one, and the sheet writes it (settleStats in sheets/effect-sheet.mjs).
  if (result.length && !result.some(group => group.options.some(entry => entry.selected))) result[0].options[0].selected = true;
  return result;
}

/** The label of a change type: the words of the sheet ("override" is "set"), else the type itself. */
const CHANGE_TYPE_LABELS = Object.fromEntries(CHARACTER_CHANGE_TYPES.map(type => [type, `SCARMARK.Effect.changeType.${type}`]));

/** The rows of the change table: per change its stat and type roll-downs, value, priority (the default of its type as a hint) and phase. A forced outcome has no value to type: the row stores 1 (`fixedValue`). */
function changeRows(changes, stats, changeTypes, t) {
  return Array.from(changes ?? [], (change, index) => {
    const type = change.type ?? "add";
    // A roll modifier only adds: its type roll-down offers nothing else (the sheet turns any other type into an add when it saves).
    const offered = String(change.key ?? "").startsWith(ROLL_MOD_KEY_PREFIX) ? ["add"] : changeTypes;
    return {
      index,
      keyGroups: keyGroups(stats, change.key ?? "", t),
      typeOptions: [...new Set([...offered, type])].map(value => option(value, t(CHANGE_TYPE_LABELS[value] ?? value), type)),
      value: change.value ?? "",
      fixedValue: String(change.key ?? "").startsWith(ROLL_OUTCOME_KEY_PREFIX),
      priority: change.priority ?? "",
      priorityHint: String(ITEM_MOD_DEFAULT_PRIORITY[type] ?? ""),
      phase: change.phase ?? "initial"
    };
  });
}

/** The units of a duration, with their words. */
const UNIT_LABELS = Object.fromEntries(DURATION_UNITS.map(unit => [unit, `SCARMARK.Effect.unit.${unit}`]));

/**
 * What the effect sheet shows.
 *
 * @param {object} effect the effect as plain data ({ name, img, disabled, transfer, duration, system: { changes }, flags })
 * @param {object} o
 * @param {{start: string, types: {type: string, label: string, groups: object[]}[]}} o.picker the stats per type (effects-view.mjs buildEffectTypes)
 * @param {(key: string) => string} o.localize the translator
 * @param {boolean} o.onItem whether the effect sits on an item (only then can it pass to the owner)
 * @param {string} [o.parentType] the type of the item it sits on: the item types that pass a character effect to the owner show the Transfer box (TRANSFER_ITEM_TYPES); an effect saved with transfer elsewhere keeps the box, so it can be unticked
 * @param {{label: string, options: {value: string, label: string}[]}[]} [o.tests] the tests a poison can ask for
 * @param {{label: string, entries: {uuid: string, name: string}[]}[]} [o.library] the effects and the poison injuries a failed test can put on the target
 */
export function buildEffectSheet(effect, { picker, localize: t, onItem, parentType = "", tests = [], library = [] }) {
  const flags = effectFlags(effect);
  const type = picker.types.some(entry => entry.type === flags[FLAGS.effectType]) ? flags[FLAGS.effectType] : picker.start;
  const immediate = flags[FLAGS.immediate] === true;
  const isCharacter = type === EFFECT_TARGET_CHARACTER;
  const stats = picker.types.find(entry => entry.type === type).groups
    // An immediate effect can only rewrite stored values: attributes, fatigue and skill levels of a character (also the one of the player's choice).
    .map(group => (immediate && isCharacter ? { ...group, options: group.options.filter(([key]) => rewriteTarget(key)) } : group));
  const changeTypes = immediate || !isCharacter ? SIMPLE_CHANGE_TYPES : CHARACTER_CHANGE_TYPES;
  const rows = changeRows(effect.system?.changes, stats, changeTypes, t);
  const shown = shownDuration(effect.duration);

  const onHitAllowed = ON_HIT_ITEM_TYPES.includes(type) && !immediate;
  const onHitTest = offeredRef(flags[FLAGS.onHitTest] ?? "", tests.flatMap(group => group.options.map(entry => entry.value)));
  return {
    flagPrefix: `flags.${FLAGS.scope}.`,
    name: effect.name ?? "",
    // The female form of the name (rules/effect-forms.mjs): only an effect about a character goes on a person.
    showFemaleName: isCharacter,
    femaleName: flags[FLAGS.femaleName] ?? "",
    img: effect.img ?? EFFECT_DEFAULT_IMG,
    disabled: Boolean(effect.disabled),
    typeOptions: picker.types.map(entry => option(entry.type, entry.label, type)),
    kindOptions: [option("ongoing", t("SCARMARK.Effect.kindOngoing"), immediate ? "immediate" : "ongoing"), option("immediate", t("SCARMARK.Effect.kindImmediate"), immediate ? "immediate" : "ongoing")],
    kindHint: t(immediate ? "SCARMARK.Effect.hintImmediate" : "SCARMARK.Effect.hintOngoing"),
    rows,
    hasRows: rows.length > 0,
    firstKey: stats.find(group => group.options.length)?.options[0][0] ?? "",
    showDuration: !immediate,
    // Shown in its largest whole unit (10800 seconds is 3 hours); saving the sheet stores it so.
    durationValue: shown.value ?? "",
    unitOptions: DURATION_UNITS.map(unit => option(unit, t(UNIT_LABELS[unit]), shown.units)),
    showTransfer: onItem && isCharacter && !immediate && (TRANSFER_ITEM_TYPES.includes(parentType) || Boolean(effect.transfer)),
    transfer: Boolean(effect.transfer),
    showUnique: !immediate,
    unique: flags[FLAGS.unique] === true,
    showRemoveItem: onItem && !immediate,
    removeItem: flags[FLAGS.removeItemOnExpiry] === true,
    showRepair: ALTERABLE_ITEM_TYPES.includes(type) && immediate,
    repair: flags[FLAGS.alteration] === ALTERATION_REPAIR,
    showOnHit: onHitAllowed,
    onHit: flags[FLAGS.onHit] === true,
    onHitTests: withBlank(tests.map(group => ({ label: group.label, options: group.options.map(entry => option(entry.value, entry.label, onHitTest)) })), onHitTest),
    onHitEffects: withBlank(library.map(group => ({ label: group.label, options: group.entries.map(entry => option(entry.uuid, entry.name, flags[FLAGS.onHitEffect] ?? "")) })), flags[FLAGS.onHitEffect] ?? ""),
    charges: flags[FLAGS.charges] ?? ""
  };
}
