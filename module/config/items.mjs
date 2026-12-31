/** Limits and defaults of the data models. Pure data. Templates still repeat some of them as min/max attributes. */

/** Weapon and missile Durability (WQ): default and highest. */
export const QUALITY_INITIAL = 10;
export const QUALITY_MAX = 16;

/** Armor Durability that never decays (Natural Armor): such a piece always protects the locations it covers and never wears. */
export const QUALITY_PERMANENT = -1;

/** Armor layer, from the body outwards: 0 natural armor, 1 clothing, 2 under armor (padding), 3 armor I (mail), 4 armor II (everything else that is armor), 5 outer (cloak, surcoat, tabard). */
export const ARMOR_LAYER_MAX = 5;

/** From this layer up only one piece of a layer is worn on a location (rules/armor-layers.mjs); natural armor and clothing are not limited. */
export const ARMOR_SINGLE_FROM_LAYER = 2;

/** The outer layer: a hit that wears it also wears the armor under it. */
export const ARMOR_OUTER_LAYER = ARMOR_LAYER_MAX;

/** Artifact and rune Class: spent from Will or Spirit Capacity. */
export const ARTIFACT_CLASS_MIN = 1;
export const ARTIFACT_CLASS_MAX = 5;

/** Spell Level, Magic Missile Class (spell class) and Invocation Circle: they start at this value. */
export const ESOTERIC_MIN = 1;
export const SPELL_LEVEL_MAX = 6;
export const SPELL_CLASS_MAX = 6;
export const INVOCATION_CIRCLE_MAX = 5;

/** A new container (item or actor) starts with this Max Capacity, in the stored weight unit. */
export const CONTAINER_CAPACITY_INITIAL = 1;

/** A new Zodiac Sign bonus of a skill or psionic talent starts at this value. */
export const SUNSIGN_BONUS_INITIAL = 1;

/** The skill a consumable's toxicity lowers: the toxicity effect of a consumable applies -toxicity to this skill's mod (rules/toxicity.mjs, foundry/toxicity-effect.mjs). Macros may read the same name. */
export const TOXICITY_SKILL = "Vitality";

/** The effect an item makes from its toxicity (rules/toxicity.mjs): how long it lasts by default (3 hours, in seconds) and the priority of its Vitality change. */
export const TOXICITY_EFFECT_SECONDS = 10800;
export const TOXICITY_CHANGE_PRIORITY = 20;

/** A new attribute starts at this base value. */
export const ATTRIBUTE_BASE_INITIAL = 8;

/** Item types that live in an actor's inventory (weighable, can be carried or stored). */
export const INVENTORY_TYPES = ["gear", "potion", "weapon", "missile", "armor", "container"];

/** How many levels of containers may lie inside a container: 1 is a pouch in a backpack, and no purse in the pouch. (rules/inventory.mjs canStoreInto) */
export const CONTAINER_NEST_LEVELS = 1;

/** Inventory types that can be stacked (a quantity of identical items): split with a double click, merged with a triple click. */
export const STACK_TYPES = ["gear", "potion", "weapon", "missile", "armor"];

/** The item types "Update from library" replaces on a character with their library item: goods with no wear of their own. A weapon, missile or armor piece keeps its durability and condition, so they are not replaced (widening this list is the whole change, once their wear is kept). */
export const LIBRARY_ITEM_TYPES = ["gear", "container"];

/** What a replaced item keeps of its own: how many there are, which container it is in, and whether it is carried. */
export const LIBRARY_KEPT_FIELDS = ["quantity", "container", "carried", "worn", "equipped"];

/**
 * The limits the sheet templates put on number inputs (min and max attributes), so the forms and the data models above share one source. Sheets pass it to their templates as `limits`.
 */
export const FORM_LIMITS = {
  qualityMax: QUALITY_MAX,
  armorLayerMax: ARMOR_LAYER_MAX,
  spellLevelMax: SPELL_LEVEL_MAX,
  spellClassMax: SPELL_CLASS_MAX,
  invocationCircleMax: INVOCATION_CIRCLE_MAX,
  esotericMin: ESOTERIC_MIN,
  artifactClassMin: ARTIFACT_CLASS_MIN,
  artifactClassMax: ARTIFACT_CLASS_MAX
};
