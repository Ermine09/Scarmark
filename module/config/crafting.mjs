/**
 * Crafting (since 1.5.4): a formula is an item that says which ingredients (by tag, rules/tags.mjs) make which item. Its tier says who can use it: an everyday formula (a torch, a rag, a poor fishing rod) is known to everybody; a handicraft formula (a blueprint) and an alchemy formula are known only to a character that owns the item, and roll the skill of their tier.
 */

/** The item type of a formula. */
export const FORMULA_ITEM_TYPE = "formula";

/** The tiers of a formula: the label, and the key of the skill that is rolled ("" = none). */
export const FORMULA_TIERS = {
  everyday: { label: "SCARMARK.Formula.tierEveryday", skill: "" },
  handicraft: { label: "SCARMARK.Formula.tierHandicraft", skill: "handicraft" },
  alchemy: { label: "SCARMARK.Formula.tierAlchemy", skill: "alchemy" }
};
export const FORMULA_TIER_DEFAULT = "everyday";

/** The bonus or penalty of the craft test of a formula, added to the target of the d100 test. */
export const FORMULA_DIFFICULTY = { min: -100, max: 100 };

/** The elements a character may claim at the workbench: a condition of a formula that is no item (a fire to melt lead, water, light, darkness; a forge is left out for now). The key is stored on a formula, the label is shown. The player ticks the elements at hand, the chat card says what was claimed and the GM reviews it. */
export const CRAFT_ELEMENTS = {
  fire: "SCARMARK.Workbench.element.fire",
  water: "SCARMARK.Workbench.element.water",
  light: "SCARMARK.Workbench.element.light",
  dark: "SCARMARK.Workbench.element.dark"
};

/** The most sets of a formula the workbench makes in one go (the number field of the Outline). */
export const CRAFT_MAX_COUNT = 99;
