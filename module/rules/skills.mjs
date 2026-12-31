/**
 * The skills of an actor since the hardcoded list (config/skills.mjs SKILLS): an actor stores only its own values (system.skills.<key>: level, faithPoints, notes) and the rest comes from the list.
 * skillRecords builds the skills the rest of the code reads; they have the shape the old skill items had (name, type "skill", system.category, system.esl ...), so a rule that read a skill item reads a record the same way. skillsFromItems is the migration of the old skill items.
 */
import { SKILLS, SKILL_BY_KEY, REPLACED_SKILLS, SKILL_ICON_PATH, LEGACY_SKILL_CATEGORIES, LANGUAGE_SKILL, LANGUAGE_KEY_PREFIX, ESOTERIC_CATEGORY, ESOTERIC_KIND_RELIGION } from "../config/index.mjs";
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { keyOf, slug } from "./names.mjs";
import { skillBase, skillCapOf, standaloneEslOf } from "./derived.mjs";

/** Whether a skill (a record as skillRecords builds it, or an old skill item) is a religion: an Esoterics skill of the kind Religion, the one an invocation rolls against and that has Faith Points. */
export const isReligionSkill = (skill) => skill?.system?.category === ESOTERIC_CATEGORY && skill.system.esotericKind === ESOTERIC_KIND_RELIGION;

/** What an actor stores for one skill it has: the level, the Faith Points (a religion), its own notes and, for a language, its name (`label`). */
export const ownSkillOf = ({ level = 0, faithPoints = 0, notes = "", label = "" } = {}) => ({ level, faithPoints, notes, ...(label && { label }) });

/**
 * The skills of an actor in the order of the list: one record per stored skill of the list and per fixed one, then its languages in the order they are stored (a stored key the list does not know is skipped).
 * A record answers to its key, its shown name and its English name (rules/names.mjs refersTo; every language answers to the language skill); its `id` is the stored key. The Skill Base is taken from the attributes given: the stored bases (prepareBaseData), as the skill items had it.
 *
 * @param {Object<string, {level: number, faithPoints: number, notes: string, label?: string}>} stored system.skills
 * @param {object} attributes system.attributes
 * @param {(key: string) => string} name the shown name of a skill key
 * @returns {object[]}
 */
export function skillRecords(stored, attributes, name) {
  const listed = SKILLS.filter(def => def.key !== LANGUAGE_SKILL && (def.fixed || stored?.[def.key]))
    .map(def => recordOf(def, def.key, ownSkillOf(stored?.[def.key]), attributes, name(def.key)));
  const language = SKILL_BY_KEY.get(LANGUAGE_SKILL);
  const languages = Object.keys(stored ?? {}).filter(key => key.startsWith(LANGUAGE_KEY_PREFIX)).map(key => {
    const own = ownSkillOf(stored[key]);
    return { ...recordOf(language, key, own, attributes, own.label || name(LANGUAGE_SKILL)), language: true };
  });
  return [...listed, ...languages];
}

/** One record: the skill `def` as the actor has it under the stored key `id`. */
function recordOf(def, id, own, attributes, shownName) {
  const [attribute1, attribute2, attribute3] = def.attributes;
  const sb = skillBase(attributes, def.attributes);
  // A computed skill (Vitality) has no stored level of its own, and no cap.
  const level = def.baseMultiplier ? sb * def.baseMultiplier : own.level;
  const cap = def.baseMultiplier ? null : skillCapOf(sb);
  return {
    id,
    key: id,
    type: "skill",
    listed: true,
    fixed: !!def.fixed,
    derived: !!def.baseMultiplier,
    name: shownName,
    rulesName: def.name,
    img: `${SKILL_ICON_PATH}${def.img}`,
    flags: { [SYSTEM_ID]: { [FLAGS.itemKey]: def.key } },
    system: {
      category: def.category,
      esotericKind: def.esotericKind ?? "",
      attribute1, attribute2, attribute3,
      sunsignBonuses: def.sunsignBonuses.map(([sunsign, bonus]) => ({ sunsign, bonus })),
      ...own,
      level,
      sb,
      cap,
      overCap: cap !== null && (level ?? 0) > cap,
      esl: standaloneEslOf(level)
    }
  };
}

/**
 * The skills of an actor as lookups and sheets see them: the records of the list, then the old skill items. A fixed record the actor stores nothing for gives way to an old item of the same skill; a computed one (Vitality) never does, its level is not what anybody typed.
 *
 * @param {object[]} records system.skillList
 * @param {object[]} items the old skill items
 * @param {Object<string, object>} [stored] system.skills
 */
export const listedAndOld = (records, items, stored) => {
  const old = new Set(items.map(keyOf));
  return [...records.filter(record => record.derived || !record.fixed || stored?.[record.key] || !old.has(record.key)), ...items];
};

/** The keys of the list an old skill item stands for: its own key (or the one a localized name of the list gives), else the skills that replaced it (`replaced` true); no keys for a skill the list does not have. */
function listedKeysOf(item, keyByName) {
  const forms = [keyOf(item), slug(item.name)].map(form => keyByName.get(form) ?? form);
  const own = forms.find(key => SKILL_BY_KEY.has(key));
  if (own) return { keys: [own], replaced: false };
  const gone = forms.find(key => REPLACED_SKILLS[key]);
  return { keys: gone ? REPLACED_SKILLS[gone] : [], replaced: !!gone };
}

/** Whether the item says something else than the list does about the skill (its attributes, sunsign bonuses or category): the migration reports it, the list wins. */
function differsFromList(item, key) {
  const def = SKILL_BY_KEY.get(key);
  const system = item.system ?? {};
  const category = LEGACY_SKILL_CATEGORIES[system.category] ?? system.category;
  const bonuses = (system.sunsignBonuses ?? []).map(entry => `${entry.sunsign}:${entry.bonus}`).sort().join();
  return [system.attribute1, system.attribute2, system.attribute3].filter(Boolean).join() !== def.attributes.join()
    || bonuses !== def.sunsignBonuses.map(([sunsign, bonus]) => `${sunsign}:${bonus}`).sort().join()
    || category !== def.category;
}

/**
 * The migration of an actor's old skill items to the list. A skill item the list knows (by its key, its English original or a name the list gives it in some language) becomes a stored skill; one the list replaced (Arcane) gives its level to every skill that replaced it, unless the actor has that one already. Two items of one skill keep the higher level. An item the list does not know, or one with Active Effects of its own, stays as it is (unknown).
 *
 * @param {object[]} items the actor's items (documents or source data); only type "skill" is read
 * @param {Object<string, {level: number, faithPoints: number, notes: string}>} [stored] what the actor already stores (system.skills): it is kept
 * @param {Map<string, string>} [keyByName] slug of a localized name -> skill key (the names of the lang files; an item without its English original is found by these)
 * @returns {{skills: Object<string, {level: number, faithPoints: number, notes: string}>, moved: {item: object, id: string, name: string, keys: string[], differs: boolean}[], unknown: {item: object, id: string, name: string}[]}}
 *   skills: the new system.skills (the stored ones and the migrated ones); moved: the items that became stored skills (delete them); unknown: the items left
 */
export function skillsFromItems(items, stored = {}, keyByName = new Map()) {
  const skills = Object.fromEntries(Object.entries(stored ?? {}).map(([key, own]) => [key, ownSkillOf(own)]));
  const kept = new Set(Object.keys(skills));
  const moved = [];
  const unknown = [];
  const skillItems = [...items].filter(item => item.type === "skill");
  const take = (key, item) => {
    if (kept.has(key)) return;
    const own = ownSkillOf({ level: item.system?.level ?? 0, faithPoints: item.system?.faithPoints ?? 0, notes: item.system?.notes ?? "" });
    const was = skills[key];
    if (!was || own.level > was.level) skills[key] = { ...own, notes: own.notes || was?.notes || "" };
  };
  // An item with Active Effects of its own stays as it is too: deleting it would take its effects away.
  const hasEffects = (item) => (item.effects?.length ?? item.effects?.size ?? 0) > 0;
  const listed = skillItems.map(item => (hasEffects(item) ? { item, keys: [], replaced: false } : { item, ...listedKeysOf(item, keyByName) }));
  // The skills of their own first, so a replaced one (Arcane) only fills the skills the actor has no item of.
  for (const { item, keys } of listed.filter(entry => entry.keys.length && !entry.replaced)) take(keys[0], item);
  const own = new Set(Object.keys(skills));
  for (const { item, keys } of listed.filter(entry => entry.replaced)) keys.filter(key => !own.has(key)).forEach(key => take(key, item));
  for (const { item, keys, replaced } of listed) {
    if (!keys.length) unknown.push({ item, id: item._id ?? item.id, name: item.name });
    else moved.push({ item, id: item._id ?? item.id, name: item.name, keys, differs: !replaced && differsFromList(item, keys[0]) });
  }
  return { skills, moved, unknown };
}
