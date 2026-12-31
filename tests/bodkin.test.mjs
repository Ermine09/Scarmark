// The Bodkin box of a missile (module/sheets/item-missile-sheet.mjs, templates/item/missile/properties.hbs) and the Armor-piercing box of a weapon (the GM's key box): the same flag, in two places.
import "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { keyFieldContext } from "../module/sheets/key-field.mjs";
import { isArmorPiercing } from "../module/rules/index.mjs";
import { FLAGS } from "../module/constants.mjs";

beforeEach(() => { globalThis.game.user = { isGM: true }; });

const item = (type, name, flags = {}) => ({ type, name, flags: { scarmark: flags } });

test("the key box of a weapon has the Armor-piercing box; the key box of a missile does not (a missile has its Bodkin box in the Missile section)", () => {
  assert.deepStrictEqual(keyFieldContext(item("weapon", "Pick"))?.armorPiercing, { name: `flags.scarmark.${FLAGS.armorPiercing}`, checked: false });
  assert.strictEqual(keyFieldContext(item("missile", "Arrow"))?.armorPiercing, null);
  assert.ok(keyFieldContext(item("missile", "Arrow")), "the key box itself is still there for the GM");
});

test("the Bodkin box shows what the rules use: the flag when it is set, else whether the name says bodkin", () => {
  assert.strictEqual(isArmorPiercing(item("missile", "Bodkin arrow")), true);
  assert.strictEqual(isArmorPiercing(item("missile", "Bodkin arrow", { armorPiercing: false })), false, "the box unticked wins over the name");
  assert.strictEqual(isArmorPiercing(item("missile", "Arrow", { armorPiercing: true })), true, "the box ticked on an arrow with another name");
  assert.strictEqual(isArmorPiercing(item("missile", "Arrow")), false);
});

test("a player has no key box at all", () => {
  globalThis.game.user = { isGM: false };
  assert.strictEqual(keyFieldContext(item("weapon", "Pick")), null);
});
