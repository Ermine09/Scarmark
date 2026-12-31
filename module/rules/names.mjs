/**
 * How the rules know an item, whatever it is called. An item has a stable KEY (flags.scarmark.key); without one the key is made from its English original (kept by the Czech translation macro, flags.world.smCsOriginal) or from its name, so an item nobody has keyed works as before.
 * A reference stored elsewhere (an effect change on a skill, the test of an action, the religion of an invocation) names the key, or still a name: both are compared as slugs.
 */
import { ARMOR_PIERCING_NAMES, POLEARM_NOTES, RAPID_FIRE, AMMO_NAMES, QUIVER_NAMES } from "../config/index.mjs";
import { SYSTEM_ID, FLAGS } from "../constants.mjs";

/** Lower case without accents ("Štěstěna" -> "stestena"): the base of keys and of searches. */
/** The lower-case, single-spaced form of a name with every Unicode dash folded to "-", for matching two names that may differ only in case, spacing or dash kind (the one name key of the system: compendium entries, library sync, effect names). */
export const nameKey = (name) => String(name ?? "").toLowerCase().replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();

export const foldAccents = (value) => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A name or reference in the form keys have: lower case, no accents, words joined by "-" ("Close Combat" -> "close-combat"). */
export const slug = (value) => foldAccents(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const systemFlag = (item, key) => item?.flags?.[SYSTEM_ID]?.[key];

/** The English original of a renamed item (or compendium index entry) or of a skill of the list (rules/skills.mjs), otherwise its own name. */
export const rulesName = (item) => item.rulesName ?? item.flags?.world?.smCsOriginal?.find(entry => entry.path === "name")?.text ?? item.name;

/** The key of an item: the stored one, else the one made from its English original or name. */
export const keyOf = (item) => slug(systemFlag(item, FLAGS.itemKey) || rulesName(item));

/** Everything an item answers to, without two of the same slug: its name, its English original and its key; a language of the skill list also its own stored key (its key is that of Language - Other, which every language answers to). */
export const itemNames = (item) => {
  const seen = new Set();
  return [item.name, rulesName(item), keyOf(item), item.language && item.key].filter(name => {
    const form = slug(name);
    return form && !seen.has(form) && seen.add(form);
  });
};

/** Does this reference (a key or a name) mean this item? */
export const refersTo = (item, reference) => {
  const wanted = slug(reference);
  return !!wanted && itemNames(item).some(name => slug(name) === wanted);
};

/** Whether a weapon or missile is armor-piercing: what the item says, else what its name says. */
export const isArmorPiercing = (item) => systemFlag(item, FLAGS.armorPiercing) ?? [item.name, rulesName(item)].some(name => ARMOR_PIERCING_NAMES.test(name));

const kindByName = (item, patterns) => [item.name, rulesName(item)].map(foldAccents).flatMap(name => ["arrow", "bolt"].filter(kind => patterns[kind].test(name)))[0] ?? null;

/** "arrow" or "bolt" for a missile that goes into a quiver or a bolt case, else null. */
export const ammoKind = (item) => (item?.type !== "missile" || AMMO_NAMES.neither.test(foldAccents(item.name)) ? null : kindByName(item, AMMO_NAMES));

/** The ammunition a container is made for (a quiver: "arrow", a bolt case: "bolt"), null for any other container. */
export const ammoHeldBy = (box) => (box?.type !== "container" ? null : systemFlag(box, FLAGS.holds) ?? kindByName(box, QUIVER_NAMES));

/** Whether a missile weapon is a bow, the one weapon of Rapid fire (by its stable key, whatever its name: a crossbow is not). */
export const isBow = (item) => RAPID_FIRE.bow.test(keyOf(item)) && !RAPID_FIRE.notBow.test(keyOf(item));

/** Whether a weapon is a polearm: what the item says, else what its note says. */
export const isPolearm = (item) => systemFlag(item, FLAGS.polearm) ?? POLEARM_NOTES.test(item.system?.notes ?? "");

/** Whether a weapon has a hook (an axe head may count): only what the item says; a polearm has none by itself. */
export const hasHook = (item) => systemFlag(item, FLAGS.hook) === true;
