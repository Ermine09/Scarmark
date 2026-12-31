/**
 * View models of the actor sheet's Profile, Skills and Gear tabs: attribute rows, skill groups, inventory lists and container blocks. Pure: no Foundry globals; items are read as plain data and the text comes in as a parameter.
 */
import { ATTRIBUTES, LANGUAGE_KEY_PREFIX, GENDERS, PERCENT, ESOTERIC_CATEGORY } from "../config/index.mjs";
import { containerLoad, canBeStored, descendantsOf, containerTree, gearIsCarried, averageDurability, keyOf, conditionPctOf, isReligionSkill } from "../rules/index.mjs";
import { durabilityText } from "./format.mjs";

/**
 * The skill categories in display order (the keys are those of SCARMARK.skillCategories); `tab` names the sheet tab of a category that is not on the Skills tab. Labels stay written out: tests/lang.test.mjs finds the lang keys by their literal text.
 */
export const SKILL_TABS = [
  { key: "skill", label: "SCARMARK.Skill.categorySkill", fullLabel: "SCARMARK.Skills.categorySkill", noAdd: true },
  { key: "combat", label: "SCARMARK.Skill.categoryCombat", fullLabel: "SCARMARK.Skills.categoryCombat", tab: "combat", noAdd: true },
  { key: ESOTERIC_CATEGORY, label: "SCARMARK.Skill.categoryEsoterics", fullLabel: "SCARMARK.Skills.categoryEsoterics", tab: "esoterics" }
];

/**
 * The blocks of the Skills tab: the general skills, and the languages in a block of their own after them, whose Add makes a new language. An old skill item of a language goes with the languages.
 *
 * @param {{key: string, skills: object[]}[]} blocks the groups of the Skills tab
 */
export function languageSplit(blocks) {
  const isLanguage = (skill) => keyOf(skill).startsWith(LANGUAGE_KEY_PREFIX);
  return blocks.flatMap(block => (block.key !== "skill" ? [block] : [
    { ...block, skills: block.skills.filter(skill => !isLanguage(skill)) },
    { ...block, fullLabel: "SCARMARK.Skills.languages", noAdd: false, addAction: "addLanguage", skills: block.skills.filter(isLanguage) }
  ]));
}

/**
 * The line of a computed skill in the sheet header: what it is rolled against, its full value and the share of it that is left.
 *
 * @param {object[]} skills the actor's skills
 * @returns {{id: string, name: string, esl: number, level: number, pct: number, barPct: number}|null}
 */
export function headerSkill(skills) {
  const skill = skills.find(entry => entry.derived);
  if (!skill) return null;
  const { esl, level } = skill.system;
  const pct = level > 0 ? conditionPctOf(esl / level) : 0;
  return { id: skill.id, name: skill.name, esl, level, pct, barPct: conditionBarPct(pct) };
}

/**
 * The Esoterics skill group split for the two places of the Esoterics tab: sorcery (every skill that is not a religion: the fixed Arcane ones, so no Add) under a "Name" column, and faith (the religions, with Add; their Faith Points are in the statistics block).
 *
 * @param {{skills: object[]}|undefined} group the Esoterics group of skillGroups
 */
export function esotericSplit(group) {
  if (!group) return { sorcery: null, faith: null };
  return {
    sorcery: { ...group, fullLabel: "SCARMARK.Combat.name", noAdd: true, skills: group.skills.filter(skill => !isReligionSkill(skill)) },
    faith: { ...group, fullLabel: "SCARMARK.Skill.kindReligion", skills: group.skills.filter(isReligionSkill) }
  };
}

/**
 * The attribute grid: the displayed attributes in their two rows.
 *
 * @param {string[]} keys the attribute keys the actor type shows
 * @param {object} system the prepared system data (effective values)
 * @param {object} source the stored system data (editable inputs show the stored base, never the one an Active Effect raised)
 * @returns {{1: object[], 2: object[]}}
 */
export function attributeRows(keys, system, source) {
  const rows = { 1: [], 2: [] };
  for (const key of keys) {
    const cfg = ATTRIBUTES[key];
    rows[cfg.row].push({
      key,
      label: cfg.label,
      base: source.attributes?.[key]?.base ?? system.attributes[key].base,
      effective: system.attributes[key].effective
    });
  }
  return rows;
}

/** The skill categories of a sheet, each with the skills in it (helpers/skills.mjs skillsOf: the skills of the list, then old skill items); `show` hides single skills (a creature hides the Religion skills). */
export function skillGroups(categories, skills, show = () => true) {
  // A computed skill (Vitality) is shown in the header of the sheet, not in the lists.
  return categories.map(cat => ({ ...cat, skills: skills.filter(s => s.system.category === cat.key && !s.derived && show(s)) }));
}

/** The categories of the inventory in display order: the sections of the Gear tab and the groups of what a container holds. `list` is the context key of the Gear tab section. */
const INVENTORY_CATEGORIES = [
  { id: "gear", list: "gearItems", label: "SCARMARK.Gear.categoryGear" },
  { id: "consumables", list: "consumableItems", label: "SCARMARK.Gear.categoryConsumables" },
  { id: "weapon", list: "weaponItems", label: "SCARMARK.Gear.categoryWeapons" },
  { id: "missile", list: "missileItems", label: "SCARMARK.Gear.categoryMissiles" },
  { id: "armor", list: "armorItems", label: "SCARMARK.Gear.categoryArmor" },
  { id: "runes", list: "runeItems", label: "SCARMARK.Gear.categoryRunes" },
  { id: "formula", list: "formulaItems", label: "SCARMARK.Gear.categoryFormulas" }
];

/** The category of an item: its type, except that a potion and gear marked Consumable are listed as consumables (a rune too), and other rune-flagged gear as runes. */
function categoryOf(item) {
  if (item.type === "potion") return "consumables";
  if (item.type !== "gear") return item.type;
  if (item.system.consumable) return "consumables";
  return item.system.rune ? "runes" : "gear";
}

const ofCategory = (items, id) => items.filter(item => categoryOf(item) === id);

/** The items split by category, in category order; a category with nothing is left out. */
const categoryGroups = (items) => INVENTORY_CATEGORIES
  .map(({ id, label }) => ({ label, items: ofCategory(items, id) }))
  .filter(group => group.items.length);

/**
 * The flat inventory lists, one per category: only top-level items (not those stored in a container, which appear nested under the Containers tab); and `sectionWeight`, the weight of each list by its key (the header of its section on the Gear tab).
 */
export function inventoryLists(items) {
  const topLevel = items.filter(i => !i.system.container);
  const lists = Object.fromEntries(INVENTORY_CATEGORIES.map(({ id, list }) => [list, ofCategory(topLevel, id)]));
  const sectionWeight = Object.fromEntries(Object.entries(lists).map(([list, entries]) => [list, entries.reduce((sum, item) => sum + (Number(item.system.totalWeight) || 0), 0)]));
  return { ...lists, sectionWeight };
}

/** Armor DUR column: the durability averaged over the locations over the original ("5/10"; "5/-" when the original is not set), by item id. `current` and `original` feed the cell of the Gear tab. */
export function armorDurability(armorItems, hint) {
  return Object.fromEntries(armorItems.map(item => [item.id, { text: durabilityText(averageDurability(item.system), item.system.originalQuality), current: averageDurability(item.system), original: item.system.originalQuality > 0 ? item.system.originalQuality : "-", title: hint }]));
}

/** The container items of an actor with what is stored in each and how full it is (the Containers tab). */
export function containerBlocks(items) {
  // A container counts as carried only when every container above it is carried too.
  const carried = gearIsCarried(id => items.find(i => i.id === id));
  const directIn = (id) => items.filter(i => i.system.container === id);
  // What counts against the capacity is everything inside, the contents of a container in it too.
  const loadOf = (box) => containerLoad(descendantsOf(items, box.id), box.system.maxCapacity);
  const stored = (box) => directIn(box.id).filter(i => i.type !== "container");
  const blockOf = (box) => {
    const { contentWeight, overCapacity } = loadOf(box);
    const contents = stored(box);
    return { id: box.id, name: box.name, img: box.img, quantity: box.system.quantity, carried: carried(box), maxCapacity: box.system.maxCapacity, contentWeight, overCapacity, contents, groups: categoryGroups(contents) };
  };
  // The blocks follow containerTree (the order of the store dialog too): a top-level container starts a block, the ones stored in it (depth 1 and deeper) end it.
  const tops = [];
  for (const { box, depth } of containerTree(items)) {
    if (!depth) tops.push({ ...blockOf(box), nested: [], canBeStored: canBeStored(items, box.id) });
    else tops.at(-1).nested.push({ ...blockOf(box), depth });
  }
  return tops.map(block => ({ ...block, isEmpty: !block.contents.length && !block.nested.length }));
}

/**
 * The width of the Condition bar in the sheet header: the Condition percentage held to 0-100 (the percentage itself can be above 100 or, with a broken value, not a number).
 *
 * @param {number} pct system.condition.pct
 * @returns {number}
 */
export function conditionBarPct(pct) {
  return Math.min(PERCENT, Math.max(0, Number(pct) || 0));
}

/** The Personality roll-down of a character: its personalities with the lang key of the form that goes with the character's gender (config/vocab.mjs GENDERS), the plain one when none is chosen. */
export const personalityChoices = (personalities, gender) => Object.keys(personalities).map(key => ({ key, label: GENDERS.includes(gender) ? `SCARMARK.PersonalityOf.${gender}.${key}` : personalities[key] }));

/** The Gender roll-down of a character (after the blank one): the genders with their lang keys. */
export const genderChoices = () => GENDERS.map(key => ({ key, label: `SCARMARK.Gender.${key}` }));
