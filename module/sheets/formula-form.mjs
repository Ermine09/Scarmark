/** The form of a formula sheet: the tier, the ingredient rows (a tag and a quantity each), the tool rows (a tag, a bonus and whether it is required), the element rows (a fire, water or a forge that must be at hand) and the result (picked from the library or named by hand). */
import { FORMULA_TIERS, FORMULA_TIER_DEFAULT, FORMULA_DIFFICULTY, CRAFT_ELEMENTS } from "../config/index.mjs";
import { normalizeSpec, specAlternatives, TAG_VOCABULARY, generalTags, defaultRowQuantity, isMeasuredRow } from "../rules/index.mjs";
import { openAddMenu, openSearchMenu } from "./effect-menu.mjs";
import { listItemLibrary, librarySnapshot, libraryTags } from "../helpers/item-library.mjs";
import { warn } from "../helpers/notify.mjs";
import { localizer } from "../helpers/i18n.mjs";

const T = localizer("SCARMARK.Formula");

/** The context of the sheet: the tier roll-down, the ingredient rows, whether the tier rolls a skill (then the minimum skill and the difficulty show) and whether the result carries the data of an item. */
export function formulaContext(item, editable) {
  const system = item.system;
  const tier = FORMULA_TIERS[system.tier] ?? FORMULA_TIERS[FORMULA_TIER_DEFAULT];
  return {
    tierOptions: Object.entries(FORMULA_TIERS).map(([value, { label }]) => ({ value, label, selected: value === system.tier })),
    ingredientRows: system.ingredients.map((row, index) => ({ ...row, index })),
    toolRows: (system.tools ?? []).map((row, index) => ({ ...row, index })),
    elementRows: (system.atHand ?? []).map((row, index) => ({ ...row, index, options: Object.entries(CRAFT_ELEMENTS).map(([value, label]) => ({ value, label, selected: value === row.tag })) })),
    needsSkill: Boolean(tier.skill),
    difficultyLimits: FORMULA_DIFFICULTY,
    hasResultData: Boolean(system.resultData?.type),
    editableFormula: editable
  };
}

/** The ingredients of a submitted form (an object of rows by index, or an array) as a list with the tags normalized; the rows that came with no id keep none. */
export const normalizedIngredients = (rows) => Object.values(rows).map(row => ({ ...row, tag: normalizeSpec(row.tag) }));

/** The tool rows of a submitted form, tags normalized; `required` as a boolean. */
export const normalizedTools = (rows) => Object.values(rows).map(row => ({ ...row, tag: normalizeSpec(row.tag), required: Boolean(row.required) }));

/** The element rows of a submitted form as a list (an object of rows by index, or an array). */
export const normalizedElements = (rows) => Object.values(rows);

/** The click on Add element: a blank row (a fire). */
async function onAddElement() {
  const rows = foundry.utils.deepClone(this.document._source.system.atHand ?? []);
  rows.push({ id: foundry.utils.randomID(), tag: Object.keys(CRAFT_ELEMENTS)[0] });
  await this.document.update({ "system.atHand": rows });
}

/** The click on the bin of an element row. */
async function onDeleteElement(event, target) {
  const index = Number(target.closest("[data-element-index]")?.dataset.elementIndex);
  const rows = foundry.utils.deepClone(this.document._source.system.atHand ?? []);
  if (!rows.splice(index, 1).length) return;
  await this.document.update({ "system.atHand": rows });
}


/** The click on the bin of a tool row. */
async function onDeleteTool(event, target) {
  const index = Number(target.closest("[data-tool-index]")?.dataset.toolIndex);
  const rows = foundry.utils.deepClone(this.document._source.system.tools ?? []);
  if (!rows.splice(index, 1).length) return;
  await this.document.update({ "system.tools": rows });
}

/** The groups of the Add menu of a row: the tags of the vocabulary by axis (the tool ones first for a tool row), the tags the library carries that the vocabulary lacks, then the library items by compendium. A tag entry has the uuid "tag:<tag>". */
async function tagGroups(tool) {
  const axes = Object.entries(TAG_VOCABULARY);
  if (tool) axes.sort(([a], [b]) => (b === "tool") - (a === "tool"));
  const known = new Set([...Object.values(TAG_VOCABULARY).flat(), ...generalTags()]);
  const label = (axis) => game.i18n.localize(`SCARMARK.Parts.tagGroup.${axis}`);
  const groups = [...axes, ["general", generalTags()]].map(([axis, tags]) => ({ label: label(axis), entries: tags.map(tag => ({ uuid: `tag:${tag}`, name: tag })) }));
  const other = (await libraryTags()).filter(tag => !known.has(tag));
  if (other.length) groups.push({ label: T("otherTags"), entries: other.map(tag => ({ uuid: `tag:${tag}`, name: tag })) });
  return groups;
}

/** The items of the library an Add item menu offers. */
const itemGroups = () => listItemLibrary({ type: "gear" });

/** What a pick of the row menu stands for: `{ tag, item, quantity }`. A tag of the vocabulary is itself; a library item is that item by name (`item`), with no tag: only an item of that name serves the row, whatever tags it has. Null when the item can no longer be found (a notice was shown). */
async function rowOfPick(uuid) {
  if (uuid.startsWith("tag:")) return { tag: uuid.slice(4), item: "", quantity: defaultRowQuantity(uuid.slice(4)) };
  const data = await librarySnapshot(uuid);
  if (!data) return void warn("SCARMARK.AddMenu.itemMissing");
  return { tag: "", item: data.name, quantity: 1 };
}

/** The click on Add ingredient or Add tool: a menu with a search field. A tag of the vocabulary makes a row of that tag; a library item makes a row that asks for that very item; the blank entry makes an empty row to type in. */
async function addRowFrom(sheet, target, tool, kind) {
  const field = tool ? "tools" : "ingredients";
  const pick = async (uuid) => {
    const row = uuid === null ? { tag: "", item: "", quantity: 1 } : await rowOfPick(uuid);
    if (!row) return;
    const rows = foundry.utils.deepClone(sheet.document._source.system[field] ?? []);
    rows.push(tool ? { id: foundry.utils.randomID(), tag: row.tag, item: row.item, bonus: 0, required: false } : { id: foundry.utils.randomID(), tag: row.tag, item: row.item, quantity: row.quantity });
    await sheet.document.update({ [`system.${field}`]: rows });
  };
  const cls = tool ? "tool-add-menu" : "ingredient-add-menu";
  if (kind === "item") return openSearchMenu(sheet, target, { groups: await itemGroups(), cls, onPick: (uuid) => (uuid ? pick(uuid) : undefined) });
  openSearchMenu(sheet, target, { blankLabel: T("addBlankRow"), groups: await tagGroups(tool), images: false, cls, onPick: pick });
}

/**
 * The tag field of every ingredient and tool row opens the same menu on a click, to change the tag without typing; its blank entry puts the cursor in the field for typing. The quantity of an ingredient stays, unless the change is between a counted row and a measured one (1 kg of wax would be a trap): then it becomes the default of the new kind.
 *
 * @param {ApplicationV2} sheet the formula sheet, after it rendered
 */
export function wireTagPickers(sheet) {
  for (const input of sheet.element.querySelectorAll('.formula-row input[type="text"][name$=".tag"]')) {
    const tool = Boolean(input.closest("[data-tool-index]"));
    const rowElement = input.closest(tool ? "[data-tool-index]" : "[data-ingredient-index]");
    const index = Number(tool ? rowElement.dataset.toolIndex : rowElement.dataset.ingredientIndex);
    input.addEventListener("click", async (event) => {
      if (document.activeElement === input && input.dataset.typing) return;
      event.preventDefault();
      const field = tool ? "tools" : "ingredients";
      openSearchMenu(sheet, input, {
        blankLabel: T("typeTag"),
        groups: [...(await tagGroups(tool)), ...(await itemGroups())],
        images: false,
        cls: tool ? "tool-add-menu" : "ingredient-add-menu",
        onPick: async (uuid) => {
          if (uuid === null) { input.dataset.typing = "true"; return void input.focus(); }
          const row = await rowOfPick(uuid);
          if (!row) return;
          const rows = foundry.utils.deepClone(sheet.document._source.system[field] ?? []);
          if (!rows[index]) return;
          const before = rows[index].tag;
          // a tag of the vocabulary is added to the ones the row already asks for (an ingredient can ask for solid + fuel), or taken away when it is there; an item is put in the item field of the row
          if (uuid.startsWith("tag:")) {
            // the tag goes in (or out of) the last alternative of the row; the alternatives before it stay
            const alternatives = specAlternatives(before);
            const have = alternatives.pop() ?? [];
            const next = have.includes(row.tag) ? have.filter(tag => tag !== row.tag) : [...have, row.tag];
            rows[index].tag = [...alternatives, next].filter(alternative => alternative.length).map(alternative => alternative.join("+")).join("|");
            if (!rows[index].tag) rows[index].tag = row.tag;
          } else rows[index].item = row.item;
          if (!tool && isMeasuredRow(before) !== isMeasuredRow(rows[index].tag)) rows[index].quantity = defaultRowQuantity(rows[index].tag);
          await sheet.document.update({ [`system.${field}`]: rows });
        }
      });
    });
    input.addEventListener("blur", () => delete input.dataset.typing);
  }
}

/** The clicks on Add tag / Add item of the tools and of the ingredients. */
function onAddToolTag(event, target) { return addRowFrom(this, target, true, "tag"); }
function onAddToolItem(event, target) { return addRowFrom(this, target, true, "item"); }
function onAddIngredientTag(event, target) { return addRowFrom(this, target, false, "tag"); }
function onAddIngredientItem(event, target) { return addRowFrom(this, target, false, "item"); }

/** The click on the bin of an ingredient row. */
async function onDeleteIngredient(event, target) {
  const index = Number(target.closest("[data-ingredient-index]")?.dataset.ingredientIndex);
  const rows = foundry.utils.deepClone(this.document._source.system.ingredients ?? []);
  if (!rows.splice(index, 1).length) return;
  await this.document.update({ "system.ingredients": rows });
}

/** The click on Pick the result: a library item becomes the result (its data is kept), the blank entry leaves a result that is only a name. */
async function onPickResult(event, target) {
  const pick = async (uuid) => {
    if (!uuid) return;
    const data = await librarySnapshot(uuid);
    if (!data) return warn("SCARMARK.AddMenu.itemMissing");
    // "==" replaces the whole object: resultData is a required field, so it cannot be deleted, and a plain update would merge the new item into the old one
    await this.document.update({ "system.result.name": data.name, "system.result.source": uuid, "system.==resultData": data });
  };
  openAddMenu(this, target, { blankLabel: T("resultBlank"), groups: await listItemLibrary({ type: "gear" }), cls: "result-add-menu", onPick: async (uuid) => (uuid ? pick(uuid) : this.document.update({ "system.result.source": "", "system.==resultData": {} })) });
}

/** The click on the cross of the result: forget the item kept for it (the name stays). */
async function onClearResult() {
  await this.document.update({ "system.result.source": "", "system.==resultData": {} });
}

/** The click actions of the sheet, for DEFAULT_OPTIONS.actions. */
export const FORMULA_ACTIONS = { addIngredientTag: onAddIngredientTag, addIngredientItem: onAddIngredientItem, deleteIngredient: onDeleteIngredient, addToolTag: onAddToolTag, addToolItem: onAddToolItem, deleteTool: onDeleteTool, addElement: onAddElement, deleteElement: onDeleteElement, pickResult: onPickResult, clearResult: onClearResult };
