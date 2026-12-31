/** What an "alter" action works with: the alterations it offers (the entries of the weapon and armor effect compendia, constants.mjs EFFECT_PACKS) and the dialog that asks which of the character's items gets the one picked (also the pick of an effect "of your choice"). */
import { fieldValue } from "./form-fields.mjs";
import { EFFECT_PACKS } from "../constants.mjs";
import { ALTERABLE_ITEM_TYPES } from "../config/index.mjs";
import { esc } from "./escape.mjs";
import { mergedEntries, compareNames } from "./packs.mjs";
import { warn } from "./notify.mjs";

/** The alterations of one kind of item: the entries of its effect compendium (EFFECT_PACKS, system and world, mergedEntries entries). */
export const alterationEntries = (type) => mergedEntries(EFFECT_PACKS[type], "ActiveEffect");

/** @returns {Promise<Object<string, {uuid: string, name: string}[]>>} item type -> its alterations, sorted by name (empty when the compendiums are missing) */
export async function listAlterations() {
  const lists = {};
  for (const type of ALTERABLE_ITEM_TYPES) lists[type] = (await alterationEntries(type)).map(({ uuid, name }) => ({ uuid, name })).sort(compareNames);
  return lists;
}

/**
 * Ask the player to pick one of a list: a small dialog with a roll-down (the pick dialog of the alter action, and of an effect "of your choice", helpers/effect-picks.mjs).
 *
 * @param {{title: string, label: string, ok: string, options: {value: string, label: string}[]}} o the window title, the label of the roll-down, the button and the choices (already in their order)
 * @returns {Promise<string|null>} the value picked, or null when the dialog was closed
 */
export async function pickOne({ title, label, ok, options }) {
  // The answer is an object, so pressing the button (always an object) is told apart from closing the dialog (nothing), whatever the field held.
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title },
    content: `<div class="form-group"><label>${esc(label)}</label><select name="pick">${options.map(option => `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join("")}</select></div>`,
    ok: { label: ok, callback: (event, button) => ({ value: fieldValue(button.form, "pick") }) },
    rejectClose: false
  });
  return answer ? answer.value : null;
}

/**
 * Ask the player to pick one of a few choices with a button each (the sets of an item's actions, the ways to destroy an item, who gets down): a small dialog, the first choice the default.
 *
 * @param {{title: string, choices: {value: *, label: string}[], cancel?: string}} o the window title, the choices (already in their order) and, to offer it, the label of a last button that picks nothing
 * @returns {Promise<*>} the value of the choice picked, or null when the dialog was closed or the cancel button pressed
 */
export async function pickButton({ title, choices, cancel }) {
  const buttons = choices.map((choice, index) => ({ action: `pick${index}`, label: choice.label, default: index === 0 }));
  if (cancel) buttons.push({ action: "cancel", label: cancel });
  const answer = await foundry.applications.api.DialogV2.wait({ window: { title }, content: "", buttons, rejectClose: false });
  const match = /^pick(\d+)$/.exec(String(answer ?? ""));
  return match && match[1] < choices.length ? choices[Number(match[1])].value : null;
}

/**
 * Ask which of the character's items of a kind gets the alteration (or an item effect, helpers/effect-picks.mjs): a small dialog with a roll-down of all of them (every owned weapon, or every owned armor piece).
 *
 * @param {Actor} owner the character that uses the item
 * @param {string|string[]} type the kind of item, one of ALTERABLE_ITEM_TYPES, or the item types of one kind of effect (gear: gear, missile, container)
 * @param {string} alteration the name of the alteration, for the title of the dialog
 * @param {string} [kindLabel] what the kind is called in the dialog (default: the name of the item type)
 * @returns {Promise<Item|null>} the item picked, or null when nothing was picked: the dialog was closed (quietly), or the character has none or the answer named no item of theirs (the user is told)
 */
export async function pickItemToAlter(owner, type, alteration, kindLabel, accept = "") {
  const types = [type].flat();
  const kind = kindLabel ?? game.i18n.localize(`TYPES.Item.${types[0]}`);
  // `accept` is a function that keeps the items that fit, or the kind of wound (an injury cause) they must have.
  const fits = typeof accept === "function" ? accept : (item) => !accept || item.system?.aspect === accept;
  const items = owner.items.filter(item => types.includes(item.type) && fits(item)).sort(compareNames);
  if (!items.length) {
    warn("SCARMARK.Action.noItemsToAlter", { actor: owner.name, type: kind });
    return null;
  }
  const value = await pickOne({
    title: game.i18n.format("SCARMARK.Action.alterPickTitle", { alteration }),
    label: game.i18n.format("SCARMARK.Action.alterPickLabel", { type: kind.toLowerCase() }),
    ok: game.i18n.localize("SCARMARK.Action.alterPickOk"),
    options: items.map(item => ({ value: item.id, label: item.type === "injury" ? game.i18n.format("SCARMARK.Action.woundOption", { name: item.name, level: item.system?.woundLevel ?? "?", bleeding: item.system?.heavyBleeding ? game.i18n.localize("SCARMARK.Action.woundBleeding") : "" }) : item.name }))
  });
  if (value === null) return null;
  const picked = value ? owner.items.get(value) : null;
  if (!picked) warn("SCARMARK.Action.alterPickMissing", { type: kind.toLowerCase() });
  return picked ?? null;
}
