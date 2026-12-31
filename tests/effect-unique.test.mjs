// Unique effects (rules/effect-unique.mjs) and the type step of the effect picker (view/effects-view.mjs). All pure.
import "./support/foundry-stub.mjs";
import { withUser } from "./support/combat-card-fakes.mjs";
import { replaceWeakerItems } from "../module/foundry/effect-unique.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { SYSTEM_ID } from "../module/constants.mjs";
import { isUniqueEffect, effectIdentity, uniqueConflict, supersededEffects, outrankingEffect } from "../module/rules/index.mjs";
import { buildEffectTypes } from "../module/view/effects-view.mjs";

const effect = (name, scope = {}, extra = {}) => ({ name, flags: { [SYSTEM_ID]: scope }, ...extra });

test("effectIdentity: the alteration entry, else the library source, else the compendium source, else the name", () => {
  assert.strictEqual(effectIdentity(effect("A", { improvedBy: "Compendium.x.alt.1", librarySource: "Compendium.x.lib.2" })), "Compendium.x.alt.1");
  assert.strictEqual(effectIdentity(effect("A", { librarySource: "Compendium.x.lib.2" })), "Compendium.x.lib.2");
  assert.strictEqual(effectIdentity(effect("A", {}, { _stats: { compendiumSource: "Compendium.x.y.3" } })), "Compendium.x.y.3");
  assert.strictEqual(effectIdentity(effect("  Sharpened ")), "name:sharpened");
  assert.strictEqual(effectIdentity(undefined), "name:");
});

test("uniqueConflict: only when one of the two has the unique box ticked, and they are the same effect", () => {
  const sharpened = effect("Sharpened", { unique: true });
  assert.strictEqual(isUniqueEffect(sharpened), true);
  assert.strictEqual(isUniqueEffect(effect("Sharpened")), false);
  assert.strictEqual(uniqueConflict([sharpened], effect("sharpened")), sharpened);
  assert.strictEqual(uniqueConflict([effect("Sharpened")], effect("Sharpened", { unique: true })).name, "Sharpened");
  assert.strictEqual(uniqueConflict([effect("Sharpened")], effect("Sharpened")), null);
  assert.strictEqual(uniqueConflict([sharpened], effect("Blessed")), null);
  assert.strictEqual(uniqueConflict(undefined, sharpened), null);
});

test("uniqueConflict: two copies of one alteration entry are the same effect whatever their names", () => {
  const first = effect("Edge honed", { unique: true, improvedBy: "Compendium.x.alt.1" });
  assert.strictEqual(uniqueConflict([first], effect("Renamed", { unique: true, improvedBy: "Compendium.x.alt.1" })), first);
  assert.strictEqual(uniqueConflict([first], effect("Edge honed", { unique: true, improvedBy: "Compendium.x.alt.9" })), null);
});

test("buildEffectTypes: character, gear, weapon, armor and wound; the start is the kind of item the effect sits on", () => {
  const context = { localize: key => key, skillNames: ["Vitality"] };
  const onActor = buildEffectTypes({ parent: { documentName: "Actor", items: [] } }, context);
  assert.deepStrictEqual(onActor.types.map(entry => entry.type), ["character"], "an effect on an actor is about the character");
  assert.strictEqual(onActor.start, "character");
  assert.deepStrictEqual(buildEffectTypes({}, context).types.map(entry => entry.type), ["character", "gear", "weapon", "armor", "wound"]);
  const keys = (type) => onActor.types.find(entry => entry.type === type).groups.flatMap(group => group.options.map(([key]) => key));
  assert.ok(keys("character").includes("system.mods.skill.Vitality"));
  assert.ok(keys("character").every(key => !key.startsWith("system.itemMods.")));
  assert.strictEqual(buildEffectTypes({ parent: { documentName: "Item", type: "armor", parent: { documentName: "Actor", items: [] } } }, context).start, "armor");
  assert.strictEqual(buildEffectTypes({ parent: { documentName: "Item", type: "gear" } }, context).start, "gear");
  assert.strictEqual(buildEffectTypes({ parent: { documentName: "Item", type: "container" } }, context).start, "gear");
  assert.strictEqual(buildEffectTypes({ parent: { documentName: "Item", type: "injury" } }, context).start, "wound");
  assert.strictEqual(buildEffectTypes({ parent: { documentName: "Item", type: "trait" } }, context).start, "character");
  assert.strictEqual(buildEffectTypes({ transfer: true, system: { changes: [{ key: "system.attributes.str.base" }] }, parent: { documentName: "Item", type: "weapon" } }, context).start, "character", "an older character effect that transfers to the owner is about the character");
  assert.strictEqual(buildEffectTypes({ transfer: true, parent: { documentName: "Item", type: "trait" } }, context).start, "character");
  assert.strictEqual(buildEffectTypes({ transfer: true, parent: { documentName: "Item", type: "weapon" } }, context).start, "character", "an effect on a weapon that passes to the owner is about the character");
});

test("supersededEffects: a higher poison grade replaces the lower grades, never the other way round", () => {
  const tagged = (name, ...tags) => effect(name, { tags });
  const mild = tagged("Mild", "poison-mild");
  const strong = tagged("Strong", "poison-strong");
  const fatal = tagged("Fatal", "poison-fatal");
  const other = tagged("Fear", "fear");
  assert.deepStrictEqual(supersededEffects([mild, strong, other], fatal), [mild, strong]);
  assert.deepStrictEqual(supersededEffects([mild, other], strong), [mild]);
  assert.deepStrictEqual(supersededEffects([fatal, strong], mild), []);
  assert.deepStrictEqual(supersededEffects([strong], tagged("Strong 2", "poison-strong")), []);
  assert.deepStrictEqual(supersededEffects([mild], other), []);
});

test("outrankingEffect: a weaker poison or pain relief than one already there does not take hold; an equal or stronger one does", () => {
  const mild = effect("Mild", { tags: ["poison-mild"] }), strong = effect("Strong", { tags: ["poison-strong"] }), fatal = effect("Fatal", { tags: ["poison-fatal"] });
  assert.strictEqual(outrankingEffect([strong], mild), strong);
  assert.strictEqual(outrankingEffect([mild, fatal], strong), fatal);
  assert.strictEqual(outrankingEffect([strong], effect("Strong 2", { tags: ["poison-strong"] })), null, "an equal grade is no stronger one");
  assert.strictEqual(outrankingEffect([mild], strong), null);
  assert.strictEqual(outrankingEffect([fatal], effect("Plain", { tags: ["potion"] })), null, "no family, no rank");
  const poppy = effect("Makové mléko", { tags: ["potion", "painkiller-mild"] }), immortal = effect("Nesmrtelník", { tags: ["potion", "painkiller-strong"] }), opium = effect("Opium", { tags: ["narcotic", "painkiller-strongest"] });
  assert.strictEqual(outrankingEffect([opium], poppy), opium);
  assert.strictEqual(outrankingEffect([immortal], poppy), immortal);
  assert.strictEqual(outrankingEffect([poppy], opium), null);
  assert.deepStrictEqual(supersededEffects([poppy, immortal], opium), [poppy, immortal], "the strongest replaces the weaker ones");
  assert.strictEqual(outrankingEffect([strong], poppy), null, "another family does not rank it");
});

test("a new item on a character is checked even though its effects are a collection, not an array", async () => {
  const items = [];
  const item = { id: "i", type: "injury", parent: { documentName: "Actor", items }, effects: new Map() };
  items.push(item);
  await withUser({ isGM: true }, async () => assert.doesNotThrow(() => replaceWeakerItems(item, {}, globalThis.game.user.id)));
});
