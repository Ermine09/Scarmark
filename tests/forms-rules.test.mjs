// What a change of form moves (rules/forms.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { validCarry, areaOfItem, pathsOf, itemsToMove, itemsToClaim, effectsToMove, effectsToClaim, changeSteps, formNameOk, tokenPicture } from "../module/rules/index.mjs";

test("carry list: unknown areas and doubles go, the order is the dialog order", () => {
  assert.deepStrictEqual(validCarry(["wounds", "bogus", "gear", "wounds"]), ["gear", "wounds"]);
  assert.deepStrictEqual(validCarry(undefined), []);
});

test("item areas: natural weapons are not gear, hit locations are never carried", () => {
  assert.strictEqual(areaOfItem("weapon", false), "gear");
  assert.strictEqual(areaOfItem("weapon", true), "natural");
  assert.strictEqual(areaOfItem("armor", true), "natural");
  assert.strictEqual(areaOfItem("container"), "gear");
  assert.strictEqual(areaOfItem("injury"), "wounds");
  assert.strictEqual(areaOfItem("armorLocation"), null);
  assert.strictEqual(areaOfItem("skill"), null);
});

test("system fields follow the list", () => {
  assert.deepStrictEqual(pathsOf(["skills", "gear", "attributes"]), ["attributes", "skills"]);
});

test("items: only the carried areas move, and what is at home on the sheet stays", () => {
  const items = [
    { id: "a", type: "gear", natural: false, home: null },
    { id: "b", type: "injury", natural: false, home: null },
    { id: "c", type: "weapon", natural: true, home: null },
    { id: "d", type: "gear", natural: false, home: "wolf" },
    { id: "e", type: "armorLocation", natural: false, home: null }
  ];
  assert.deepStrictEqual(itemsToMove(items, ["wounds"], "human"), ["b"]);
  assert.deepStrictEqual(itemsToMove(items, ["gear", "wounds"], "human"), ["a", "b", "d"]);
  assert.deepStrictEqual(itemsToMove(items, ["gear", "wounds"], "wolf"), ["a", "b"]);
  assert.deepStrictEqual(itemsToMove(items, [], "human"), []);
});

test("items: what the arriving sheet already owns is claimed, nothing else", () => {
  const items = [{ id: "a", type: "gear", natural: false, home: null }, { id: "b", type: "injury", natural: false, home: null }, { id: "c", type: "gear", natural: false, home: "wolf" }];
  assert.deepStrictEqual(itemsToClaim(items, ["gear"]), ["a"]);
});

test("effects move only when the list carries them", () => {
  const effects = [{ id: "x", home: null }, { id: "y", home: "wolf" }];
  assert.deepStrictEqual(effectsToMove(effects, ["effects"], "human"), ["x", "y"]);
  assert.deepStrictEqual(effectsToMove(effects, ["effects"], "wolf"), ["x"]);
  assert.deepStrictEqual(effectsToMove(effects, ["gear"], "human"), []);
  assert.deepStrictEqual(effectsToClaim(effects, ["effects"]), ["x"]);
});

test("steps: a change between two forms goes through the original", () => {
  assert.deepStrictEqual(changeSteps("o", "o", "f1"), [{ from: "o", to: "f1", form: "f1" }]);
  assert.deepStrictEqual(changeSteps("o", "f1", "o"), [{ from: "f1", to: "o", form: "f1" }]);
  assert.deepStrictEqual(changeSteps("o", "f1", "f2"), [{ from: "f1", to: "o", form: "f1" }, { from: "o", to: "f2", form: "f2" }]);
  assert.deepStrictEqual(changeSteps("o", "f1", "f1"), []);
});

test("form name: needed, and never the name of the original", () => {
  assert.strictEqual(formNameOk("Bat", "Dracula"), true);
  assert.strictEqual(formNameOk("  dracula ", "Dracula"), false);
  assert.strictEqual(formNameOk("", "Dracula"), false);
  assert.strictEqual(formNameOk(undefined, "Dracula"), false);
});

test("token picture: the one somebody chose, never just a copy of the original's or the default", () => {
  const dog = "dog.webp", mystery = "icons/svg/mystery-man.svg";
  assert.strictEqual(tokenPicture({ prototype: "bat.webp", portrait: "x.png", original: dog }), "bat.webp");
  assert.strictEqual(tokenPicture({ prototype: dog, portrait: "bat.png", original: dog }), "bat.png");
  assert.strictEqual(tokenPicture({ prototype: mystery, portrait: "bat.png", original: dog }), "bat.png");
  assert.strictEqual(tokenPicture({ prototype: "", portrait: "", original: dog }), "");
  assert.strictEqual(tokenPicture({ prototype: dog, portrait: "other.png", original: null }), dog);
});
