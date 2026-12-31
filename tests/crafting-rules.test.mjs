// The rules of the workbench (rules/crafting.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { matchIngredients, matchTools, matchFormula, mayTry, craftOutcome, tierSkill, breakSources, ingredientOffers, craftableSets, scaledRows, mergedChips, craftableBatch, benchLines, spreadOver } from "../module/rules/crafting.mjs";

const entry = (id, quantity, ...tags) => ({ id, quantity, tags });

test("matchIngredients: the tags and quantities are covered, the items that are not needed are left alone", () => {
  const rod = [{ tag: "stick", quantity: 1 }, { tag: "cord", quantity: 1 }, { tag: "needle", quantity: 1 }];
  const bench = [entry("a", 1, "stick"), entry("b", 2, "cord"), entry("c", 1, "needle"), entry("d", 1, "rock")];
  const result = matchIngredients(rod, bench);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(Object.fromEntries(result.uses.map(u => [u.id, u.quantity])), { a: 1, b: 1, c: 1 });
  assert.deepStrictEqual(result.missing, []);
});

test("matchIngredients: what is lacking is told, by tag", () => {
  const result = matchIngredients([{ tag: "cord", quantity: 3 }, { tag: "stick", quantity: 1 }], [entry("b", 2, "cord")]);
  assert.strictEqual(result.ok, false);
  assert.deepStrictEqual(result.missing.sort((a, b) => a.tag.localeCompare(b.tag)), [{ tag: "cord", quantity: 1 }, { tag: "stick", quantity: 1 }]);
});

test("matchIngredients: a unit counts for one ingredient only, and an item of several tags goes to the ingredient that has no other", () => {
  const both = entry("x", 1, "cord", "thread");
  const onlyCord = entry("y", 1, "cord");
  const result = matchIngredients([{ tag: "cord", quantity: 1 }, { tag: "thread", quantity: 1 }], [onlyCord, both]);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(Object.fromEntries(result.uses.map(u => [u.id, u.quantity])), { x: 1, y: 1 });
  assert.strictEqual(matchIngredients([{ tag: "cord", quantity: 2 }], [both]).ok, false);
});

test("matchIngredients: a formula without ingredients is never covered; an empty bench covers nothing", () => {
  assert.strictEqual(matchIngredients([], [entry("a", 1, "stick")]).ok, false);
  assert.strictEqual(matchIngredients([{ tag: "stick", quantity: 1 }], []).ok, false);
});

test("mayTry: everyday needs no skill; the others need the skill at the minimum of the formula", () => {
  assert.deepStrictEqual(mayTry({ tier: "everyday", minSkill: 0 }, null), { ok: true });
  assert.deepStrictEqual(mayTry({ tier: "handicraft", minSkill: 40 }, null), { ok: false, reason: "noSkill" });
  assert.deepStrictEqual(mayTry({ tier: "handicraft", minSkill: 40 }, 39), { ok: false, reason: "tooLow" });
  assert.deepStrictEqual(mayTry({ tier: "alchemy", minSkill: 40 }, 40), { ok: true });
  assert.strictEqual(tierSkill("alchemy"), "alchemy");
  assert.strictEqual(tierSkill("everyday"), "");
});

test("craftOutcome: success makes it, a marginal failure keeps everything, a critical failure spoils the ingredients", () => {
  assert.deepStrictEqual(craftOutcome(null), { made: true, spends: true });
  assert.deepStrictEqual(craftOutcome("cs"), { made: true, spends: true });
  assert.deepStrictEqual(craftOutcome("ms"), { made: true, spends: true });
  assert.deepStrictEqual(craftOutcome("mf"), { made: false, spends: false });
  assert.deepStrictEqual(craftOutcome("cf"), { made: false, spends: true });
});

test("matchIngredients: an item serves an ingredient that asks for a parent of its tag, and the exact tag is served first", () => {
  const bench = [{ id: "a", quantity: 1, tags: ["iron", "scrap"] }, { id: "b", quantity: 1, tags: ["bronze"] }];
  const result = matchIngredients([{ tag: "metal", quantity: 2 }], bench);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(matchIngredients([{ tag: "iron", quantity: 1 }, { tag: "metal", quantity: 1 }], bench).ok, true);
  assert.strictEqual(matchIngredients([{ tag: "iron", quantity: 2 }], bench).ok, false);
});

test("matchTools: a tool on the bench is held, never spent, and a unit an ingredient takes is not a tool", () => {
  const formula = { ingredients: [{ tag: "stick", quantity: 1 }], tools: [{ tag: "hammer", bonus: 10, required: false }] };
  const held = matchFormula(formula, [entry("a", 1, "stick"), entry("h", 1, "hammer")]);
  assert.strictEqual(held.ok, true);
  assert.deepStrictEqual(held.uses, [{ id: "a", quantity: 1 }]);
  assert.strictEqual(held.bonus, 10);
  assert.deepStrictEqual(held.toolUses, [{ id: "h", quantity: 1 }]);
  const spentAsIngredient = matchFormula({ ingredients: [{ tag: "hammer", quantity: 1 }], tools: [{ tag: "hammer", bonus: 5 }] }, [entry("h", 1, "hammer")]);
  assert.strictEqual(spentAsIngredient.toolsHeld.length, 0);
  assert.strictEqual(spentAsIngredient.bonus, 0);
});

test("matchTools: an optional tool only helps, a required one is needed", () => {
  const optional = { ingredients: [{ tag: "stick", quantity: 1 }], tools: [{ tag: "knife", bonus: 15, required: false }] };
  const required = { ingredients: [{ tag: "stick", quantity: 1 }], tools: [{ tag: "knife", bonus: 0, required: true }] };
  const bench = [entry("a", 1, "stick")];
  assert.strictEqual(matchFormula(optional, bench).ok, true);
  assert.strictEqual(matchFormula(optional, bench).bonus, 0);
  const lacking = matchFormula(required, bench);
  assert.strictEqual(lacking.ok, false);
  assert.deepStrictEqual(lacking.missingTools, [{ tag: "knife", required: true }]);
  assert.strictEqual(matchFormula(required, [...bench, entry("k", 1, "knife")]).ok, true);
});

test("matchTools: tools add up, a single unit serves one tool row only, and a parent tag counts", () => {
  const rows = [{ tag: "knife", bonus: 10 }, { tag: "knife", bonus: 10 }];
  assert.strictEqual(matchTools(rows, [entry("k", 1, "knife")]).bonus, 10);
  assert.strictEqual(matchTools(rows, [entry("k", 2, "knife")]).bonus, 20);
  assert.strictEqual(matchTools([{ tag: "metal", bonus: 5 }], [entry("s", 1, "steel")]).bonus, 5);
});

test("matchFormula: an element the formula needs must be claimed, and it is told when it is not", () => {
  const bullet = { ingredients: [{ tag: "lead", quantity: 1 }], tools: [], atHand: ["fire"] };
  const bench = [entry("a", 1, "lead")];
  const without = matchFormula(bullet, bench);
  assert.strictEqual(without.ok, false);
  assert.deepStrictEqual(without.missingElements, ["fire"]);
  assert.strictEqual(matchFormula(bullet, bench, ["fire", "water"]).ok, true);
  assert.strictEqual(matchFormula({ ingredients: bullet.ingredients }, bench).ok, true, "a formula with no elements asks for none");
});

test("breakSources: the items whose parts carry the tag (a parent tag counts), the most units first", () => {
  const kit = { id: "k", name: "Fishing kit", parts: [{ name: "Fish hook", quantity: 3, tags: ["steel", "hook"] }, { name: "Lead sinker", quantity: 3, tags: ["lead"] }] };
  const lamp = { id: "l", name: "Lantern", parts: [{ name: "Wick", quantity: 1, tags: ["string"] }] };
  const sinkers = { id: "s", name: "Weight", parts: [{ name: "Lead bar", quantity: 5, tags: ["lead"] }] };
  assert.deepStrictEqual(breakSources("lead", [kit, lamp, sinkers]).map(source => [source.id, source.units]), [["s", 5], ["k", 3]]);
  assert.deepStrictEqual(breakSources("metal", [kit]).map(source => [source.id, source.units]), [["k", 6]]);
  assert.deepStrictEqual(breakSources("lead", [lamp]), []);
  assert.deepStrictEqual(breakSources("lead", [{ id: "x", name: "Bare", parts: [] }]), []);
});

test("breakSources: an item that can be broken up in several ways is a source for each way that gives the tag, with everything that way gives", () => {
  const flag = { id: "f", name: "White flag", parts: [
    { name: "Cloth scrap", quantity: 3, type: "", tags: ["cloth", "scrap"] },
    { name: "Stick", quantity: 1, type: "", tags: ["wood", "handle"] },
    { name: "Cloth panel", quantity: 1, type: "whole cloth", tags: ["cloth", "plate"] },
    { name: "Stick", quantity: 1, type: "whole cloth", tags: ["wood", "handle"] }
  ] };
  const cloth = breakSources("cloth", [flag]);
  assert.deepStrictEqual(cloth.map(source => [source.type, source.units]), [["", 3], ["whole cloth", 1]]);
  assert.deepStrictEqual(cloth[0].gives, [{ name: "Cloth scrap", quantity: 3 }, { name: "Stick", quantity: 1 }]);
  assert.deepStrictEqual(breakSources("handle", [flag]).map(source => [source.type, source.units]), [["", 1], ["whole cloth", 1]]);
  assert.deepStrictEqual(breakSources("plate", [flag]).map(source => source.type), ["whole cloth"]);
});

test("matchIngredients: a row of several tags (cloth+strip) is served only by an item that has all of them, and a scrap of cloth is left alone", () => {
  const bench = [entry("scrap", 3, "cloth", "scrap"), entry("rag", 1, "cloth", "strip")];
  const result = matchIngredients([{ tag: "cloth+strip", quantity: 1 }], bench);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.uses, [{ id: "rag", quantity: 1 }]);
  const lacking = matchIngredients([{ tag: "cloth+strip", quantity: 2 }], bench);
  assert.deepStrictEqual(lacking.missing, [{ tag: "cloth+strip", quantity: 1 }]);
  assert.strictEqual(matchIngredients([{ tag: "cloth+strip", quantity: 1 }], [entry("scrap", 3, "cloth", "scrap")]).ok, false);
});

test("matchTools and breakSources: a tool row or a part with several tags needs all of them", () => {
  const formula = { ingredients: [{ tag: "stick", quantity: 1 }], tools: [{ tag: "steel+knife", required: true }] };
  assert.strictEqual(matchFormula(formula, [entry("a", 1, "stick"), entry("k", 1, "iron", "knife")]).ok, false);
  assert.strictEqual(matchFormula(formula, [entry("a", 1, "stick"), entry("k", 1, "steel", "knife")]).ok, true);
  const items = [{ id: "i", name: "Flag", parts: [{ name: "Rag", quantity: 2, tags: ["cloth", "strip"] }, { name: "Scrap", quantity: 1, tags: ["cloth", "scrap"] }] }];
  assert.strictEqual(breakSources("cloth+strip", items)[0].units, 2);
  assert.strictEqual(breakSources("cloth", items)[0].units, 3);
});

test("ingredientOffers: each ingredient lists what serves it, by tags and parents, and whether it is enough (a measured row in kg)", () => {
  const lump = (id, units, unit, ...tags) => ({ id, quantity: units, tags, measured: true, unit });
  const bench = [lump("oil", 1, 0.5, "oil"), lump("wax", 2, 0.1, "wax"), entry("rag", 1, "cloth", "strip"), entry("none", 0, "oil")];
  const [fuel, liquid, solid, rag, cloth] = ingredientOffers([{ tag: "fuel", quantity: 0.6 }, { tag: "liquid+fuel", quantity: 1 }, { tag: "solid+fuel", quantity: 0.1 }, { tag: "cloth+strip", quantity: 1 }, { tag: "cloth+scrap", quantity: 1 }], bench);
  assert.deepStrictEqual(fuel.have.map(have => have.id), ["oil", "wax"]);
  assert.deepStrictEqual([fuel.measured, fuel.units, fuel.covered], [true, 0.7, true]);
  assert.deepStrictEqual([liquid.units, liquid.covered], [0.5, false]);
  assert.deepStrictEqual(solid.have, [{ id: "wax", quantity: 0.2 }]);
  assert.strictEqual(rag.covered, true);
  assert.deepStrictEqual([cloth.have, cloth.covered], [[], false]);
});

test("matchIngredients: a measured row takes only the amount it asks for from the lumps, and a counted item never serves it", () => {
  const lump = (id, amount, ...tags) => ({ id, quantity: 1, tags, measured: true, unit: amount });
  const bench = [lump("a", 0.5, "wax"), lump("b", 0.3, "oil"), entry("stick", 3, "wax")];
  const some = matchIngredients([{ tag: "fuel", quantity: 0.1 }], bench);
  assert.strictEqual(some.ok, true);
  assert.deepStrictEqual(some.uses.map(use => [use.id, use.amount]), [["a", 0.1]]);
  const both = matchIngredients([{ tag: "fuel", quantity: 0.7 }], bench);
  assert.deepStrictEqual(both.uses.map(use => [use.id, use.amount]).sort(), [["a", 0.5], ["b", 0.2]]);
  const short = matchIngredients([{ tag: "wax", quantity: 0.6 }], bench);
  assert.strictEqual(short.ok, false);
  assert.deepStrictEqual(short.missing, [{ tag: "wax", quantity: 0.1 }]);
  assert.strictEqual(matchIngredients([{ tag: "stick", quantity: 3 }], bench).ok, false);
});

test("a row that names an item: only an item of that name serves it, whatever its tags; with tags too, both must fit", () => {
  const candle = { id: "c", name: "Svíce", quantity: 1, tags: [] };
  const wax = { id: "w", name: "Vosk", quantity: 1, tags: ["wax"] };
  const named = matchIngredients([{ tag: "", item: "svíce", quantity: 1 }, { tag: "mineral", quantity: 1 }], [candle, { id: "g", name: "Perla", quantity: 1, tags: ["mineral"] }]);
  assert.strictEqual(named.ok, true);
  assert.strictEqual(matchIngredients([{ tag: "", item: "Svíce", quantity: 1 }], [wax]).ok, false);
  assert.strictEqual(matchIngredients([{ tag: "wax", item: "Svíce", quantity: 1 }], [candle]).ok, false);
  assert.deepStrictEqual(matchIngredients([{ tag: "", item: "Svíce", quantity: 1 }], [wax]).missing, [{ tag: "", item: "Svíce", quantity: 1 }]);
  assert.strictEqual(matchTools([{ tag: "", item: "Svíce", required: true }], [candle]).ok, true);
});

test("scaledRows: the ingredients ask for count times as much, a tool stays one", () => {
  const rows = [{ tag: "string", quantity: 2 }, { tag: "oil", quantity: 0.1 }, { tag: "hammer", quantity: 1, tool: true }];
  assert.deepStrictEqual(scaledRows(rows, 3).map(row => row.quantity), [6, 0.3, 1]);
  assert.deepStrictEqual(scaledRows(rows, 1), rows);
});

test("craftableSets: each set takes its ingredients out of what the sets before it left, a tool serves every set, and it stops at the first set that is not covered", () => {
  const formula = { ingredients: [{ tag: "string", quantity: 2 }], tools: [{ tag: "hammer", required: true }] };
  const bench = [entry("a", 3, "string"), entry("b", 4, "string"), entry("h", 1, "hammer")];
  const three = craftableSets(formula, bench, [], 3);
  assert.strictEqual(three.matches.length, 3);
  assert.strictEqual(three.short, null);
  const many = craftableSets(formula, bench, [], 5);
  assert.strictEqual(many.matches.length, 3);
  assert.strictEqual(many.short.ok, false);
  assert.deepStrictEqual(many.short.missing, [{ tag: "string", quantity: 1 }]);
  assert.strictEqual(craftableSets(formula, [entry("a", 5, "string")], [], 2).matches.length, 0);
  assert.strictEqual(bench[0].quantity, 3);
});

test("craftableSets: a measured substance is taken by weight from the lumps, set after set", () => {
  const formula = { ingredients: [{ tag: "oil", quantity: 0.2 }], tools: [] };
  const lump = { id: "o", quantity: 1, tags: ["oil"], measured: true, unit: 0.5 };
  assert.strictEqual(craftableSets(formula, [lump], [], 9).matches.length, 2);
});

test("matchIngredients: a row with alternatives is served by an item of any of them, and a thread of cloth is neither", () => {
  const torch = [{ tag: "cloth+scrap|cloth+strip", quantity: 2 }];
  const bench = [entry("scrap", 1, "cloth", "scrap"), entry("strip", 1, "cloth", "strip"), entry("thread", 5, "cloth", "thread")];
  const made = matchIngredients(torch, bench);
  assert.strictEqual(made.ok, true);
  assert.deepStrictEqual(made.uses.map(use => use.id).sort(), ["scrap", "strip"]);
  assert.strictEqual(matchIngredients(torch, [bench[2]]).ok, false);
});

test("mergedChips: items of one name are one chip with their units added up, the cross belongs to the last of them", () => {
  const names = { a: "Nitě", b: "Nitě", c: "Nitě", d: "Šňůra" };
  const chips = mergedChips([{ id: "a", quantity: 1 }, { id: "b", quantity: 1 }, { id: "d", quantity: 2 }, { id: "c", quantity: 3 }], id => names[id]);
  assert.deepStrictEqual(chips, [{ id: "c", name: "Nitě", amount: "5x" }, { id: "d", name: "Šňůra", amount: "2x" }]);
});

test("mergedChips: measured amounts are added up in kilograms and rounded, nothing gives no chips", () => {
  assert.deepStrictEqual(mergedChips([{ id: "a", quantity: 0.1 }, { id: "b", quantity: 0.2 }], () => "Vosk", true), [{ id: "b", name: "Vosk", amount: "0.3 kg" }]);
  assert.deepStrictEqual(mergedChips([], () => "x"), []);
  assert.deepStrictEqual(mergedChips(undefined, () => "x"), []);
});

test("craftableBatch: the bench covers one set, the other sets take the same ingredients from the inventory", () => {
  const twine = { ingredients: [{ tag: "thread", quantity: 3 }], tools: [], atHand: [], tier: "everyday" };
  const bench = [entry("a", 3, "thread")];
  const full = [entry("a", 3, "thread"), entry("b", 40, "thread")];
  const made = craftableBatch(twine, bench, full, [], 12);
  assert.strictEqual(made.short, null);
  assert.strictEqual(made.matches.length, 12);
  assert.strictEqual(made.matches.flatMap(match => match.uses).reduce((sum, use) => sum + use.quantity, 0), 36);
  const poor = craftableBatch(twine, bench, [entry("a", 3, "thread"), entry("b", 20, "thread")], [], 12);
  assert.strictEqual(poor.matches.length, 7);
  assert.ok(poor.short);
});

test("craftableBatch: a bench that does not cover one set makes nothing, however much the inventory holds; one set needs only the bench", () => {
  const twine = { ingredients: [{ tag: "thread", quantity: 3 }], tools: [], atHand: [], tier: "everyday" };
  const lots = [entry("a", 1, "thread"), entry("b", 99, "thread")];
  const none = craftableBatch(twine, [entry("a", 1, "thread")], lots, [], 5);
  assert.strictEqual(none.matches.length, 0);
  assert.ok(none.short);
  assert.strictEqual(craftableBatch(twine, [entry("a", 3, "thread")], [entry("a", 3, "thread")], [], 1).matches.length, 1);
});

const stack = (id, max, put, extra = {}) => ({ id, name: "Nitě", img: "n.png", tags: ["thread", "cloth"], max, put, value: 2, weight: 0.01, notes: "", ...extra });

test("benchLines: stacks with completely the same properties are one line, any difference keeps them apart", () => {
  const lines = benchLines([stack("a", 3, 3), stack("b", 3, 1), stack("c", 3, 0, { value: 5 }), stack("d", 3, 0, { notes: "<p>Zašpiněné</p>" }), stack("e", 3, 0, { tags: ["cloth", "thread"], notes: "" })]);
  assert.strictEqual(lines.length, 3);
  assert.deepStrictEqual(lines[0].ids, ["a", "b", "e"]);
  assert.deepStrictEqual([lines[0].put, lines[0].max], [4, 9]);
  assert.deepStrictEqual(lines[1].ids, ["c"]);
  assert.strictEqual(lines[2].notes, "Zašpiněné");
});

test("benchLines: a weighed item counts in kilograms, its lumps added up", () => {
  const wax = (id, put) => ({ id, name: "Vosk", tags: ["wax"], max: 1, put, value: 10, weight: 0.2, measured: true, unit: 0.2 });
  const [line] = benchLines([wax("a", 0.5), wax("b", 0)]);
  assert.deepStrictEqual([line.put, line.max, line.measured], [0.1, 0.4, true]);
  assert.deepStrictEqual(line.caps, [0.2, 0.2]);
  assert.deepStrictEqual(benchLines(undefined), []);
});

test("spreadOver: a total fills the stacks one after another and is cut to what they hold", () => {
  assert.deepStrictEqual(spreadOver([3, 3, 3], 7), [3, 3, 1]);
  assert.deepStrictEqual(spreadOver([3, 3], 99), [3, 3]);
  assert.deepStrictEqual(spreadOver([0.2, 0.2], 0.25), [0.2, 0.05]);
  assert.deepStrictEqual(spreadOver([3], 0), [0]);
});
