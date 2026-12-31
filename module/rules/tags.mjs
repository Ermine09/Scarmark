/** Tags of an item (what it is made of or good for: "stick", "cord", "herb"): the crafting matches ingredients by them. Pure: no Foundry globals. */

/** One tag as stored: trimmed, lower case, inner spaces and dashes kept as single dashes ("Iron  Ore" is "iron-ore"). */
export const normalizeTag = (value) => String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "-");

/**
 * The tags a text field holds: split at commas and semicolons, each normalized, blanks and repeats dropped (the first place of a tag stays).
 *
 * @param {string|string[]|undefined} value the text of the field (an array is accepted as it is stored)
 * @returns {string[]}
 */
export function parseTags(value) {
  const parts = Array.isArray(value) ? value : String(value ?? "").split(/[,;]/);
  return [...new Set(parts.map(normalizeTag).filter(Boolean))];
}

/**
 * The tags one ingredient or tool row asks for: "cloth+strip" wants an item that has both (a rag). Split at +, commas and semicolons, each normalized, blanks and repeats dropped. A row with one tag ("iron") is the plain case, stored as it always was.
 *
 * @param {string|string[]|undefined} value the stored text of the row
 * @returns {string[]}
 */
export const tagSpec = (value) => parseTags(Array.isArray(value) ? value : String(value ?? "").split(/[+,;|]/));

/**
 * The alternatives of a row: "cloth+scrap|cloth+strip" is [["cloth", "scrap"], ["cloth", "strip"]]. The tags of an alternative are all asked for (+), any one alternative is enough (|). A row without a | is one alternative; blank alternatives are dropped.
 *
 * @param {string|string[]|undefined} value the stored text of the row
 * @returns {string[][]}
 */
export const specAlternatives = (value) => (Array.isArray(value) ? [tagSpec(value)] : String(value ?? "").split("|").map(part => tagSpec(part))).filter(alternative => alternative.length);

/** The row as it is stored: the tags of each alternative joined with "+", the alternatives with "|". */
export const normalizeSpec = (value) => specAlternatives(value).map(alternative => alternative.join("+")).join("|");

/** The row as a player reads it ("cloth + strip", "cloth + scrap | cloth + strip"). */
export const specLabel = (value) => specAlternatives(value).map(alternative => alternative.join(" + ")).join(" | ");

/** Whether an item with these (expanded) tags serves a row: it has every tag of one of the alternatives of the row. A row with no tag is served by nothing. */
export const hasSpec = (tags, spec) => specAlternatives(spec).some(alternative => alternative.every(tag => tags.includes(tag)));

/** The substances that are measured, not counted (docs/TAGS.md, "Measured amounts"): an item with one of these tags is a lump whose weight is the amount, and a row that asks for one of them (or for `fuel`, the parent of oil, fat, wax and resin) asks for kilograms. */
const MEASURED_TAGS = Object.freeze(["oil", "fat", "wax", "resin", "powder", "herb", "ash", "fibre", "tinder", "reagent", "venom"]);

/** Whether an item is a measured one: one of its own tags is a measured substance. */
export const isMeasuredItem = (tags) => (tags ?? []).some(tag => MEASURED_TAGS.includes(tag));

/** Whether an ingredient row asks for an amount in kg: one of the tags it mentions is a measured substance, or `fuel`. */
export const isMeasuredRow = (spec) => tagSpec(spec).some(tag => tag === "fuel" || MEASURED_TAGS.includes(tag));

/** An amount of kg without the dust of floating point (4 decimals). */
export const roundAmount = (value) => Math.round(Number(value) * 10000) / 10000;

/** The tags as the text field shows them. */
export const tagsText = (tags) => (tags ?? []).join(", ");

/** The shared vocabulary of tags (docs/TAGS.md): what an item is made of, what piece of something it is, and what raw substance it is. Tags are free text, so this list is a guide for the library and the sheets, not a limit. */
export const TAG_VOCABULARY = Object.freeze({
  material: ["wood", "bone", "stone", "clay", "glass", "cloth", "leather", "hide", "paper", "iron", "steel", "meteorite", "bronze", "copper", "lead", "silver", "gold", "feather", "hair"],
  component: ["blade", "handle", "head", "string", "rope", "plate", "fitting", "strip", "scrap", "coin", "link", "scale", "stuffing", "lens", "hook", "needle", "arrowhead", "bolthead", "shaft", "spring", "jaws", "bead", "ring", "thread"],
  tool: ["hammer", "saw", "knife", "shovel", "pickaxe", "pliers", "herbalist-kit", "alchemy-kit"],
  substance: ["herb", "resin", "oil", "fat", "wax", "ash", "powder", "reagent", "ore", "venom", "mineral", "fibre", "tinder"]
});

/** A tag that also counts as its parents: an item tagged "iron" serves an ingredient that asks for "metal". */
export const TAG_PARENTS = Object.freeze({
  iron: ["metal"], steel: ["metal"], meteorite: ["metal"], bronze: ["metal"], copper: ["metal"], arrowhead: ["head"], bolthead: ["head"], resin: ["solid", "fuel"], fat: ["solid", "fuel"], wax: ["solid", "fuel"], oil: ["liquid", "fuel"], lead: ["metal"], silver: ["metal"], gold: ["metal"],
  wood: ["organic"], bone: ["organic"], hide: ["organic"], feather: ["organic"], leather: ["organic"], hair: ["organic"],
  stone: ["mineral"], clay: ["mineral"], glass: ["mineral"],
  // a rope counts as a string. Thread is a tag of its own that is no parent of string or rope: a rope must not serve where thread is asked for (sewing a wound), and a thread is a bundle (Nitě, Vlasy, Koňská žíně), never one single hair
  rope: ["string"]
});

/** The general tags: the parents that are no specific tag of the vocabulary (metal, organic, fuel, liquid, solid). The add menu of a sheet offers them apart, for an item that has no specific tag that fits. */
export const generalTags = () => {
  const specific = new Set(Object.values(TAG_VOCABULARY).flat());
  return [...new Set(Object.values(TAG_PARENTS).flat())].filter(tag => !specific.has(tag));
};

/** The tags an item counts as without having them stored: the parents of its own tags. */
export const derivedTags = (tags) => expandTags(tags).filter(tag => !(tags ?? []).includes(tag));

/**
 * The tags of an item with the parents they bring ("iron" brings "metal"), each once, the item's own tags first.
 *
 * @param {string[]|undefined} tags the tags as stored
 * @returns {string[]}
 */
export const expandTags = (tags) => [...new Set([...(tags ?? []), ...(tags ?? []).flatMap(tag => TAG_PARENTS[tag] ?? [])])];

/** The amount a new row asks for when only its tag is known: 0.1 kg of a measured substance (or fuel), else one item. */
export const defaultRowQuantity = (spec) => (isMeasuredRow(spec) ? 0.1 : 1);
