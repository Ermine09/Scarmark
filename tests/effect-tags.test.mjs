// Tags of an effect: the stored ones plus the statuses, and the tag a remove action names.
import { test } from "node:test";
import assert from "node:assert";
import { effectTags, hasEffectTag, expandEffectTags, removalTag, REMOVE_BY_TAG, normalizeTag } from "../module/rules/index.mjs";
import { EFFECT_TAG_VOCABULARY, EFFECT_TAG_PARENTS, EFFECT_TAGS, effectGeneralTags } from "../module/config/effect-tags.mjs";
import { FLAGS } from "../module/constants.mjs";

test("effectTags: the stored tags and the statuses, normalized, once each", () => {
  const effect = { flags: { [FLAGS.scope]: { [FLAGS.tags]: ["Poison", "until-sleep", "poison"] } }, statuses: new Set(["unconscious"]) };
  assert.deepStrictEqual(effectTags(effect), ["poison", "until-sleep", "unconscious"]);
  assert.deepStrictEqual(effectTags({}), []);
  assert.deepStrictEqual(effectTags({ statuses: ["sleeping"] }), ["sleeping"]);
  assert.deepStrictEqual(effectTags({ flags: { [FLAGS.scope]: { [FLAGS.tags]: "poison" } } }), []);
});

test("hasEffectTag: a tag is found however it is written", () => {
  const effect = { flags: { [FLAGS.scope]: { [FLAGS.tags]: ["until-sleep"] } } };
  assert.strictEqual(hasEffectTag(effect, "Until Sleep"), true);
  assert.strictEqual(hasEffectTag(effect, "poison"), false);
});

test("removalTag: a remove action that names a tag, and none for a library effect", () => {
  assert.strictEqual(REMOVE_BY_TAG, "tag:");
  assert.strictEqual(removalTag({ effect: "tag:poison" }), "poison");
  assert.strictEqual(removalTag({ effect: "tag: sleeping " }), "sleeping");
  assert.strictEqual(removalTag({ effect: "Compendium.scarmark.character-effects.ActiveEffect.abc" }), "");
  assert.strictEqual(removalTag({}), "");
});

test("the effect tag vocabulary: every tag is normalized and unique, and no tag is its own parent", () => {
  const all = Object.values(EFFECT_TAG_VOCABULARY).flat();
  assert.strictEqual(new Set(all).size, all.length);
  for (const tag of [...all, ...effectGeneralTags()]) assert.strictEqual(normalizeTag(tag), tag);
  for (const [child, parents] of Object.entries(EFFECT_TAG_PARENTS)) {
    assert.ok(!parents.includes(child), child);
    assert.ok(all.includes(child), `${child} is a tag of the vocabulary`);
  }
});

test("effect tag parents: the general tags are the parents no specific tag is, and EFFECT_TAGS lists both", () => {
  assert.deepStrictEqual(effectGeneralTags().sort(), ["disease", "mental", "painkiller", "poison"]);
  assert.ok(EFFECT_TAGS.includes("poison") && EFFECT_TAGS.includes("poison-strong") && EFFECT_TAGS.includes("until-sleep"));
  assert.strictEqual(new Set(EFFECT_TAGS).size, EFFECT_TAGS.length);
});

test("expandEffectTags and hasEffectTag: a child counts as its parents, a parent never as its children", () => {
  assert.deepStrictEqual(expandEffectTags(["poison-strong"]), ["poison-strong", "poison"]);
  assert.deepStrictEqual(expandEffectTags(["sleeping", "fear"]), ["sleeping", "fear", "unconscious", "mental"]);
  const strong = { flags: { [FLAGS.scope]: { [FLAGS.tags]: ["poison-strong"] } } };
  assert.strictEqual(hasEffectTag(strong, "poison"), true);
  assert.strictEqual(hasEffectTag(strong, "poison-mild"), false);
  const mild = { flags: { [FLAGS.scope]: { [FLAGS.tags]: ["poison-mild"] } } };
  assert.strictEqual(hasEffectTag(mild, "poison-strong"), false);
  assert.strictEqual(hasEffectTag({ statuses: ["sleeping"] }, "unconscious"), true, "the status Asleep counts as unconscious");
  assert.strictEqual(hasEffectTag({ flags: { [FLAGS.scope]: { [FLAGS.tags]: ["perfume"] } } }, "grooming"), true);
});
