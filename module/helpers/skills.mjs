/**
 * The skills of an actor and of the game (config/skills.mjs SKILLS): their shown names, the list the pickers offer, finding one skill of an actor and writing it.
 * An actor's skills are the records of its stored skills (system.skillList, rules/skills.mjs skillRecords) and its old skill items the list does not know (left by the migration, foundry/skill-migration.mjs); both are read the same way, only writing them differs (updateSkill).
 */
import { SKILLS, SKILL_BY_KEY, BASE_SKILLS, LANGUAGE_KEY_PREFIX, ATTRIBUTES } from "../config/index.mjs";
import { ownSkillOf, slug, listedAndOld, keyOf, refersTo, parseActionTest } from "../rules/index.mjs";
import { warn } from "./notify.mjs";
import { compareNames } from "./packs.mjs";
import { unset } from "./forced-deletion.mjs";

/** The lang keys of a skill of the list, before its key: the shown name, the description and the notes a new actor starts with. */
const TEXTS = { name: "SCARMARK.SkillName.", description: "SCARMARK.SkillDescription.", notes: "SCARMARK.SkillNotes." };

/** A text of the lang files, or `fallback` where there is none (Node tests, a key with no text). */
const text = (key, fallback) => (globalThis.game?.i18n?.has?.(key) ? game.i18n.localize(key) : fallback);

/** The shown name of a skill of the list: its name in the user's language, else its English name. */
export const skillName = (key) => text(`${TEXTS.name}${key}`, SKILL_BY_KEY.get(key)?.name ?? key);

/** The description of a skill of the list (HTML), "" when it has none. */
export const skillDescription = (key) => text(`${TEXTS.description}${key}`, "");

/** The skills of the list to choose from (the pickers of tests and effects): the stored key and the shown name, by name. */
export const listSkills = () => SKILLS.map(skill => ({ key: skill.key, name: skillName(skill.key) })).sort(compareNames);

/** The shown name of a stored skill reference (a key or a name): the skill of the list it means, else the reference itself. */
export const skillLabel = (reference) => {
  const wanted = slug(reference);
  const skill = SKILLS.find(entry => entry.key === wanted || slug(entry.name) === wanted || slug(skillName(entry.key)) === wanted);
  return skill ? skillName(skill.key) : reference;
};

/** The shown name of the skill or attribute a test reference names ("skill:Swords", "attribute:dex"); "" for a reference that is none. */
export const actionTestName = (value) => {
  const test = parseActionTest(value);
  if (!test) return "";
  return test.type === "skill" ? skillLabel(test.name) : game.i18n.localize(ATTRIBUTES[test.name]?.label ?? test.name);
};

/** What a new actor stores for the skills of the list given: level 0 and the starting notes of each, in the user's language. */
const newSkills = (keys) => Object.fromEntries(keys.filter(key => SKILL_BY_KEY.has(key)).map(key => [key, ownSkillOf({ notes: text(`${TEXTS.notes}${key}`, "") })]));

/** What a new actor of this type stores: its base skills (config/actors.mjs BASE_SKILLS). */
export const baseSkillsOf = (actorType) => newSkills(BASE_SKILLS[actorType] ?? []);

/** Every skill of an actor: the skills of the list it has (in list order), then its old skill items the list does not know. */
export const skillsOf = (actor) => listedAndOld(actor?.system?.skillList ?? [], actor?.items?.filter(item => item.type === "skill") ?? [], actor?.system?.skills);

/** One skill of an actor by its id: the key of a skill of the list, the id of an old skill item. */
export const actorSkill = (actor, id) => skillsOf(actor).find(skill => skill.id === id);

/** Write fields of one skill of an actor (`changes` by field name: level, faithPoints, notes): a skill of the list into the actor's system.skills, an old item into the item. */
export function updateSkill(actor, skill, changes) {
  if (!skill.listed) return skill.update(Object.fromEntries(Object.entries(changes).map(([field, value]) => [`system.${field}`, value])));
  // The whole entry: a fixed skill has none before its first change.
  return actor.update({ [`system.skills.${skill.key}`]: ownSkillOf({ ...actor.system.skills?.[skill.key], ...changes }) });
}

/** Give an actor skills of the list (keys it does not have yet are added at level 0). */
export const addSkills = (actor, keys) => actor.update({ system: { skills: newSkills(keys.filter(key => !actor.system.skills?.[key])) } });

/** Give an actor one more language, at level 0. */
export const addLanguage = (actor, label) => actor.update({ [`system.skills.${LANGUAGE_KEY_PREFIX}${foundry.utils.randomID()}`]: { level: 0, faithPoints: 0, notes: "", label } });

/** Take a skill away from an actor: a skill of the list leaves system.skills, an old item is deleted. Only a GM may (a skill is part of the character, as rules/loot.mjs isProtectedItem says of the old items). */
export function removeSkill(actor, skill) {
  if (!game.user.isGM) return warn("SCARMARK.Inventory.protected");
  if (!skill.listed) return skill.delete();
  return actor.update(unset(`system.skills.${skill.key}`));
}

/**
 * The actor's skill a name or key means (a skill of the list or an old skill item, helpers/skills.mjs): its own name first, then its key, then its English original (rules/names.mjs).
 * @param {Actor} actor
 * @param {string} name  a skill name or key
 * @returns {object|undefined}
 */
export function findSkillByName(actor, name) {
  const wanted = String(name).toLowerCase();
  const skills = skillsOf(actor);
  return skills.find(i => i.name.toLowerCase() === wanted) ?? skills.find(i => keyOf(i) === slug(name)) ?? skills.find(i => refersTo(i, name));
}
