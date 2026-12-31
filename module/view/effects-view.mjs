/**
 * View models of Active Effects for the sheets: the Effects tab groups and the types and stats of the effect picker. Pure: no Foundry globals; the text comes through `localize`.
 */
import { keyOf, slug } from "../rules/names.mjs";
import { FLAGS, SYSTEM_ID } from "../constants.mjs";
import { ATTRIBUTES, EFFECT_PICKER_GROUPS, ITEM_MOD_STATS, ITEM_MOD_KEY_PREFIX, SKILL_MOD_KEY_PREFIX, WOUND_MOD_KEY_PREFIX, WOUND_MOD_STATS, WOUND_MOD_CAUSES, INJURY_CAUSES, ROLL_MOD_KEY_PREFIX, ROLL_MOD_GROUPS, ROLL_OUTCOME_KEY_PREFIX, ROLL_OUTCOMES, EFFECT_TARGET_TYPES, EFFECT_TARGET_CHARACTER, EFFECT_TYPE_OF_ITEM, TRANSFER_ITEM_TYPES, ACTION_CHANGE_ABOUT, CHARACTER_CHANGE_TYPES, SIMPLE_CHANGE_TYPES } from "../config/index.mjs";
import { PICK_KEYS, rewriteTarget, effectFlags, lineEffectType } from "../rules/index.mjs";

/** The label of each "of your choice" key (rules/effect-picks.mjs PICK_KEYS): SCARMARK.EffectPicker.pick.<kind>.<n>, in the order of the keys. */
const PICK_LABELS = Object.fromEntries(Object.entries(PICK_KEYS).flatMap(([kind, keys]) => Object.keys(keys).map((key, index) => [key, `SCARMARK.EffectPicker.pick.${kind}${index}`])));

/**
 * Split a Document's effects into Temporary / Passive / Inactive groups.
 * Standard Foundry convention: has a duration -> Temporary, disabled -> Inactive, else Passive.
 */
export function categorizeEffects(effects) {
  const categories = { temporary: [], passive: [], inactive: [] };
  for (const effect of effects) {
    if (effect.disabled) categories.inactive.push(effect);
    else if (effect.isTemporary) categories.temporary.push(effect);
    else categories.passive.push(effect);
  }
  return categories;
}

/** The effects a potion put on an item of the actor (armor, weapon, wound): they do not transfer, so allApplicableEffects leaves them out. A potion item is skipped, its effects are what it would do. */
export function potionEffectsOnItems(items) {
  return Array.from(items).filter(item => item.type !== "potion")
    .flatMap(item => Array.from(item.effects ?? []).filter(effect => !effect.transfer && effect.flags?.[SYSTEM_ID]?.[FLAGS.potionSource]));
}

/** The actor an effect belongs to: the one it sits on, or the one that owns the item it sits on; null when it sits nowhere yet (a library entry, a potion with no actor). */
const ownerActor = (effectDoc) => {
  const parent = effectDoc?.parent;
  if (parent?.documentName === "Actor") return parent;
  return parent?.parent?.documentName === "Actor" ? parent.parent : null;
};

/**
 * The skills the picker offers as [reference to store, name to show], by name: every skill of the list, and the psionic talents and old skill items of the owning actor that the list does not know of.
 *
 * @param {(string|{key: string, name: string})[]} skillNames the skills of the list; a plain string is both the reference and the name
 * @param {{items?: object[]}|null} actor the owning actor
 * @returns {[string, string][]}
 */
function skillOptions(skillNames, actor) {
  // slug -> [reference to store, name to show]
  const found = new Map(skillNames.map(skill => (typeof skill === "string" ? [skill, skill] : [skill.key, skill.name])).map(entry => [slug(entry[0]), entry]));
  for (const i of actor?.items ?? []) {
    if ((i.type === "skill" || i.type === "psionic") && !found.has(keyOf(i))) found.set(keyOf(i), [keyOf(i), i.name]);
  }
  return [...found.values()].sort((a, b) => a[1].localeCompare(b[1]));
}

/** The label of a roll-test option: the stat or skill name and the word "Test". */
const testLabel = (name, t) => `${name} ${t("SCARMARK.Test")}`;

/** A group of the picker: its label (a lang key) and its [key, label] options. */
const groupFor = (labelKey, options, t) => ({ label: t(labelKey), options });

/** The group of one forced outcome (a roll that always succeeds or always fails): the scopes of the roll modifiers, every attribute test and every skill test. */
function forcedOutcomeGroup(outcome, names, t) {
  const prefix = `${ROLL_OUTCOME_KEY_PREFIX}${outcome}.`;
  const said = (label) => `${t(`SCARMARK.EffectShort.always.${outcome}`)}: ${label}`;
  return groupFor(`SCARMARK.EffectPicker.groupAlways.${outcome}`, [
    ...ROLL_MOD_GROUPS.flatMap(group => group.scopes).map(scope => [`${prefix}${scope}`, said(t(`SCARMARK.EffectPicker.roll.${scope}`))]),
    ...Object.keys(ATTRIBUTES).map(k => [`${prefix}attribute.${k}`, said(testLabel(t(ATTRIBUTES[k].label), t))]),
    ...names.map(([reference, name]) => [`${prefix}skill.${reference}`, said(testLabel(name, t))])
  ], t);
}

/** The label of a wound rule key: "Bodná: Wound Level", "Any wound: Heavy bleeding". */
const woundKeyLabel = (cause, stat, t) => `${cause === "any" ? t("SCARMARK.EffectPicker.woundAny") : t(INJURY_CAUSES[cause])}: ${t(`SCARMARK.EffectPicker.wound.${stat}`)}`;

/**
 * Grouped [key, label] options for the change-key picker of a character effect. Combines the static mod keys (EFFECT_PICKER_GROUPS, the same keys as SCARMARK.effectKeys), one entry per Attribute base, and - if the effect belongs to an Actor - one entry per skill on that Actor (so the exact name is offered and no case guessing is needed).
 *
 * @param {object} effectDoc the ActiveEffect being edited (read: parent, parent.parent)
 * @param {{skillNames?: (string|{key: string, name: string})[], localize: (key: string) => string}} context the skills of the list (config/skills.mjs) and the translator
 */
function characterKeyGroups(effectDoc, { skillNames = [], localize: t }) {
  // Static groups come from module/config/vocab.mjs EFFECT_PICKER_GROUPS (cloned: groups are extended below).
  const groups = EFFECT_PICKER_GROUPS.map(g => ({ label: t(g.label), options: g.options.map(([key, label]) => [key, t(label)]) }));

  // Per-attribute base.
  groups.push(groupFor("SCARMARK.EffectPicker.groupAttributes", Object.keys(ATTRIBUTES).map(k => [`system.attributes.${k}.base`, t(ATTRIBUTES[k].label)]), t));

  // Individual skills: every skill of the list, and the psionic talents and old skill items the list does not know of the owning Actor. The list means item effects (a potion with no actor yet) still get the full menu. The stored key is `system.mods.skill.<skill key>`; the label is the skill's name.
  const names = skillOptions(skillNames, ownerActor(effectDoc));
  if (names.length) groups.push(groupFor("SCARMARK.EffectPicker.groupIndividual", names.map(([reference, name]) => [`${SKILL_MOD_KEY_PREFIX}${reference}`, name]), t));

  // Wounds of a kind: the Wound Level or Heavy Bleeding of every wound of a cause, now or gained later (rules/item-mods.mjs woundRuleMods).
  groups.push(groupFor("SCARMARK.EffectPicker.groupWounds", WOUND_MOD_CAUSES.flatMap(cause => WOUND_MOD_STATS.map(stat => [`${WOUND_MOD_KEY_PREFIX}${cause}.${stat}`, woundKeyLabel(cause, stat, t)])), t));

  // Roll modifiers: a bonus or penalty to the target of a roll, not to the stat (rules/roll-mods.mjs). The named ones, then one per attribute test and one per skill test.
  for (const group of ROLL_MOD_GROUPS) groups.push(groupFor(group.label, group.scopes.map(scope => [`${ROLL_MOD_KEY_PREFIX}${scope}`, t(`SCARMARK.EffectPicker.roll.${scope}`)]), t));
  // "Of your choice": the player picks the skill or the attribute when an action puts the effect on a character (helpers/effect-picks.mjs).
  groups.push(groupFor("SCARMARK.EffectPicker.groupPick", Object.entries(PICK_LABELS).map(([key, label]) => [key, t(label)]), t));
  groups.push(groupFor("SCARMARK.EffectPicker.groupRollAttributes", Object.keys(ATTRIBUTES).map(k => [`${ROLL_MOD_KEY_PREFIX}attribute.${k}`, testLabel(t(ATTRIBUTES[k].label), t)]), t));
  if (names.length) groups.push(groupFor("SCARMARK.EffectPicker.groupRollSkills", names.map(([reference, name]) => [`${ROLL_MOD_KEY_PREFIX}skill.${reference}`, testLabel(name, t)]), t));
  // Forced outcomes: a roll that always succeeds or always fails, whatever the dice say (rules/roll-mods.mjs forcedOutcome).
  for (const outcome of ROLL_OUTCOMES) groups.push(forcedOutcomeGroup(outcome, names, t));

  return groups;
}

/** The labels of the stat parts: the first part of a key ("quality", "impact", "protection", ...) and the second (a damage aspect). */
const statLabel = (stat, t) => stat.split(".").map((part, i) => (i === 0 ? t(`SCARMARK.EffectPicker.item.${part}`) : t(`SCARMARK.EffectPicker.part.${part}`))).join(": ");

/** The group of the stats an effect can change on one kind of item (weapon, armor): [key, label] options with the item-mod key prefix. */
function itemStatGroup(type, t) {
  return { label: t(`SCARMARK.EffectPicker.groupItem.${type}`), options: ITEM_MOD_STATS[type].map(stat => [`${ITEM_MOD_KEY_PREFIX}${stat}`, statLabel(stat, t)]) };
}

/** Whether a saved effect is about the character: it says so, or it says nothing and changes something that is not an item stat. */
export function isCharacterEffect(effectDoc) {
  const type = effectFlags(effectDoc)[FLAGS.effectType];
  if (type) return type === EFFECT_TARGET_CHARACTER;
  return Array.from(effectDoc?.system?.changes ?? effectDoc?.changes ?? []).some(change => change.key && !String(change.key).startsWith(ITEM_MOD_KEY_PREFIX));
}

/** Whether a character effect added to this item passes to its owner at once (the Transfer tick): on an item that hands effects on (TRANSFER_ITEM_TYPES), unless it is consumable, whose effects go on the one who consumes it. */
export const transfersToOwner = (item) => TRANSFER_ITEM_TYPES.includes(item?.type) && !item?.system?.consumable;

/**
 * The kinds an effect may be about where it sits: an effect changes only the document it sits on, so on an item it is about that item (its own kind, EFFECT_TYPE_OF_ITEM) or, on an item that passes effects to its owner (TRANSFER_ITEM_TYPES), about the character; on an actor about the character. An effect that sits nowhere yet (a library entry, an effect of the world) may be about any kind: put on a character by an action, an item effect goes on the item the player picks.
 *
 * @param {object} effectDoc the ActiveEffect being edited (read: parent)
 * @returns {string[]} kinds of EFFECT_TARGET_TYPES
 */
function allowedTypes(effectDoc) {
  const parent = effectDoc?.parent;
  // A character effect on an item only where it can pass to the owner, or one already saved as such.
  const character = (type) => type === EFFECT_TARGET_CHARACTER && (TRANSFER_ITEM_TYPES.includes(parent.type) || isCharacterEffect(effectDoc));
  // An effect of a potion is a line for one target (or the toxicity): about that kind and nothing else.
  if (parent?.documentName === "Item" && parent.type === "potion") return [lineEffectType(effectDoc)];
  if (parent?.documentName === "Item") return EFFECT_TARGET_TYPES.filter(type => character(type) || type === EFFECT_TYPE_OF_ITEM[parent.type]);
  if (parent?.documentName === "Actor") return [EFFECT_TARGET_CHARACTER];
  return EFFECT_TARGET_TYPES;
}

/**
 * The first step of the effect picker: what the effect is about (the character or one kind of item, as far as allowedTypes lets it) and, per choice, the stats it can change. The type to start on is the kind of item the effect sits on (unless it transfers to the owner), else the character; on a potion it is the kind of its line's target.
 *
 * @param {object} effectDoc the ActiveEffect being edited
 * @param {{skillNames?: (string|{key: string, name: string})[], localize: (key: string) => string}} context the skills of the list (config/skills.mjs) and the translator
 * @returns {{start: string, types: {type: string, label: string, groups: {label: string, options: [string, string][]}[]}[]}}
 */
export function buildEffectTypes(effectDoc, context) {
  const t = context.localize;
  const character = characterKeyGroups(effectDoc, context);
  const parent = effectDoc?.parent;
  // An effect that transfers to the owner is about the character, whatever item it sits on.
  const own = parent?.documentName === "Item" ? (parent.type === "potion" ? lineEffectType(effectDoc) : EFFECT_TYPE_OF_ITEM[parent.type]) : null;
  const allowed = allowedTypes(effectDoc);
  // The start is always one of the kinds offered: the character for a transferring effect when it may be one, else the item's own kind.
  const start = own && !(effectDoc.transfer && allowed.includes(EFFECT_TARGET_CHARACTER)) ? own : (allowed.includes(EFFECT_TARGET_CHARACTER) ? EFFECT_TARGET_CHARACTER : allowed[0]);
  const types = allowed.map(type => ({
    type,
    label: t(`SCARMARK.EffectPicker.type.${type}`),
    groups: type === EFFECT_TARGET_CHARACTER ? character : [itemStatGroup(type, t)]
  }));
  return { start, types };
}

/**
 * The change rows to keep when the form is saved: all of them, except right after the user picked another type, when the rows whose stat that type does not offer are dropped (a blank row stays).
 *
 * @param {{key?: string}[]} rows the change rows of the form
 * @param {{types: {type: string, groups: {options: [string, string][]}[]}[]}} picker see buildEffectTypes
 * @param {string} type the type now chosen
 * @param {boolean} changed whether the user just picked it
 */
export function rowsForType(rows, picker, type, changed) {
  if (!changed) return rows;
  const offered = new Set(picker.types.find(entry => entry.type === type)?.groups.flatMap(group => group.options.map(([key]) => key)));
  return rows.filter(row => !row.key || offered.has(row.key));
}

/** Short sentence-case names of the static effect keys, for the Changes column of the Effects tab (the picker's own labels carry long explanations). */
const SHORT_KEY_LABELS = {
  "system.mods.meleeAttack": "SCARMARK.EffectShort.meleeAttack",
  "system.mods.meleeDefense": "SCARMARK.EffectShort.meleeDefense",
  "system.mods.missileAttack": "SCARMARK.EffectShort.missileAttack",
  "system.mods.incomingMelee": "SCARMARK.EffectShort.incomingMelee",
  "system.mods.incomingMissile": "SCARMARK.EffectShort.incomingMissile",
  "system.mods.outnumbered": "SCARMARK.EffectShort.outnumbered",
  "system.mods.defense": "SCARMARK.EffectShort.defense",
  "system.mods.impact": "SCARMARK.EffectShort.impact",
  "system.mods.skills.skill": "SCARMARK.EffectShort.skillsSkill",
  "system.mods.skills.combat": "SCARMARK.EffectShort.skillsCombat",
  "system.mods.skills.esoterics": "SCARMARK.EffectShort.skillsEsoterics",
  "system.mods.skills.psionic": "SCARMARK.EffectShort.skillsPsionic",
  "system.mods.injury": "SCARMARK.EffectShort.injury",
  "system.mods.endurance": "SCARMARK.EffectShort.endurance",
  "system.mods.move": "SCARMARK.EffectShort.move",
  "system.mods.condition": "SCARMARK.EffectShort.condition",
  "system.mods.burden": "SCARMARK.EffectShort.burden",
  "system.resources.fatigue": "SCARMARK.EffectShort.fatigue"
};

/** The readable name of a roll modifier ("attribute.dex" -> "Roll: Dexterity Test") or, with the words of a forced outcome as `prefix`, of a forced outcome ("Always succeeds: Dexterity Test"); a scope nobody knows stays as the key it came from. */
function rollKeyLabel(scope, t, skillName, prefix = t("SCARMARK.EffectShort.rollPrefix"), key = `${ROLL_MOD_KEY_PREFIX}${scope}`) {
  const attribute = /^attribute\.(.+)$/.exec(scope)?.[1];
  if (attribute) return `${prefix}: ${t(ATTRIBUTES[attribute]?.label ?? attribute)} ${t("SCARMARK.Test")}`;
  const skill = /^skill\.(.+)$/.exec(scope)?.[1];
  if (skill) return `${prefix}: ${skillName(skill)} ${t("SCARMARK.Test")}`;
  return ROLL_MOD_GROUPS.some(group => group.scopes.includes(scope)) ? `${prefix}: ${t(`SCARMARK.EffectPicker.roll.${scope}`)}` : key;
}

/**
 * The readable name of the stat an effect change targets ("system.mods.meleeDefense" -> "Melee defense"). A key nobody knows stays as it is.
 *
 * @param {string} key the change key
 * @param {(key: string) => string} t the translator
 * @param {(reference: string) => string} [skillName] the shown name of a stored skill key
 */
export function effectKeyLabel(key, t, skillName = reference => reference) {
  if (SHORT_KEY_LABELS[key]) return t(SHORT_KEY_LABELS[key]);
  if (PICK_LABELS[key]) return t(PICK_LABELS[key]);
  const always = ROLL_OUTCOMES.find(outcome => key.startsWith(`${ROLL_OUTCOME_KEY_PREFIX}${outcome}.`));
  if (always) return rollKeyLabel(key.slice(`${ROLL_OUTCOME_KEY_PREFIX}${always}.`.length), t, skillName, t(`SCARMARK.EffectShort.always.${always}`), key);
  if (key.startsWith(ROLL_MOD_KEY_PREFIX)) return rollKeyLabel(key.slice(ROLL_MOD_KEY_PREFIX.length), t, skillName);
  if (key.startsWith(SKILL_MOD_KEY_PREFIX)) return skillName(key.slice(SKILL_MOD_KEY_PREFIX.length));
  if (key.startsWith(ITEM_MOD_KEY_PREFIX)) return statLabel(key.slice(ITEM_MOD_KEY_PREFIX.length), t);
  if (key.startsWith(WOUND_MOD_KEY_PREFIX)) {
    const [cause, stat] = key.slice(WOUND_MOD_KEY_PREFIX.length).split(".");
    if (WOUND_MOD_CAUSES.includes(cause) && WOUND_MOD_STATS.includes(stat)) return woundKeyLabel(cause, stat, t);
  }
  const attribute = /^system\.attributes\.([^.]+)\.base$/.exec(key)?.[1];
  if (attribute && ATTRIBUTES[attribute]) return t(ATTRIBUTES[attribute].label);
  return key;
}

/** The Changes column of one effect: the readable names of its stats, joined by commas. */
export const effectChangesLabel = (effect, t, skillName) => Array.from(effect.changes ?? [], change => effectKeyLabel(change.key, t, skillName)).join(", ");

/**
 * The stats a change row of a change action offers, by what the action is about (config/actions.mjs ACTION_CHANGE_ABOUT): the character's stats (only the stored ones when it rewrites), the two of a skill or an attribute of the player's choice, or the stats of the item kind. And the change types a row offers.
 *
 * @param {string} about the action's `about`
 * @param {boolean} rewrite whether the action rewrites the stored numbers once
 * @param {{skillNames?: (string|{key: string, name: string})[], localize: (key: string) => string}} context
 * @returns {{groups: {label: string, options: [string, string][]}[], types: string[]}}
 */
export function changeStatGroups(about, rewrite, context) {
  const t = context.localize;
  const choice = ACTION_CHANGE_ABOUT[about] ?? ACTION_CHANGE_ABOUT.character;
  const stored = (groups) => (rewrite ? groups.map(group => ({ ...group, options: group.options.filter(([key]) => rewriteTarget(key)) })).filter(group => group.options.length) : groups);
  if (choice.item) return { groups: [itemStatGroup(about, t)], types: SIMPLE_CHANGE_TYPES };
  const types = rewrite ? SIMPLE_CHANGE_TYPES : CHARACTER_CHANGE_TYPES;
  if (choice.pick) return { groups: stored([{ label: t(choice.label), options: Object.keys(PICK_KEYS[choice.pick]).map(key => [key, t(PICK_LABELS[key])]) }]), types };
  const pickGroup = t("SCARMARK.EffectPicker.groupPick");
  return { groups: stored(characterKeyGroups(null, context).filter(group => group.label !== pickGroup)), types };
}
