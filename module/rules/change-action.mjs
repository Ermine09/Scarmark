/** The "change" action (config/actions.mjs ACTION_KIND_CHANGE): the immediate effect it rewrites its target with, made from the action itself, and the change action an older "add effect" action becomes when it sent an immediate effect of its own item (through game.scarmark.changeActionFromEffect, once by a retired one-shot script; a lingering one becomes a library effect instead). Pure. */
import { ACTION_KIND_CHANGE, ACTION_CHANGE_ABOUT, EFFECT_TARGET_CHARACTER, PICK_REF, CHANGE_MODE_TYPES, INJURY_CAUSES } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { additiveRollChanges } from "./roll-mods.mjs";
import { effectFlags, changesOf } from "./effect-flags.mjs";
import { itemKindOf } from "./effect-picks.mjs";

/** Whether an action is a change action. */
export const isChangeAction = (action) => action?.kind === ACTION_KIND_CHANGE;

/** The kind of wound a change action about a wound is limited to (a key of INJURY_CAUSES), or undefined for any wound. */
const woundAspectOf = (action) => (action.about === "wound" && action.woundAspect in INJURY_CAUSES ? action.woundAspect : undefined);

/** The kind of effect a change action makes: the item kind it is about, else the character (a skill or an attribute of the player's choice is the character's). */
const changeEffectType = (action) => (ACTION_CHANGE_ABOUT[action.about]?.item ? action.about : EFFECT_TARGET_CHARACTER);

/**
 * The immediate effect a change action rewrites its target with: named after the action (else the item), its change rows (a roll modifier always adds; a row with no stat is left out). helpers/effect-library.mjs applyEffect then asks the player what "of your choice" and which item mean, and rewrites the stored values once.
 *
 * @param {{name?: string, about?: string, changes?: {key: string, type: string, value: number}[]}} action
 * @param {{name: string, img?: string}} item the document that has the action
 * @returns {object} effect data
 */
export function changeEffectData(action, item) {
  const changes = additiveRollChanges((action.changes ?? []).filter(change => change.key && Number.isFinite(Number(change.value))))
    .map(change => ({ key: change.key, type: change.type || "add", value: String(change.value), phase: "initial", priority: null }));
  return {
    name: action.name || item.name,
    img: item.img,
    disabled: false,
    transfer: false,
    duration: {},
    system: { changes },
    flags: { [FLAGS.scope]: { [FLAGS.effectType]: changeEffectType(action), [FLAGS.immediate]: true, ...(woundAspectOf(action) && { [FLAGS.woundAspect]: woundAspectOf(action) }) } }
  };
}

/** What a change action of an effect is about: its item kind when it is an item effect, a skill or an attribute of the player's choice when its keys hold the placeholder, else the character. */
function aboutOf(effect) {
  const kind = itemKindOf(effect);
  if (kind) return kind;
  const keys = changesOf(effect).map(change => String(change.key ?? ""));
  if (keys.some(key => key.includes(PICK_REF))) return keys.some(key => key.includes("attributes") || key.includes("attribute.")) ? "pickAttribute" : "pickSkill";
  return "character";
}

/** Why an item's own effect cannot leave the item without losing something (it is then left as it is and reported): an on-hit poison belongs to the weapon. */
export function changeConversionProblem(effect) {
  return effectFlags(effect)[FLAGS.onHit] ? "onHit" : null;
}

/**
 * The change action an older "add effect" action becomes when the effect it sends is an immediate effect of its own item: the same trigger, target and name (the effect's name when the action had none) and the effect's changes. A lingering effect becomes a library effect instead (the migration saves it and points the action at it).
 *
 * @param {object} effect the item's effect, as plain data
 * @param {object} action the add-effect action that names it
 * @returns {object} the action, kind change, with the effect field cleared
 */
export function changeActionFromEffect(effect, action) {
  return {
    ...action,
    kind: ACTION_KIND_CHANGE,
    effect: "",
    name: action.name || effect.name || "",
    about: aboutOf(effect),
    changes: changesOf(effect).filter(change => change.key).map(change => ({ key: String(change.key), type: change.type || CHANGE_MODE_TYPES[change.mode] || "add", value: Number(change.value) || 0 }))
  };
}
