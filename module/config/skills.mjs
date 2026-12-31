/**
 * The skills of the game, hardcoded (since 1.2.0, D. 2026-11-27): this list replaced the Skills compendium and the "skill" Item type. An actor stores only what is its own (system.skills.<key>: level, faithPoints, notes); everything else comes from here.
 *
 * key: the stable rules key, the one every stored skill reference is compared with (rules/names.mjs slug); never rename one.
 * name: the English original, the rules name a reference may still use ("Close Combat"); the shown name is SCARMARK.SkillName.<key>, the description SCARMARK.SkillDescription.<key> and the notes a new actor starts with SCARMARK.SkillNotes.<key> (lang/).
 * category: a SKILL_CATEGORIES key; esotericKind ("arcane" or "religion") only for "esoterics".
 * attributes: the one attribute of the skill (since 1.5.6, the owner's decision of 2026-12-02; a list so the old skill items with three still read the same way). Its stored value x SKILL_CAP_MULTIPLIER is the most the stored level should be (the sheet marks a level above it), and a change of that attribute by an effect or a penalty moves the ESL by ATTRIBUTE_SKILL_STEP per point (rules/derived.mjs attributeSkillShift); sunsignBonuses: [sunsign, bonus] pairs, the Zodiac Sign bonus to ESL.
 * img: the icon, under systems/scarmark/icons/.
 * fixed: every actor has the skill (at level 0 until it stores more); it is never added or removed. Every skill but the languages and the religions.
 * baseMultiplier: the level is not stored but computed, the stored attribute x this (Vitality, a physical property rather than a skill: no effect on its attribute, no fatigue and no wound moves it, only an effect on the skill itself, e.g. toxicity); the sheet shows such a skill in its header, not in the lists.
 * The order is the order of the Skills tab within each category.
 */
/** Vitality is not learned: its level is the stored STA times this. */
const VITALITY_BASE_MULTIPLIER = 5;

/** The most a stored skill level should be: its stored attribute times this (the owner's decision of 2026-12-02). Equipment, weapon specialization and effects go above it. */
export const SKILL_CAP_MULTIPLIER = 5;

/** ESL a skill gains or loses per point an effect, fatigue, a wound or the load moves its attribute (a manual change of the stored attribute moves no skill). */
export const ATTRIBUTE_SKILL_STEP = 5;

/** The skill a language is. An actor may have any number of them: an entry of system.skills whose key starts with LANGUAGE_KEY_PREFIX (this skill's own key among them), named by its `label`. */
export const LANGUAGE_SKILL = "language-other";
export const LANGUAGE_KEY_PREFIX = "language-";

/** The category of the spells and invocations skills (the SKILL_CATEGORIES key "esoterics"). */
export const ESOTERIC_CATEGORY = "esoterics";

/** The kind of an Esoterics skill that invocations roll against (Faith Points); the other kind is "arcane" (ESOTERIC_KINDS). */
export const ESOTERIC_KIND_RELIGION = "religion";

export const SKILLS = [
  {
    key: "vitality",
    name: "Vitality",
    category: "skill",
    fixed: true,
    baseMultiplier: VITALITY_BASE_MULTIPLIER,
    attributes: ["sta"],
    sunsignBonuses: [["capricornus", 1], ["sagittarius", 1]],
    img: "skills/glass-heart-lorc.svg",
  },
  {
    key: "stealth",
    name: "Stealth",
    category: "skill",
    fixed: true,
    attributes: ["agl"],
    sunsignBonuses: [["cancer", 2], ["leo", 2], ["virgo", 2]],
    img: "skills/cloak-dagger-lorc.svg",
  },
  {
    key: "physician",
    name: "Physician",
    category: "skill",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["scorpius", 2], ["libra", 1], ["virgo", 1]],
    img: "skills/caduceus-delapouite.svg",
  },
  {
    key: "alchemy",
    name: "Alchemy",
    category: "skill",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["libra", 3], ["virgo", 2], ["scorpius", 2]],
    img: "skills/erlenmeyer-lorc.svg",
  },
  {
    key: "animal-handling",
    name: "Animal Handling",
    category: "skill",
    fixed: true,
    attributes: ["pre"],
    sunsignBonuses: [["capricornus", 1], ["aquarius", 1]],
    img: "skills/sitting-dog-delapouite.svg",
  },
  {
    key: "handicraft",
    name: "Handicraft",
    category: "skill",
    fixed: true,
    attributes: ["dex"],
    sunsignBonuses: [],
    img: "skills/anvil-impact-lorc.svg",
  },
  {
    key: "literacy",
    name: "Literacy",
    category: "skill",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [],
    img: "skills/read-skoll.svg",
  },
  {
    key: "language-other",
    name: "Language - Other",
    category: "skill",
    attributes: ["int"],
    sunsignBonuses: [["virgo", 1]],
    img: "skills/chat-bubble-delapouite.svg",
  },
  {
    key: "lockpicking",
    name: "Lockpicking",
    category: "skill",
    fixed: true,
    attributes: ["dex"],
    sunsignBonuses: [["pisces", 1]],
    img: "skills/lock-spy-delapouite.svg",
  },
  {
    key: "pickpocketing",
    name: "Pickpocketing",
    category: "skill",
    fixed: true,
    attributes: ["dex"],
    sunsignBonuses: [["libra", 2], ["virgo", 2], ["leo", 2]],
    img: "skills/juggler-lorc.svg",
  },
  {
    key: "swindle",
    name: "Swindle",
    category: "skill",
    fixed: true,
    attributes: ["pre"],
    sunsignBonuses: [["libra", 2], ["virgo", 2], ["leo", 2]],
    img: "skills/perspective-dice-five-delapouite.svg",
  },
  {
    key: "rhetoric",
    name: "Rhetoric",
    category: "skill",
    fixed: true,
    attributes: ["pre"],
    sunsignBonuses: [["libra", 2], ["leo", 1], ["gemini", 1]],
    img: "skills/talk-skoll.svg",
  },
  {
    key: "close-combat",
    name: "Close Combat",
    category: "combat",
    fixed: true,
    attributes: ["dex"],
    sunsignBonuses: [["taurus", 2], ["aries", 1], ["gemini", 1], ["pisces", 1]],
    img: "skills/sword-brandish.svg",
  },
  {
    key: "dodge",
    name: "Dodge",
    category: "combat",
    fixed: true,
    attributes: ["agl"],
    sunsignBonuses: [["cancer", 1], ["leo", 1], ["virgo", 1]],
    img: "skills/dodging-lorc.svg",
  },
  {
    key: "initiative",
    name: "Initiative",
    category: "combat",
    fixed: true,
    attributes: ["wil"],
    sunsignBonuses: [["aries", 1], ["taurus", 1], ["gemini", 1]],
    img: "skills/conqueror-delapouinte.svg",
  },
  {
    key: "ranged-combat",
    name: "Ranged Combat",
    category: "combat",
    fixed: true,
    attributes: ["per"],
    sunsignBonuses: [["cancer", 1], ["leo", 1], ["gemini", 1]],
    img: "skills/high-shot-lorc.svg",
  },
  {
    key: "unarmed-combat",
    name: "Unarmed Combat",
    category: "combat",
    fixed: true,
    attributes: ["str"],
    sunsignBonuses: [["scorpius", 2], ["sagittarius", 2], ["capricornus", 2], ["aries", 1], ["gemini", 1]],
    img: "skills/punch-lorc.svg",
  },
  {
    key: "arcane-combat",
    name: "Arcane Combat",
    category: "combat",
    fixed: true,
    attributes: ["dex"],
    sunsignBonuses: [["aries", 3], ["aquarius", 2], ["capricornus", 1]],
    img: "magic/bolt-spell-cast-delapouite.svg",
  },
  {
    key: "riding",
    name: "Riding",
    category: "combat",
    fixed: true,
    attributes: ["agl"],
    sunsignBonuses: [["capricornus", 1], ["aquarius", 1]],
    img: "skills/cavalry-delapouinte.svg",
  },
  {
    key: "arcane-perception",
    name: "Arcane: Perception",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/psychic-waves-lorc.svg",
  },
  {
    key: "arcane-influence",
    name: "Arcane: Influence",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/psychic-waves-blue-lorc.svg",
  },
  {
    key: "arcane-alteration",
    name: "Arcane: Alteration",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/magic-palm-lorc.svg",
  },
  {
    key: "arcane-vitality",
    name: "Arcane: Vitality",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/plants-and-animals-DarkZaitzev.svg",
  },
  {
    key: "arcane-warding",
    name: "Arcane: Warding",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/fist-grey-lorc.svg",
  },
  {
    key: "arcane-entropy",
    name: "Arcane: Entropy",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/screaming-lorc.svg",
  },
  {
    key: "arcane-elements",
    name: "Arcane: Elements",
    category: "esoterics",
    esotericKind: "arcane",
    fixed: true,
    attributes: ["int"],
    sunsignBonuses: [["aquarius", 3], ["pisces", 2], ["capricornus", 1]],
    img: "magic/fire-ray-lorc.svg",
  },
  {
    key: "7th-son",
    name: "7th Son",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["virgo", 2], ["sagittarius", 1], ["libra", 1]],
    img: "religion/rub-el-hizb-delapouite.svg",
  },
  {
    key: "alarwa-ugla",
    name: "Alarwa Ugla",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["cancer", 2], ["capricornus", 1], ["scorpius", 1]],
    img: "religion/woman-elf-face-delapouite.svg",
  },
  {
    key: "erminfried",
    name: "Erminfried",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["taurus", 2], ["aries", 1], ["gemini", 1]],
    img: "religion/fire-shield-lorc.svg",
  },
  {
    key: "freethinking",
    name: "Freethinking",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["sagittarius", 2], ["taurus", 1], ["gemini", 1]],
    img: "religion/think-delapouite.svg",
  },
  {
    key: "friedstein",
    name: "Friedstein",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["virgo", 2], ["libra", 1], ["sagittarius", 1]],
    img: "religion/spartan-helmet-delapouite.svg",
  },
  {
    key: "heresy",
    name: "Heresy",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["libra", 2], ["scorpius", 1], ["sagittarius", 1]],
    img: "religion/architect-mask-lorc.svg",
  },
  {
    key: "karnoth",
    name: "Karnoth",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["sagittarius", 2], ["aries", 1], ["scorpius", 1]],
    img: "religion/skull-mask-lorc.svg",
  },
  {
    key: "paganism-ashkara",
    name: "Paganism: Ashkara",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["libra", 2], ["capricornus", 1], ["cancer", 1]],
    img: "religion/bear-head-delapouite.svg",
  },
  {
    key: "paganism-khrom",
    name: "Paganism: Khrom",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["taurus", 2], ["aries", 1], ["gemini", 1]],
    img: "religion/viking-head-delapouite.svg",
  },
  {
    key: "pantheon-chadsseon",
    name: "Pantheon: Chadsseon",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["scorpius", 2], ["pisces", 1], ["cancer", 1]],
    img: "religion/trident-lorc.svg",
  },
  {
    key: "pantheon-gulden",
    name: "Pantheon: Gulden",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["virgo", 2], ["capricornus", 1], ["taurus", 1]],
    img: "religion/anvil-lorc.svg",
  },
  {
    key: "pantheon-hella",
    name: "Pantheon: Hella",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["aquarius", 2], ["capricornus", 1], ["sagittarius", 1]],
    img: "religion/jeweled-chalice-lorc.svg",
  },
  {
    key: "pantheon-hierophant",
    name: "Pantheon: Hierophant",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["cancer", 2], ["leo", 1], ["capricornus", 1]],
    img: "religion/elephant-head-delapouite.svg",
  },
  {
    key: "pantheon-iris",
    name: "Pantheon: Iris",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["leo", 2], ["cancer", 1], ["scorpius", 1]],
    img: "religion/dagger-rose-delapouite.svg",
  },
  {
    key: "pantheon-manzeus",
    name: "Pantheon: Manzeus",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["leo", 2], ["aries", 1], ["capricornus", 1]],
    img: "religion/caesar-delapouite.svg",
  },
  {
    key: "pantheon-tavax",
    name: "Pantheon: Tavax",
    category: "esoterics",
    esotericKind: "religion",
    attributes: ["spi"],
    sunsignBonuses: [["scorpius", 2], ["libra", 1], ["leo", 1]],
    img: "religion/lynx-head-delapouite.svg",
  },
];

/** The skills by key. */
export const SKILL_BY_KEY = new Map(SKILLS.map(skill => [skill.key, skill]));

/** Skills that are gone and the skills that took their place: an old skill item of that key gives its level to each of them when an actor is migrated (rules/skills.mjs skillsFromItems). "Arcane" was split into the Arcane schools. */
export const REPLACED_SKILLS = {
  arcane: ["arcane-alteration", "arcane-entropy", "arcane-influence", "arcane-perception", "arcane-vitality", "arcane-warding", "arcane-elements"]
};

/** Where the skill icons are. */
export const SKILL_ICON_PATH = "systems/scarmark/icons/";
