// Tags of an item (rules/tags.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { defaultRowQuantity, normalizeTag, parseTags, tagsText, tagSpec, specAlternatives, normalizeSpec, specLabel, hasSpec, expandTags, TAG_VOCABULARY, TAG_PARENTS, generalTags, derivedTags } from "../module/rules/tags.mjs";

test("tagSpec: a row may ask for several tags, joined with +, commas or semicolons; a single tag is stored as it was", () => {
  assert.deepStrictEqual(tagSpec("Cloth + strip"), ["cloth", "strip"]);
  assert.deepStrictEqual(tagSpec("cloth, strip; cloth"), ["cloth", "strip"]);
  assert.strictEqual(normalizeSpec(" Iron Ore "), "iron-ore");
  assert.strictEqual(normalizeSpec("strip+cloth"), "strip+cloth");
  assert.strictEqual(specLabel("cloth+strip"), "cloth + strip");
  assert.deepStrictEqual(tagSpec(""), []);
});

test("hasSpec: an item serves a row only with every tag of it; an empty row is served by nothing", () => {
  assert.strictEqual(hasSpec(["cloth", "strip"], "cloth+strip"), true);
  assert.strictEqual(hasSpec(["cloth", "scrap"], "cloth+strip"), false);
  assert.strictEqual(hasSpec(["iron"], "iron"), true);
  assert.strictEqual(hasSpec(["iron"], ""), false);
});

test("normalizeTag: trimmed, lower case, spaces and dashes become one dash", () => {
  assert.strictEqual(normalizeTag("  Iron  Ore "), "iron-ore");
  assert.strictEqual(normalizeTag("herb - healing"), "herb-healing");
  assert.strictEqual(normalizeTag(undefined), "");
});

test("parseTags: split at commas and semicolons, blanks and repeats dropped, order kept", () => {
  assert.deepStrictEqual(parseTags("Stick, cord;Needle, , stick"), ["stick", "cord", "needle"]);
  assert.deepStrictEqual(parseTags(""), []);
  assert.deepStrictEqual(parseTags(undefined), []);
});

test("parseTags: an array as stored is normalized the same way", () => {
  assert.deepStrictEqual(parseTags(["Cord", "cord", " "]), ["cord"]);
});

test("tagsText: the tags as the field shows them; no tags is empty", () => {
  assert.strictEqual(tagsText(["stick", "cord"]), "stick, cord");
  assert.strictEqual(tagsText(undefined), "");
});

test("expandTags: the parents of a tag come after the item's own tags, each once", () => {
  assert.deepStrictEqual(expandTags(["iron", "scrap"]), ["iron", "scrap", "metal"]);
  assert.deepStrictEqual(expandTags(["iron", "steel"]), ["iron", "steel", "metal"]);
  assert.deepStrictEqual(expandTags(["metal"]), ["metal"]);
  assert.deepStrictEqual(expandTags(undefined), []);
  assert.deepStrictEqual(expandTags(["oil"]), ["oil", "liquid", "fuel"]);
  assert.deepStrictEqual(expandTags(["wax", "resin"]), ["wax", "resin", "solid", "fuel"]);
});

test("the vocabulary: every tag is normalized and unique, and a parent is not a tag of its own children", () => {
  const all = Object.values(TAG_VOCABULARY).flat();
  assert.strictEqual(new Set(all).size, all.length);
  for (const tag of all) assert.strictEqual(normalizeTag(tag), tag);
  for (const [child, parents] of Object.entries(TAG_PARENTS)) assert.ok(!parents.includes(child));
});

/** The vocabulary tags that have no parent on purpose (docs/TAGS.md, "Adding a tag"): the pieces and tools, which no recipe asks for as a group, and the substances and materials that are no part of a group yet. A new tag is either a key of TAG_PARENTS or listed here, and a test checks it. */
const NO_PARENT = Object.freeze([
  "cloth", "paper",
  "blade", "handle", "head", "string", "plate", "fitting", "strip", "scrap", "coin", "link", "scale", "stuffing", "lens", "hook", "needle", "shaft", "spring", "jaws", "bead", "ring", "thread",
  "hammer", "saw", "knife", "shovel", "pickaxe", "pliers", "herbalist-kit", "alchemy-kit",
  "herb", "ash", "powder", "reagent", "ore", "venom", "mineral", "fibre", "tinder"
]);


test("every tag of the vocabulary has its parents, or is listed as having none on purpose", () => {
  const all = Object.values(TAG_VOCABULARY).flat();
  assert.deepStrictEqual(all.filter(tag => !(tag in TAG_PARENTS) && !NO_PARENT.includes(tag)), []);
  assert.deepStrictEqual(NO_PARENT.filter(tag => tag in TAG_PARENTS || !all.includes(tag)), []);
});

test("generalTags and derivedTags: the general ones are parents no specific tag is, and the derived are the parents the item does not store", () => {
  assert.deepStrictEqual(generalTags().sort(), ["fuel", "liquid", "metal", "organic", "solid"]);
  assert.deepStrictEqual(derivedTags(["oil", "liquid"]), ["fuel"]);
  assert.deepStrictEqual(derivedTags(["herb"]), []);
  assert.deepStrictEqual(derivedTags(undefined), []);
});

test("defaultRowQuantity: 0.1 kg for a measured substance or fuel, else one", () => {
  assert.strictEqual(defaultRowQuantity("fuel"), 0.1);
  assert.strictEqual(defaultRowQuantity("liquid+fuel"), 0.1);
  assert.strictEqual(defaultRowQuantity("iron"), 1);
});

test("string, rope, thread: a rope also counts as a string, a thread counts as neither, so a rope or a string never serves where thread is asked for", () => {
  assert.deepStrictEqual(expandTags(["rope"]), ["rope", "string"]);
  assert.deepStrictEqual(expandTags(["string"]), ["string"]);
  assert.deepStrictEqual(expandTags(["thread"]), ["thread"]);
  assert.deepStrictEqual(expandTags(["thread", "hair"]), ["thread", "hair", "organic"]);
  assert.ok(!TAG_VOCABULARY.component.includes("binding") && TAG_VOCABULARY.component.includes("thread"));
});

test("a row may offer alternatives with |: every tag of one of them is asked for (+), any one of them is enough", () => {
  assert.deepStrictEqual(specAlternatives("cloth+scrap|cloth+strip"), [["cloth", "scrap"], ["cloth", "strip"]]);
  assert.deepStrictEqual(specAlternatives("cloth + strip"), [["cloth", "strip"]]);
  assert.deepStrictEqual(specAlternatives(" | cloth |"), [["cloth"]]);
  assert.deepStrictEqual(specAlternatives(""), []);
  assert.strictEqual(normalizeSpec("Cloth , Scrap | cloth+strip"), "cloth+scrap|cloth+strip");
  assert.strictEqual(specLabel("cloth+scrap|cloth+strip"), "cloth + scrap | cloth + strip");
  assert.strictEqual(hasSpec(["cloth", "scrap"], "cloth+scrap|cloth+strip"), true);
  assert.strictEqual(hasSpec(["cloth", "strip"], "cloth+scrap|cloth+strip"), true);
  assert.strictEqual(hasSpec(["cloth", "thread"], "cloth+scrap|cloth+strip"), false);
  assert.strictEqual(hasSpec(["cloth"], "cloth+scrap|cloth+strip"), false);
  assert.strictEqual(hasSpec(["iron"], "|"), false);
});
