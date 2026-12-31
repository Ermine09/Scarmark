/** The rules of the workbench (config/crafting.mjs): which formulas the items on the bench make, what a craft test does with the ingredients. Pure: no Foundry globals. */
import { FORMULA_TIERS, FORMULA_TIER_DEFAULT } from "../config/index.mjs";
import { expandTags, hasSpec, isMeasuredRow, roundAmount } from "./tags.mjs";
import { stripHtml } from "./html.mjs";
import { nameKey } from "./names.mjs";

/** Whether an item on the bench is the item a row names (no name asked: any). Names are compared without regard to case. */
const isNamed = (entry, row) => !row.item || nameKey(entry.name) === nameKey(row.item);

/** Whether an item serves a row: it is the item the row names, if it names one, and it has the tags (with their parents) the row asks for, if it asks for any. `tags` are the tags of the item with their parents. */
const fits = (entry, tags, row) => isNamed(entry, row) && (!row.tag || hasSpec(tags, row.tag));

/**
 * Whether the items on the bench cover the ingredients of a formula, and which units of which items they spend. An ingredient is a tag (or several joined with +: an item must have them all, see tagSpec) and a quantity; an item also carries the parents of its tags ("iron" counts as "metal", see rules/tags.mjs); a unit of an item counts for one ingredient only. The ingredient with the fewest units on offer is served first, and from the items that carry the tag the one with the fewest tags of its own goes first, so an item that could serve several ingredients stays free for the others. Items on the bench that no ingredient needs are left alone.
 *
 * @param {{tag: string, quantity: number}[]} ingredients a row that asks for a measured substance asks for kg (rules/tags.mjs isMeasuredRow)
 * @param {{id: string, quantity: number, tags: string[], measured?: boolean, unit?: number}[]} bench the items on the bench with the units put there (a measured one: the weight of a unit in `unit`)
 * @returns {{ok: boolean, uses: {id: string, quantity: number, amount?: number}[], missing: {tag: string, quantity: number}[]}} a formula with no ingredients is never covered
 */
export function matchIngredients(ingredients, bench) {
  // A measured item (a lump, `measured` with the weight of a unit in `unit`) holds an amount in kg; any other item holds units.
  const stock = bench.map(entry => ({ id: entry.id, measured: Boolean(entry.measured), unit: entry.unit ?? 1, left: Math.max(0, entry.quantity) * (entry.measured ? entry.unit ?? 1 : 1), tags: expandTags(entry.tags), own: (entry.tags ?? []).length, name: entry.name }));
  const serves = (entry, slot) => entry.measured === isMeasuredRow(slot.tag) && fits(entry, entry.tags, slot);
  const supply = (slot) => stock.filter(entry => serves(entry, slot)).reduce((sum, entry) => sum + entry.left, 0);
  const slots = ingredients.map(slot => ({ ...slot, supply: supply(slot) })).sort((a, b) => a.supply - b.supply);
  const taken = new Map();
  const missing = [];
  for (const slot of slots) {
    let need = slot.quantity;
    const candidates = stock.filter(entry => entry.left > 1e-9 && serves(entry, slot)).sort((a, b) => a.own - b.own);
    for (const entry of candidates) {
      const take = Math.min(need, entry.left);
      entry.left = roundAmount(entry.left - take);
      need = roundAmount(need - take);
      taken.set(entry.id, (taken.get(entry.id) ?? 0) + take);
      if (need <= 1e-9) { need = 0; break; }
    }
    if (need) missing.push({ tag: slot.tag, ...(slot.item ? { item: slot.item } : {}), quantity: need });
  }
  return {
    ok: ingredients.length > 0 && !missing.length,
    uses: [...taken].map(([id, amount]) => {
      const entry = stock.find(candidate => candidate.id === id);
      return entry.measured ? { id, quantity: Math.max(1, Math.ceil(roundAmount(amount / entry.unit))), amount: roundAmount(amount) } : { id, quantity: amount };
    }),
    missing
  };
}

/**
 * What the bench offers each ingredient of a formula, for the help of the workbench: the items that serve the row (by its tags and their parents, the ones with the fewest tags of their own first), how many units of them there are, and whether that is enough. The rows are looked at one by one, so an item that two rows could use is listed in both; `matchIngredients` is what decides what is actually spent.
 *
 * @param {{tag: string, quantity: number}[]} ingredients
 * @param {{id: string, quantity: number, tags: string[]}[]} bench
 * @returns {{tag: string, quantity: number, measured: boolean, units: number, covered: boolean, have: {id: string, quantity: number}[]}[]} for a measured row the quantities are kg
 */
export function ingredientOffers(ingredients, bench) {
  return ingredients.map(row => {
    const measured = isMeasuredRow(row.tag);
    const have = bench
      .filter(entry => entry.quantity > 0 && Boolean(entry.measured) === measured && fits(entry, expandTags(entry.tags), row))
      .sort((a, b) => (a.tags ?? []).length - (b.tags ?? []).length)
      .map(entry => ({ id: entry.id, quantity: measured ? roundAmount(entry.quantity * (entry.unit ?? 1)) : entry.quantity }));
    const units = roundAmount(have.reduce((sum, entry) => sum + entry.quantity, 0));
    return { tag: row.tag, ...(row.item ? { item: row.item } : {}), quantity: row.quantity, measured, units, covered: units + 1e-9 >= row.quantity, have };
  });
}

/**
 * The tools of a formula that the bench has: a tool is an item with the tag that is on the bench and is not spent as an ingredient (a unit that an ingredient takes does not count as a tool). Each tool row takes one unit, a unit once.
 *
 * @param {{tag: string, bonus?: number, required?: boolean}[]} tools the tool rows of the formula
 * @param {{id: string, quantity: number, tags: string[]}[]} bench
 * @param {{id: string, quantity: number}[]} [spent] the units the ingredients take
 * @returns {{present: {tag: string, bonus: number, required: boolean, id: string}[], missing: {tag: string, required: boolean}[], bonus: number, ok: boolean, uses: {id: string, quantity: number}[]}} `ok` is false only when a required tool is missing; `bonus` is the sum of the bonuses of the tools present; `uses` are the units held as tools (never spent)
 */
export function matchTools(tools, bench, spent = []) {
  const left = new Map(bench.map(entry => [entry.id, Math.max(0, entry.quantity) - (spent.find(use => use.id === entry.id)?.quantity ?? 0)]));
  const present = [];
  const missing = [];
  for (const row of tools ?? []) {
    const found = bench.find(entry => (left.get(entry.id) ?? 0) > 0 && fits(entry, expandTags(entry.tags), row));
    if (found) {
      left.set(found.id, left.get(found.id) - 1);
      present.push({ tag: row.tag, ...(row.item ? { item: row.item } : {}), bonus: row.bonus ?? 0, required: Boolean(row.required), id: found.id });
    } else missing.push({ tag: row.tag, ...(row.item ? { item: row.item } : {}), required: Boolean(row.required) });
  }
  const uses = [...present.reduce((map, tool) => map.set(tool.id, (map.get(tool.id) ?? 0) + 1), new Map())].map(([id, quantity]) => ({ id, quantity }));
  return { present, missing, bonus: present.reduce((sum, tool) => sum + tool.bonus, 0), ok: !missing.some(row => row.required), uses };
}

/**
 * Whether the bench covers a formula, ingredients and tools together: what is spent, what is lacking, which tools are held and the bonus they give to the craft test.
 *
 * @param {{ingredients: object[], tools?: object[], atHand?: string[]}} formula `atHand` are the keys of the elements it needs at hand (a fire, water ...), none by default
 * @param {{id: string, quantity: number, tags: string[]}[]} bench
 * @param {string[]} [elements] the elements the player claims to have at hand
 */
export function matchFormula(formula, bench, elements = []) {
  const ingredients = matchIngredients(formula.ingredients, bench);
  const tools = matchTools(formula.tools, bench, ingredients.uses);
  const missingElements = (formula.atHand ?? []).filter(tag => !elements.includes(tag));
  return { ok: ingredients.ok && tools.ok && !missingElements.length, uses: ingredients.uses, missing: ingredients.missing, missingTools: tools.missing.filter(row => row.required), missingElements, toolsHeld: tools.present, toolUses: tools.uses, bonus: tools.bonus };
}

/**
 * How many sets of a formula the bench covers, one after the other: each set takes its ingredients out of what the sets before it left (a tool is only held, so it serves every set). Stops at the first set that is not covered.
 *
 * @param {object} formula as for matchFormula
 * @param {{id: string, quantity: number, tags: string[]}[]} bench
 * @param {string[]} elements the elements claimed
 * @param {number} limit the most sets wanted
 * @returns {{matches: object[], short: object|null}} `matches` the matchFormula of each covered set (its `uses` are what that set spends), `short` the match of the set that was not covered (null when `limit` sets are)
 */
export function craftableSets(formula, bench, elements = [], limit = 1) {
  let left = bench.map(entry => ({ ...entry }));
  const matches = [];
  while (matches.length < limit) {
    const match = matchFormula(formula, left, elements);
    if (!match.ok) return { matches, short: match };
    matches.push(match);
    left = withoutUses(left, match.uses);
  }
  return { matches, short: null };
}

/** The items after a set has spent its `uses` (copies; a measured use takes kilograms, a counted one units). */
const withoutUses = (entries, uses) => {
  const left = entries.map(entry => ({ ...entry }));
  for (const use of uses) {
    const entry = left.find(candidate => candidate.id === use.id);
    if (entry) entry.quantity = roundAmount(entry.quantity - (use.amount !== undefined ? use.amount / (entry.unit ?? 1) : use.quantity));
  }
  return left;
};

/**
 * The sets of a craft of `count` sets: the bench has to cover ONE set (the items put on it, and the tools), the other sets take the same kind of ingredients from the rest of the inventory (what the first set left of it). Stops at the first set that is not covered.
 *
 * @param {object} formula as for matchFormula
 * @param {{id: string, quantity: number, tags: string[]}[]} bench the items put on the bench
 * @param {{id: string, quantity: number, tags: string[]}[]} inventory every item of the character (the bench items are among them)
 * @param {string[]} elements the elements claimed
 * @param {number} count the sets wanted
 * @returns {{matches: object[], short: object|null}} as craftableSets
 */
export function craftableBatch(formula, bench, inventory, elements = [], count = 1) {
  const first = craftableSets(formula, bench, elements, 1);
  if (first.short || count <= 1) return first;
  const rest = craftableSets(formula, withoutUses(inventory, first.matches[0].uses), elements, count - 1);
  return { matches: [...first.matches, ...rest.matches], short: rest.short };
}

/** The rows of a formula for `count` sets: the ingredients ask `count` times as much, a tool is still one (it is only held). */
export const scaledRows = (rows, count) => rows.map(row => (row.tool ? row : { ...row, quantity: roundAmount(row.quantity * count) }));

/** The skill a tier rolls ("" for the everyday tier, which rolls nothing). */
export const tierSkill = (tier) => (FORMULA_TIERS[tier] ?? FORMULA_TIERS[FORMULA_TIER_DEFAULT]).skill;

/**
 * Whether a character may try a formula: a tier that rolls a skill needs the skill, and its value (the target of the test, before the difficulty of the formula) at the minimum of the formula.
 *
 * @param {{tier: string, minSkill: number}} formula
 * @param {number|null} skillValue the value of the skill the tier rolls; null when the character has none
 * @returns {{ok: boolean, reason?: "noSkill"|"tooLow"}}
 */
export function mayTry(formula, skillValue) {
  if (!tierSkill(formula.tier)) return { ok: true };
  if (skillValue === null || skillValue === undefined) return { ok: false, reason: "noSkill" };
  return skillValue >= formula.minSkill ? { ok: true } : { ok: false, reason: "tooLow" };
}

/**
 * What a craft test does by its outcome level: a success makes the item and spends the ingredients; a marginal failure changes nothing (the ingredients are kept, the item is not made); a critical failure spoils the ingredients. A formula that rolls nothing (everyday) always succeeds.
 *
 * @param {"cs"|"ms"|"mf"|"cf"|null} level the level of the test, null when nothing was rolled
 * @returns {{made: boolean, spends: boolean}}
 */
export function craftOutcome(level) {
  if (level === null || level === "cs" || level === "ms") return { made: true, spends: true };
  return { made: false, spends: level === "cf" };
}

/**
 * The ways to break up an item into a part with a tag (the "you can get it by breaking" list of the workbench): an item can be destroyed in several ways (a white flag into rags and a stick, or into a whole cloth and a stick), so each way whose parts include one that carries the tag (or a tag that has it as a parent) is a source of its own, with everything that way gives. The most units of the tag first, then by name.
 *
 * @param {string} tag
 * @param {{id: string, name: string, parts: {name: string, quantity: number, type?: string, tags: string[]}[]}[]} items the items with parts, each part with its way (`type`, "" is the plain one) and the tags of the item it was made from
 * @returns {{id: string, name: string, type: string, units: number, gives: {name: string, quantity: number}[]}[]} `type` is the way, `gives` all the parts of that way, `units` how many of them carry the tag
 */
export function breakSources(tag, items) {
  const wayOf = (part) => String(part.type ?? "").trim();
  return items
    .flatMap(item => [...new Set(item.parts.map(wayOf))].map(type => {
      const parts = item.parts.filter(part => wayOf(part) === type);
      const units = parts.filter(part => hasSpec(expandTags(part.tags), tag)).reduce((sum, part) => sum + part.quantity, 0);
      return { id: item.id, name: item.name, type, units, gives: parts.map(part => ({ name: part.name, quantity: part.quantity })) };
    }))
    .filter(source => source.units > 0)
    .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name) || a.type.localeCompare(b.type));
}

/**
 * The lines of the own-way bench: stacks of the inventory with completely the same properties (name, picture, tags, value, weight, notes) are one line, so three stacks of 3 Thread are "Thread 9 / 9". A weighed item counts in kilograms, any other in units. Pure.
 *
 * @param {{id: string, name: string, img?: string, tags: string[], max: number, put: number, value?: number, weight?: number, notes?: string, measured?: boolean, unit?: number}[]} stacks the items of the inventory with the units put on the bench (0 for none; a weighed item: the lumps)
 * @returns {{ids: string[], caps: number[], name: string, img: string, tags: string[], value: number, weight: number, notes: string, measured: boolean, unit: number, put: number, max: number}[]} the lines in the order of their first stack; `caps` is what each stack holds
 */
export function benchLines(stacks) {
  const lines = new Map();
  for (const stack of stacks ?? []) {
    const measured = Boolean(stack.measured);
    const unit = measured ? stack.unit ?? 1 : 1;
    const notes = stripHtml(stack.notes);
    const key = JSON.stringify([stack.name, stack.img ?? "", [...stack.tags].sort(), stack.value ?? 0, stack.weight ?? 0, notes, measured]);
    const line = lines.get(key) ?? { ids: [], caps: [], name: stack.name, img: stack.img ?? "", tags: stack.tags, value: stack.value ?? 0, weight: stack.weight ?? 0, notes, measured, unit, put: 0, max: 0 };
    line.ids.push(stack.id);
    line.caps.push(roundAmount(stack.max * unit));
    line.put = roundAmount(line.put + stack.put * unit);
    line.max = roundAmount(line.max + stack.max * unit);
    lines.set(key, line);
  }
  return [...lines.values()];
}

/**
 * A total put over the stacks of a line, one after another (each up to what it holds); more than the stacks hold is cut to what they hold. Pure.
 *
 * @param {number[]} caps what each stack holds
 * @param {number} total the units (kg) to put
 * @returns {number[]} what goes on each stack
 */
export function spreadOver(caps, total) {
  let left = Math.max(0, Number(total) || 0);
  return caps.map(cap => {
    const take = Math.min(cap, left);
    left = roundAmount(left - take);
    return roundAmount(take);
  });
}

/**
 * The chips of one slot of the bench: items of the same name are one chip with their units added up ("3x Nitě", not three chips "1x Nitě"); its cross takes one unit off the last of them. Pure.
 *
 * @param {{id: string, quantity: number}[]} entries the items on the bench that serve the slot
 * @param {(id: string) => string} nameOf the name an item is shown by
 * @param {boolean} measured whether the amounts are kilograms
 * @returns {{id: string, name: string, amount: string}[]}
 */
export function mergedChips(entries, nameOf, measured = false) {
  const groups = new Map();
  for (const entry of entries ?? []) {
    const name = nameOf(entry.id);
    const group = groups.get(name) ?? { name, quantity: 0 };
    groups.set(name, { name, id: entry.id, quantity: group.quantity + Number(entry.quantity) });
  }
  return [...groups.values()].map(group => ({ id: group.id, name: group.name, amount: measured ? `${roundAmount(group.quantity)} kg` : `${group.quantity}x` }));
}
