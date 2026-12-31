// The layers of armor (rules/armor-layers.mjs): what may be worn together, what a wearing hit takes from and what a helm gives in a Stun Test.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { layerConflicts, wearTargets, stunHeadBonus, isNaturalArmor, outermostArmor, withoutParens, withoutNumeral } from "../module/rules/index.mjs";
import { QUALITY_PERMANENT } from "../module/config/index.mjs";
import { wearArmor } from "../module/helpers/armor-wearing.mjs";

const cover = (...places) => places.map(place => { const [type, side = ""] = place.split(":"); return { type, side, wear: 0 }; });
const piece = (name, layer, places, extra = {}) => ({ id: name, name, system: { layer, quality: 5, coverage: cover(...places), ...extra } });
const names = (list) => list.map(item => item.name);

test("one piece of a layer on a location: from under armor up, per side", () => {
  const fullArms = piece("Full arms", 4, ["shoulder:left", "arm:left"]);
  assert.deepStrictEqual(names(layerConflicts(piece("Pauldrons", 4, ["shoulder"]).system, [fullArms])), ["Full arms"]);
  assert.deepStrictEqual(layerConflicts(piece("Right pauldron", 4, ["shoulder:right"]).system, [fullArms]), [], "the other side is free");
  assert.deepStrictEqual(layerConflicts(piece("Voiders", 3, ["shoulder", "arm"]).system, [fullArms]), [], "another layer");
  assert.deepStrictEqual(names(layerConflicts(piece("Mail gloves", 4, ["hand"]).system, [piece("Plate gloves", 4, ["hand"])])), ["Plate gloves"]);
});

test("clothing and natural armor are never in the way and never kept out", () => {
  assert.deepStrictEqual(layerConflicts(piece("Robe", 1, ["chest"]).system, [piece("Clothes", 1, ["chest"])]), []);
  const scales = piece("Scales", 3, ["chest"], { natural: true });
  assert.deepStrictEqual(layerConflicts(piece("Hauberk", 3, ["chest"]).system, [scales]), []);
  assert.deepStrictEqual(layerConflicts(scales.system, [piece("Hauberk", 3, ["chest"])]), []);
  assert.strictEqual(isNaturalArmor(scales.system), true, "the box makes a layer 3 piece a part of the body");
});

test("a piece over the chest takes no place on the thigh: its skirt hangs over the leg armor, in either order", () => {
  const gambeson = piece("Gambeson", 4, ["chest", "thigh"]);
  const legs = piece("Full legs", 4, ["thigh", "shin"]);
  assert.deepStrictEqual(layerConflicts(legs.system, [gambeson]), []);
  assert.deepStrictEqual(layerConflicts(gambeson.system, [legs]), []);
  assert.deepStrictEqual(names(layerConflicts(piece("Cuirass", 4, ["chest"]).system, [gambeson])), ["Gambeson"]);
  assert.deepStrictEqual(names(layerConflicts(piece("Cuisses", 4, ["thigh"]).system, [legs])), ["Full legs"]);
});

test("a wearing hit takes the outermost piece; the outer layer takes the armor under it along", () => {
  const stack = [piece("Clothes", 1, ["chest"]), piece("Mail", 3, ["chest"]), piece("Cuirass", 4, ["chest"])];
  assert.deepStrictEqual(names(wearTargets(stack, "chest")), ["Cuirass"]);
  assert.deepStrictEqual(names(wearTargets([...stack, piece("Tabard", 5, ["chest"])], "chest")), ["Tabard", "Cuirass"]);
  assert.deepStrictEqual(names(wearTargets([piece("Tabard", 5, ["chest"])], "chest")), ["Tabard"]);
});

test("in one layer the worn piece goes before the natural one, and the leg armor before a skirt", () => {
  const scales = piece("Scales", 3, ["chest"], { natural: true });
  assert.deepStrictEqual(names(wearTargets([scales, piece("Hauberk", 3, ["chest"])], "chest")), ["Hauberk"]);
  assert.deepStrictEqual(names(wearTargets([piece("Gambeson", 4, ["chest", "thigh"]), piece("Cuisses", 4, ["thigh"])], "thigh")), ["Cuisses"]);
});

test("permanent armor never wears, fireproof armor does not wear from fire", () => {
  assert.deepStrictEqual(wearTargets([piece("Hide", 0, ["chest"], { quality: QUALITY_PERMANENT })], "chest"), []);
  const dragon = [piece("Dragon coat", 4, ["chest"], { fireproof: true })];
  assert.deepStrictEqual(wearTargets(dragon, "chest", "", "fire"), []);
  assert.deepStrictEqual(names(wearTargets(dragon, "chest", "", "edged")), ["Dragon coat"]);
});

test("Stun Test: a rigid helm 20, other armor from under armor up 10, clothing and natural armor 0", () => {
  assert.strictEqual(stunHeadBonus([]), 0);
  assert.strictEqual(stunHeadBonus([piece("Hat", 1, ["head"])]), 0);
  assert.strictEqual(stunHeadBonus([piece("Hide", 0, ["head"])]), 0);
  assert.strictEqual(stunHeadBonus([piece("Batvat", 2, ["head"])]), 10);
  assert.strictEqual(stunHeadBonus([piece("Hood", 5, ["head"])]), 10);
  assert.strictEqual(stunHeadBonus([piece("Batvat", 2, ["head"]), piece("Helm", 4, ["head"], { rigid: true })]), 20);
  assert.strictEqual(stunHeadBonus([piece("Exoskeleton", 3, ["head"], { natural: true, rigid: true })]), 20);
});

test("putting on a piece whose layer is taken changes nothing and warns", async () => {
  const warnings = [];
  const saved = { ui: globalThis.ui, format: globalThis.game.i18n.format };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game.i18n.format = (key, data) => `${key} ${data.name} / ${data.other}`;
  try {
    const worn = { id: "a", name: "Plate gloves", type: "armor", system: { layer: 4, quality: 6, carried: true, container: "", worn: true, quantity: 1, coverage: cover("hand") } };
    let updated = 0;
    const spare = { id: "b", name: "Mail gloves", type: "armor", system: { ...worn.system, worn: false }, update: async () => { updated++; } };
    const items = [worn, spare];
    items.get = (id) => items.find(item => item.id === id);
    await wearArmor({ items }, spare);
    assert.strictEqual(updated, 0);
    assert.deepStrictEqual(warnings.map(String), ["SCARMARK.ArmorTab.layerTaken Mail gloves / Plate gloves"]);
  } finally {
    globalThis.ui = saved.ui;
    globalThis.game.i18n.format = saved.format;
  }
});

test("an onlooker sees the outer layer and the armor under it, on every place, one line per material", () => {
  const seen = (worn) => outermostArmor(worn);
  const wear = (item, ...places) => { for (const entry of item.system.coverage) if (places.includes(`${entry.type}:${entry.side}`)) entry.wear = 5; return item; };
  assert.deepStrictEqual(seen([]), []);
  assert.deepStrictEqual(seen([piece("Shirt", 1, ["chest"])]), ["Shirt"], "no material: the name");
  assert.deepStrictEqual(seen([piece("Shirt", 1, ["chest"]), piece("Mail", 3, ["chest"]), piece("Plate", 4, ["chest"])]), ["Plate"], "under a plain layer nothing shows");
  assert.deepStrictEqual(seen([piece("Shirt", 1, ["chest"]), piece("Mail", 3, ["chest"]), piece("Cloak", 5, ["chest"]), piece("Plate", 4, ["chest"])]), ["Cloak", "Plate"], "the outer layer and the one under it");
  assert.deepStrictEqual(seen([piece("Paže (brigandina)", 3, ["hand"]), piece("Nohy (brigandina)", 3, ["thigh"]), piece("Kyrys (brigandina)", 3, ["chest"]), piece("Plášť (vlněný)", 5, ["chest"])]), ["vlněný: Plášť", "brigandina: Paže, Nohy, Kyrys"], "grouped by material");
  assert.deepStrictEqual(seen([wear(piece("Nohy (brigandina)", 3, ["thigh:left", "thigh:right", "shin:left", "shin:right"]), "shin:left")]), ["brigandina: Nohy"], "a lost place is not named");
  assert.deepStrictEqual(seen([wear(piece("Cloak", 5, ["chest"]), "chest:"), piece("Mail", 3, ["chest"])]), ["Mail"], "a piece worn out everywhere is not seen");
  assert.strictEqual(withoutParens("Meč (ocelový) (dlouhý)"), "Meč");
  assert.strictEqual(withoutNumeral("Meč II"), "Meč");
  assert.strictEqual(withoutNumeral("Sekera III (ocelová)"), "Sekera");
  assert.strictEqual(withoutNumeral("Dýka VIII"), "Dýka");
  assert.strictEqual(withoutNumeral("Dlouhý meč"), "Dlouhý meč");
  assert.strictEqual(withoutNumeral("Vlasatice"), "Vlasatice");
  assert.strictEqual(withoutNumeral("X"), "X", "a name that is only a numeral stays");
});
