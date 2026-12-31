// Every data-action in the sheet templates has a handler on the sheets, and every handler is a function.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ScarmarkActorSheetBase from "../module/sheets/actor-sheet-base.mjs";
import ScarmarkCharacterSheet from "../module/sheets/actor-character-sheet.mjs";
import ScarmarkContainerActorSheet from "../module/sheets/actor-container-sheet.mjs";
import ScarmarkShopActorSheet from "../module/sheets/actor-shop-sheet.mjs";
import ScarmarkItemSheetBase from "../module/sheets/item-sheet-base.mjs";
import ScarmarkWeaponSheet from "../module/sheets/item-weapon-sheet.mjs";
import ScarmarkTraitSheet from "../module/sheets/item-trait-sheet.mjs";
import { ActionsPanelMixin } from "../module/sheets/actions/action-panel.mjs";
import ScarmarkArmorSheet from "../module/sheets/item-armor-sheet.mjs";
import ScarmarkInjurySheet from "../module/sheets/item-injury-sheet.mjs";
import ScarmarkSkillSheet from "../module/sheets/item-skill-sheet.mjs";
import ScarmarkContainerSheet from "../module/sheets/item-container-sheet.mjs";
import ScarmarkGearSheet from "../module/sheets/item-gear-sheet.mjs";
import ScarmarkPotionSheet from "../module/sheets/item-potion-sheet.mjs";
import ScarmarkActionSheet from "../module/sheets/item-action-sheet.mjs";
import ScarmarkRegionItemSheet from "../module/sheets/item-region-sheet.mjs";
import ScarmarkFormulaSheet from "../module/sheets/item-formula-sheet.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (name.endsWith(".hbs")) yield path;
  }
}

const actionsIn = (dir) => new Set([...walk(join(ROOT, dir))].flatMap(file => [...readFileSync(file, "utf8").matchAll(/data-action="(\w+)"/g)].map(m => m[1])));
const handlers = (...sheets) => new Set(sheets.flatMap(sheet => Object.keys(sheet.DEFAULT_OPTIONS.actions ?? {})));

test("actor sheets: every handler is a function", () => {
  for (const [name, handler] of Object.entries(ScarmarkActorSheetBase.DEFAULT_OPTIONS.actions)) assert.strictEqual(typeof handler, "function", name);
  assert.strictEqual(Object.keys(ScarmarkActorSheetBase.DEFAULT_OPTIONS.actions).length, 54);
});

test("actor templates: every data-action has a handler on the actor sheets", () => {
  const known = handlers(ScarmarkActorSheetBase, ScarmarkCharacterSheet, ScarmarkContainerActorSheet, ScarmarkShopActorSheet);
  // The portrait (editImage) and the header controls are ApplicationV2 built-ins or handled above; item rows inside chest and gear lists use the same names.
  assert.deepStrictEqual([...actionsIn("templates/actor")].filter(name => !known.has(name)).sort(), []);
});

test("item templates: every data-action has a handler on the item sheets", () => {
  // The item sheets get the actions of the Actions panel from its mixin (ApplicationV2 merges DEFAULT_OPTIONS down the class chain), and the Effects tab uses one of them (updateFromLibrary).
  const known = handlers(ActionsPanelMixin(class {}), ScarmarkItemSheetBase, ScarmarkArmorSheet, ScarmarkInjurySheet, ScarmarkSkillSheet, ScarmarkContainerSheet, ScarmarkActionSheet, ScarmarkGearSheet, ScarmarkPotionSheet, ScarmarkRegionItemSheet, ScarmarkFormulaSheet);
  assert.deepStrictEqual([...actionsIn("templates/item")].filter(name => !known.has(name)).sort(), []);
});

test("closing an item sheet puts it back on its first tab, so the next opening starts on Properties", () => {
  // The stub has no Foundry parent class; the real one closes the window.
  const parent = Object.getPrototypeOf(ScarmarkItemSheetBase.prototype);
  parent._onClose ??= () => {};
  for (const Sheet of [ScarmarkItemSheetBase, ScarmarkWeaponSheet]) {
    const sheet = Object.create(Sheet.prototype);
    sheet.tabGroups = { primary: "actions" };
    Sheet.prototype._onClose.call(sheet, {});
    assert.strictEqual(sheet.tabGroups.primary, "details");
  }
  const trait = Object.create(ScarmarkTraitSheet.prototype);
  trait.tabGroups = {};
  ScarmarkTraitSheet.prototype._onClose.call(trait, {});
  assert.deepStrictEqual(trait.tabGroups, {});
});
