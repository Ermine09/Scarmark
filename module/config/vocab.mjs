/** Choice lists and vocabularies (keys to lang strings). Pure data. */

/** Personality (player characters only; replaces the old Morality attribute). */
export const PERSONALITIES = {
  lawAbiding: "SCARMARK.Personality.lawAbiding",
  practical: "SCARMARK.Personality.practical",
  opportunistic: "SCARMARK.Personality.opportunistic",
  corruptible: "SCARMARK.Personality.corruptible",
  vicious: "SCARMARK.Personality.vicious"
};

/** The genders a character or an NPC can be (their stored `gender`), in the order of the roll-down after the blank one (not chosen). Lang keys SCARMARK.Gender.<gender>. The Personality roll-down follows it: SCARMARK.PersonalityOf.<gender>.<personality>; with no gender chosen SCARMARK.Personality.<personality> (in Czech the form that goes with "povaha"). */
export const GENDERS = ["female", "male"];

/** The gender that takes the female form of a text or a name (the other genders, and none, take the male form). */
export const FEMALE_GENDER = "female";

/** The interface languages whose texts can have a male and a female form: only in them the sheet offers the two-forms box of a text (an action message). */
export const GENDERED_LANGUAGES = ["cs"];

/** What divides the two forms of a text: the male form before it, the female form after it ("{character} upadl|{character} upadla"). A character or an NPC with no gender chosen, and every actor that has none (creature, animal), gets the male form. */
export const GENDER_FORMS_SEPARATOR = "|";

/** Zodiac signs use the Latin names (the data key stays `sunsign`). */
export const SUNSIGNS = {
  capricornus: "SCARMARK.Sunsign.capricornus",
  aquarius: "SCARMARK.Sunsign.aquarius",
  pisces: "SCARMARK.Sunsign.pisces",
  aries: "SCARMARK.Sunsign.aries",
  taurus: "SCARMARK.Sunsign.taurus",
  gemini: "SCARMARK.Sunsign.gemini",
  cancer: "SCARMARK.Sunsign.cancer",
  leo: "SCARMARK.Sunsign.leo",
  virgo: "SCARMARK.Sunsign.virgo",
  libra: "SCARMARK.Sunsign.libra",
  scorpius: "SCARMARK.Sunsign.scorpius",
  sagittarius: "SCARMARK.Sunsign.sagittarius"
};

/**
 * Months, in calendar order. Each month maps 1:1 to a Sunsign (simplified, no split date ranges) so picking a Month auto-derives the Sunsign.
 */
export const MONTHS = {
  jan: { label: "SCARMARK.Month.jan", sunsign: "capricornus" },
  feb: { label: "SCARMARK.Month.feb", sunsign: "aquarius" },
  mar: { label: "SCARMARK.Month.mar", sunsign: "pisces" },
  apr: { label: "SCARMARK.Month.apr", sunsign: "aries" },
  may: { label: "SCARMARK.Month.may", sunsign: "taurus" },
  jun: { label: "SCARMARK.Month.jun", sunsign: "gemini" },
  jul: { label: "SCARMARK.Month.jul", sunsign: "cancer" },
  aug: { label: "SCARMARK.Month.aug", sunsign: "leo" },
  sep: { label: "SCARMARK.Month.sep", sunsign: "virgo" },
  oct: { label: "SCARMARK.Month.oct", sunsign: "libra" },
  nov: { label: "SCARMARK.Month.nov", sunsign: "scorpius" },
  dec: { label: "SCARMARK.Month.dec", sunsign: "sagittarius" }
};

/** Trait categories (a trait is physical or psyche). Macros may read it as SCARMARK.traitCategories. */
export const TRAIT_CATEGORIES = {
  physical: "SCARMARK.Trait.physical",
  psyche: "SCARMARK.Trait.psyche"
};

/**
 * Skill categories of the skill list (config/skills.mjs), in display order. Psionic talents are a separate item type with their own mod bucket (system.mods.skills.psionic) and are not a skill category.
 */
export const SKILL_CATEGORIES = ["skill", "combat", "esoterics"];

/** The kinds of an Esoterics skill: spells roll against an "arcane" skill, invocations against a "religion" skill (Faith Points). */
export const ESOTERIC_KINDS = ["arcane", "religion"];

/**
 * Pre-1.0.51 category keys, folded into the current ones. Old skill items are converted when they load (data/migrations.mjs) and an old Active Effect on a legacy mods.skills key keeps working (rules/derived.mjs skillCategoryMod).
 */
export const LEGACY_SKILL_CATEGORIES = { physical: "skill", communication: "skill", craft: "skill", religion: "esoterics", magic: "esoterics" };

/**
 * Damage aspects (B/E/P/F) - the system-wide vocabulary shared by weapons, missiles, and armor protection. Squeeze/Tear are NOT aspects; they resolve as Blunt/Edge on the creature-attack side.
 */
export const DAMAGE_ASPECTS = {
  blunt: "SCARMARK.Aspect.blunt",
  edged: "SCARMARK.Aspect.edged",
  piercing: "SCARMARK.Aspect.piercing",
  fire: "SCARMARK.Aspect.fire"
};

/** What an injury can come from: the damage aspects of a weapon, and poison and disease (which no weapon, armor or mannequin knows). The injury item stores one of these as its `aspect`, and the wound filters of actions and potions use them. */
export const INJURY_CAUSES = {
  blunt: "SCARMARK.InjuryCause.blunt",
  edged: "SCARMARK.InjuryCause.edged",
  piercing: "SCARMARK.InjuryCause.piercing",
  fire: "SCARMARK.InjuryCause.fire",
  poison: "SCARMARK.InjuryCause.poison",
  disease: "SCARMARK.InjuryCause.disease"
};

/** How an injury heals (the field `healMode` of an injury): "" = by days, the Wound Level following them (rules/healing.mjs); "effect" = it goes when the effect on it runs out (an affliction with its own time, flag removeItemOnExpiry); "special" = only what its `healCondition` says (an antidote, a master healer), the GM takes it off. Only "" counts days. */
export const HEAL_MODES = {
  "": "SCARMARK.Injury.healMode.days",
  effect: "SCARMARK.Injury.healMode.effect",
  special: "SCARMARK.Injury.healMode.special"
};

/** Combat skills a weapon/missile can roll against. */
export const COMBAT_SKILLS = {
  close: "SCARMARK.CombatSkill.close",
  ranged: "SCARMARK.CombatSkill.ranged",
  unarmed: "SCARMARK.CombatSkill.unarmed",
  arcane: "SCARMARK.CombatSkill.arcane"
};

/** The English names of the combat skills (config/skills.mjs; the labels above follow the user's language). */
export const COMBAT_SKILL_NAMES = {
  close: "Close Combat",
  ranged: "Ranged Combat",
  unarmed: "Unarmed Combat",
  arcane: "Arcane Combat"
};

/** The letter each damage aspect is written with (combat tables, the combat helper), in the order Blunt, Edged, Piercing, Fire. */
export const ASPECT_LETTERS = { blunt: "B", edged: "E", piercing: "P", fire: "F" };

/** Melee weapons roll against Close or Unarmed Combat. Contract only (macros read it as SCARMARK.weaponSkills): the schema does not use it (a weapon accepts all COMBAT_SKILLS); a test keeps it a subset of COMBAT_SKILLS. */
export const WEAPON_SKILLS = {
  close: COMBAT_SKILLS.close,
  unarmed: COMBAT_SKILLS.unarmed
};

/** Missile velocity class (Low- vs High-Velocity Missiles). */
export const MISSILE_VELOCITIES = {
  low: "SCARMARK.Missile.velocityLow",
  high: "SCARMARK.Missile.velocityHigh"
};

/** Prefix of the per-skill Active Effect keys: `system.mods.skill.<Skill Name>` (Add = bonus to the ESL, Override = sets the ESL; matched by lower-cased name). */
export const SKILL_MOD_KEY_PREFIX = "system.mods.skill.";

/** Wound rules of an effect on a character: a change on `system.mods.wound.<cause>.<stat>` (cause: a key of INJURY_CAUSES or "any" for every wound; stat: one of WOUND_MOD_STATS) changes the Wound Level or the Heavy Bleeding of every wound of that cause the character has, now or gained while the effect lasts (rules/item-mods.mjs woundRuleMods, data/item-injury.mjs). Heavy Bleeding is a yes/no stat: add 1 starts it, a set to 0 stops it. */
export const WOUND_MOD_KEY_PREFIX = "system.mods.wound.";
export const WOUND_MOD_STATS = ["woundLevel", "heavyBleeding"];
export const WOUND_MOD_CAUSES = ["any", ...Object.keys(INJURY_CAUSES)];

/**
 * Roll modifiers: an Active Effect change on `system.rollMods.<scope>` (type add) adds to the TARGET of a d100 roll of that scope, whatever the stat is: the character's attributes and skills stay as they are. A scope is `all` (every roll), a name of ROLL_MOD_GROUPS, `attribute.<key>` (the test of one attribute) or `skill.<Skill Name>` (the test of one skill, matched by lower-cased name). Several effects add up, then the usual cap applies (rules/roll-mods.mjs, rules/d100.mjs capTarget).
 */
export const ROLL_MOD_KEY_PREFIX = "system.rollMods.";

/** The named scopes of roll modifiers in picker groups: the lang key of each group and its scopes (their labels are SCARMARK.EffectPicker.roll.<scope>). `all`, `allAttributes` and `allSkills` are the broad ones; every other scope is one kind of roll. `defense` is every defense roll; `dodge`, `block`, `riposte` and `counterstrike` only that one (the defense kinds of helpers/combat/resolve.mjs). */
export const ROLL_MOD_GROUPS = [
  { label: "SCARMARK.EffectPicker.groupRollGeneral", scopes: ["all", "allAttributes", "allSkills"] },
  { label: "SCARMARK.EffectPicker.groupRollCombat", scopes: ["attack", "defense", "dodge", "block", "riposte", "counterstrike", "stun", "fumble", "stumble", "shock"] },
  { label: "SCARMARK.EffectPicker.groupRollOther", scopes: ["spell", "invocation", "psionic"] }
];

/** Forced outcomes: an Active Effect change on `system.rollMods.always.<outcome>.<scope>` (an outcome of ROLL_OUTCOMES, a scope of the roll modifiers above, `attribute.<key>` or `skill.<skill key>`) makes every roll of that scope succeed or fail, whatever the dice say. A failure forced to succeed is an ordinary success and a success forced to fail an ordinary failure (a critical of the forced side stays critical); an effect of each kind on the same roll cancel out (rules/roll-mods.mjs forcedOutcome, forceLevel). The change is an add like the roll modifiers (its value is 1; 0 or less switches it off). */
export const ROLL_OUTCOME_KEY_PREFIX = `${ROLL_MOD_KEY_PREFIX}always.`;

/** The outcomes an effect can force. */
export const ROLL_OUTCOMES = ["success", "failure"];

/**
 * Active Effect target keys. When building an Active Effect change, use one of these keys with mode "Add" (2) and a numeric value. The `system.mods.*` paths are consumed by applyDerivedCombat / the combat rolls (data/base-actor-schema.mjs). Macros may read it as SCARMARK.effectKeys.
 * Fatigue and Attributes are modified on their BASE fields directly.
 *
 * Dynamic keys (not listed): per-skill mods use `system.mods.skill.<Skill Name>` (EXACT skill name incl. case). Mode Add = bonus to ESL, mode Override = sets the skill's ESL; attribute mods use `system.attributes.<key>.base`.
 */
export const EFFECT_KEYS = {
  "system.mods.meleeAttack": "Melee Attack (all melee ASL)",
  "system.mods.meleeDefense": "Melee Defense (all melee DSL)",
  "system.mods.missileAttack": "Missile Attack (all missile ASL)",
  "system.mods.incomingMelee": "Melee attacks AGAINST this actor (attacker ASL; Prone +20 / Pinned +30)",
  "system.mods.incomingMissile": "Missile attacks AGAINST this actor (attacker ASL; Prone/Pinned −)",
  "system.mods.skills.skill": "Skills (general category) EML",
  "system.mods.skills.combat": "Combat skills EML",
  "system.mods.skills.esoterics": "Esoterics skills (Arcane, Religion) EML",
  "system.mods.skills.psionic": "Psionic talents EML",
  "system.mods.injury": "Wound Level / WL (simulated wound; lowers Condition)",
  "system.mods.endurance": "Endurance",
  "system.mods.capacity": "Carrying capacity (kg)",
  "system.mods.move": "Move (never below 0)",
  "system.mods.condition": "Condition (after wounds; never below 0 or above Endurance)",
  "system.mods.burden": "Burden (load steps, each -1 AGL; 0 to the most steps)",
  "system.mods.outnumbered": "Outnumbered (# of attackers; 2 = defense −20, 3+ = −30)",
  "system.mods.defense": "Defense (all Block / Dodge / Riposte / Counterattack rolls; Stunned −30)",
  "system.mods.impact": "Impact (+N to Close / Unarmed Combat damage strikes)",
  "system.resources.fatigue": "Fatigue (base)"
};

/**
 * The static groups of the Active Effect key picker (helpers/effects.mjs): [key, lang key of the label] pairs.
 * They must hold exactly the keys of EFFECT_KEYS (tests/config.test.mjs checks it).
 */
export const EFFECT_PICKER_GROUPS = [
  { label: "SCARMARK.EffectPicker.groupCombat", options: [
    ["system.mods.meleeAttack", "SCARMARK.EffectPicker.meleeAttack"],
    ["system.mods.meleeDefense", "SCARMARK.EffectPicker.meleeDefense"],
    ["system.mods.missileAttack", "SCARMARK.EffectPicker.missileAttack"],
    ["system.mods.incomingMelee", "SCARMARK.EffectPicker.incomingMelee"],
    ["system.mods.incomingMissile", "SCARMARK.EffectPicker.incomingMissile"],
    ["system.mods.outnumbered", "SCARMARK.EffectPicker.outnumbered"],
    ["system.mods.defense", "SCARMARK.EffectPicker.defense"],
    ["system.mods.impact", "SCARMARK.EffectPicker.impact"]
  ]},
  { label: "SCARMARK.EffectPicker.groupSkills", options: [
    ["system.mods.skills.skill", "SCARMARK.EffectPicker.skillsSkill"],
    ["system.mods.skills.combat", "SCARMARK.EffectPicker.skillsCombat"],
    ["system.mods.skills.esoterics", "SCARMARK.EffectPicker.skillsEsoterics"],
    ["system.mods.skills.psionic", "SCARMARK.EffectPicker.skillsPsionic"]
  ]},
  { label: "SCARMARK.EffectPicker.groupPenalties", options: [
    ["system.mods.injury", "SCARMARK.EffectPicker.injury"],
    ["system.mods.endurance", "SCARMARK.EffectPicker.endurance"],
    ["system.mods.capacity", "SCARMARK.EffectPicker.capacity"],
    ["system.mods.move", "SCARMARK.EffectPicker.move"],
    ["system.mods.condition", "SCARMARK.EffectPicker.condition"],
    ["system.mods.burden", "SCARMARK.EffectPicker.burden"],
    ["system.resources.fatigue", "SCARMARK.EffectPicker.fatigue"]
  ]}
];
