// The wear of armor per location (rules/armor-wear.mjs) and the Armor tab built from it (view/armor-view.mjs).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { durabilityAt, averageDurability, wornAt, durabilitySetAt, wearOnly, repairedArmor, splitBothSides, allowedCombatChanges } from "../module/rules/index.mjs";
import { armorDoll, armorList, partShade } from "../module/view/armor-view.mjs";
import { MANNEQUIN_LAYERS_MAX, MANNEQUIN_SHADES, MANNEQUIN_PROTECTION_FULL } from "../module/config/index.mjs";
import { QUALITY_PERMANENT } from "../module/config/index.mjs";

const at = (type, side = "", wear = 0) => ({ type, side, wear });
const hood = () => ({ quality: 2, coverage: [at("head"), at("neck")] });

test("a blow wears one location: the hood destroyed on the head still protects the neck", () => {
  const piece = hood();
  piece.coverage = wornAt(wornAt(piece.coverage, "head"), "head");
  assert.deepStrictEqual(["head", "neck"].map(type => durabilityAt(piece, type)), [0, 2]);
  assert.strictEqual(averageDurability(piece), 1, "the head is worn out, the neck is sound: (0 + 2) / 2");
  assert.strictEqual(durabilityAt(piece, "chest"), 0, "not covered");
});

test("left and right wear apart; armor saved without wear has its durability everywhere; natural armor never wears", () => {
  const plate = { quality: 5, coverage: wornAt([at("arm", "left"), at("arm", "right")], "arm", "left") };
  assert.deepStrictEqual(["left", "right"].map(side => durabilityAt(plate, "arm", side)), [4, 5]);
  assert.strictEqual(durabilityAt({ quality: 3, coverage: [{ type: "head", side: "" }] }, "head"), 3);
  assert.strictEqual(durabilityAt({ quality: QUALITY_PERMANENT, coverage: [at("head", "", 4)] }, "head"), QUALITY_PERMANENT);
  assert.strictEqual(durabilityAt({ quality: 3, effective: { quality: 5 }, coverage: [at("head", "", 1)] }, "head"), 4, "a durability modifier counts at every location");
});

test("a durability typed for one location leaves the others as they are, also above the piece's durability", () => {
  const worn = { quality: 4, coverage: [at("head", "", 3), at("neck", "", 1)] };
  const lower = durabilitySetAt(worn, "head", "", 0);
  assert.deepStrictEqual(["head", "neck"].map(type => durabilityAt(lower, type)), [0, 3]);
  const higher = durabilitySetAt(worn, "head", "", 6);
  assert.deepStrictEqual([higher.quality, ...["head", "neck"].map(type => durabilityAt(higher, type))], [6, 6, 3]);
  assert.strictEqual(durabilitySetAt({ quality: QUALITY_PERMANENT, coverage: [] }, "head", "", 2), null);
});

test("repair makes every location new; loading armor keeps the wear", () => {
  assert.deepStrictEqual(repairedArmor({ originalQuality: 6, quality: 6, coverage: [at("head", "", 6), at("neck")] }), { quality: 6, coverage: [at("head"), at("neck")] });
  assert.deepStrictEqual(splitBothSides([at("head", "", 2), at("arm", "", 1)]), [at("head", "", 2), at("arm", "left", 1), at("arm", "right", 1)]);
});

test("through the GM only the wear of the stored locations may change", () => {
  const stored = [at("head"), at("neck")];
  assert.deepStrictEqual(wearOnly(stored, [at("head", "", 1), at("neck")]), [at("head", "", 1), at("neck")]);
  for (const bad of [[at("head")], [at("chest"), at("neck")], [at("head", "", -1), at("neck")], "x"]) assert.strictEqual(wearOnly(stored, bad), null);
  assert.deepStrictEqual(allowedCombatChanges({ "system.coverage": [at("head", "", 1), at("neck")] }, stored), { "system.coverage": [at("head", "", 1), at("neck")] });
  assert.deepStrictEqual(allowedCombatChanges({ "system.coverage": stored }), {}, "a weapon has no coverage");
});

test("armorDoll: a box per location beside the figure, five layers each; what the figure has no place for goes below", () => {
  const piece = (id, layer, system) => ({ id, name: id, system: { layer, ...system } });
  const worn = [piece("hood", 2, hood()), piece("helm", 5, { quality: 6, coverage: [at("head", "", 6)] }), piece("hide", 0, { quality: QUALITY_PERMANENT, coverage: [at("neck")] })];
  const location = (id, type, side = "") => ({ id, name: id, type, side });
  const doll = armorDoll([location("Head", "head"), location("Neck", "neck"), location("Tail", "tail")], worn);
  assert.strictEqual(doll.figure, true);
  const head = doll.left.find(box => box.slot === "head");
  assert.deepStrictEqual(head.layers.map(row => row.pieces.map(p => [p.id, p.durability, p.destroyed])), [[], [["hood", 2, false]], [], [], [["helm", 0, true]]]);
  assert.strictEqual(head.shade, 1, "a destroyed piece does not shade");
  assert.deepStrictEqual(doll.right[0].natural.map(p => p.id), ["hide"]);
  assert.deepStrictEqual([doll.left, doll.right].map(side => side.map(box => box.slot)), [["head"], ["neck"]], "the boxes with armor, top down, with no empty slots between them");
  assert.deepStrictEqual(doll.others.map(box => box.slot), [], "a location with no armor has no box below the figure");
  const withTail = armorDoll([location("Tail", "tail")], [piece("scales", 1, { quality: 4, coverage: [at("tail")] })]);
  assert.deepStrictEqual(withTail.others.map(box => [box.slot, box.hasArmor]), [["tail", true]]);
  assert.strictEqual(head.hasArmor, true);
  assert.deepStrictEqual([...doll.left, ...doll.right].filter(Boolean).map(box => [box.slot, box.shade]), [["head", 1], ["neck", 2]], "only the locations the actor has are boxes beside the figure, each with its shade");
  assert.strictEqual(armorDoll([location("Tail", "tail")], []).figure, false);
  const bare = armorDoll([location("Head", "head"), location("Chest", "chest")], []);
  assert.deepStrictEqual([bare.figure, bare.left, bare.right], [true, [], []], "the figure stays, a location with no armor has no box");
});

test("armorDoll: slots lists every location on the figure, with or without armor, so the figure can darken the parts the actor lacks", () => {
  const location = (id, type, side = "") => ({ id, name: `Name ${id}`, type, side });
  const worn = [{ id: "hood", name: "hood", system: { layer: 2, ...hood() } }];
  const doll = armorDoll([location("h", "head"), location("c", "chest"), location("t", "tail")], worn);
  assert.deepStrictEqual(doll.slots, [{ slot: "head", id: "h", name: "Name h" }, { slot: "chest", id: "c", name: "Name c" }], "chest has no armor and is listed, the tail has no place on the figure");
  assert.deepStrictEqual(armorDoll([], []).slots, []);
});

test("armorDoll: loose lists the locations with neither armor nor a part of the figure, so the GM can still delete them", () => {
  const location = (id, type, side = "") => ({ id, name: id, type, side });
  const worn = [{ id: "scales", name: "scales", system: { layer: 1, quality: 4, coverage: [at("tail")] } }];
  assert.deepStrictEqual(armorDoll([location("h", "head"), location("w", "wing", "left"), location("t", "tail"), location("h2", "head")], worn).loose, [{ id: "w", name: "w" }, { id: "h2", name: "h2" }], "a wing and a second head; the tail has armor and a table");
  assert.deepStrictEqual(armorDoll([location("h", "head")], []).loose, []);
});

test("armorList: each worn piece with its first durability, weight and places, destroyed ones marked", () => {
  const helm = { id: "h", name: "Helm", system: { quality: 6, originalQuality: 6, protection: { blunt: 3, edged: 5, piercing: 3, fire: 2 }, coverage: [at("head", "", 6), at("neck")], totalWeight: 1.3 } };
  assert.deepStrictEqual(armorList([helm], entry => entry.type), [{ id: "h", name: "Helm", natural: false, weight: 1.3, protection: [3, 5, 3, 2], original: 6, current: 3, places: [{ name: "head", destroyed: true }, { name: "neck", destroyed: false }] }]);
});

test("armorDoll: a box's shade is the number of layers that still protect it, at most MANNEQUIN_LAYERS_MAX", () => {
  const on = (id, layer, quality = 5) => ({ id, name: id, system: { layer, quality, coverage: [{ type: "chest", side: "", wear: 0 }] } });
  const chest = (worn) => armorDoll([{ id: "c", name: "Chest", type: "chest", side: "" }], worn).left[0].shade;
  assert.strictEqual(chest([on("a", 1), on("b", 1)]), 1, "two pieces on one layer are one layer");
  assert.strictEqual(chest([on("a", 1), on("b", 2), on("c", 3, 0)]), 2, "a destroyed piece does not count");
  assert.strictEqual(chest([on("a", 1), on("b", 2), on("c", 3), on("d", 4), on("e", 5)]), MANNEQUIN_LAYERS_MAX, "more than four count as four");
});

test("partShade: by the layers with no aspect, by the protection against a picked aspect", () => {
  const protection = { blunt: 0, edged: MANNEQUIN_PROTECTION_FULL / 2, piercing: MANNEQUIN_PROTECTION_FULL * 2, fire: -3 };
  const deepest = MANNEQUIN_SHADES[MANNEQUIN_LAYERS_MAX];
  assert.strictEqual(partShade({ layers: 0, protection }), 0, "no layer, no tint");
  assert.ok(partShade({ layers: 1, protection }) < partShade({ layers: 2, protection }), "more layers, deeper");
  assert.strictEqual(partShade({ layers: 9, protection }), deepest, "more than the most count as the most");
  assert.strictEqual(partShade({ layers: 3, protection }, "blunt"), 0, "no protection, no tint");
  assert.strictEqual(partShade({ layers: 3, protection }, "edged"), deepest / 2, "half the full protection, half the shade");
  assert.strictEqual(partShade({ layers: 3, protection }, "piercing"), deepest, "more than full is full");
  assert.strictEqual(partShade({ layers: 3, protection }, "fire"), 0, "a negative number is none");
});

test("averageDurability: the durability of a piece over its locations, to one decimal; a piece with no location has its own", () => {
  assert.strictEqual(averageDurability({ quality: 5, coverage: [at("head", "", 2), at("neck", "", 1), at("chest", "", 1)] }), 3.7);
  assert.strictEqual(averageDurability({ quality: 5, coverage: [] }), 5);
  assert.strictEqual(averageDurability({ quality: QUALITY_PERMANENT, coverage: [at("neck")] }), QUALITY_PERMANENT);
});

test("averageDurability: every location counts with its own wear, a both-sides entry as its left and its right", () => {
  const worn = { quality: 4, coverage: [at("arm", "left", 3), at("arm", "right", 0), at("arm", "", 1)] };
  assert.strictEqual(averageDurability(worn), 2.5, "left 1 and right 4: the both-sides entry does not lift the worn left arm");
  assert.strictEqual(averageDurability({ quality: 4, coverage: [at("arm", "", 1)] }), 3, "both arms at 3");
  assert.strictEqual(averageDurability({ quality: 4, coverage: [at("arm", "", 1), at("head", "", 0)] }), 3.3, "left arm 3, right arm 3, head 4: 10 over 3");
});
