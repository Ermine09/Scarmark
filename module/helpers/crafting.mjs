/**
 * The workflows of the workbench (sheets/workbench.mjs is its window): the formulas a character knows, the craft test and what it does to the inventory, and the request a player sends the GM for something no formula covers. The rules are rules/crafting.mjs.
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { FORMULA_ITEM_TYPE, CRAFT_ELEMENTS, FORMULA_TIERS } from "../config/index.mjs";
import { craftableBatch, destroyWaysOf, mayTry, craftOutcome, tierSkill, partItemData, madeItemData, skillRoll, itemNames, specLabel, isMeasuredItem, isMeasuredRow, afterTaking, lumpOf, wholeValue, roundAmount } from "../rules/index.mjs";
import { libraryGroups } from "./packs.mjs";
import { listItemLibrary, copyLibraryItem } from "./item-library.mjs";
import { skillsOf } from "./skills.mjs";
import { rollD100, skillTarget, skillTestTitle } from "./dice/shared.mjs";
import { findSkillByName } from "./skills.mjs";
import { speak, testBlock, cardHtml, cardLine, cardBlock, cardList, cardText, actorName } from "./chat.mjs";
import { setItemQuantity } from "./inventory.mjs";
import { gmIds, whisperGMsAnd } from "./gm-relay.mjs";
import { wireShopCard } from "./shop-cards.mjs";
import { esc, escAttr } from "./escape.mjs";
import { fieldValue, fieldNumber } from "./form-fields.mjs";
import { warn, fail } from "./notify.mjs";
import { localizer } from "./i18n.mjs";
import { askYesNo } from "./confirm.mjs";

const T = localizer("SCARMARK.Workbench");

/** The tier whose formulas every character knows (config/crafting.mjs). */
const EVERYDAY = "everyday";

/** A formula as the window and the rules read it: plain data, whatever document it came from. `owned`: the character has the item; the everyday ones of the library are known to everybody. */
function formulaView(item, owned) {
  const system = item.system;
  return {
    uuid: item.uuid,
    name: item.name,
    img: item.img,
    owned,
    tier: system.tier,
    ingredients: system.ingredients.map(row => ({ tag: row.tag, item: row.item ?? "", quantity: row.quantity })),
    tools: (system.tools ?? []).map(row => ({ tag: row.tag, item: row.item ?? "", bonus: row.bonus, required: row.required })),
    atHand: (system.atHand ?? []).map(row => row.tag),
    result: { name: system.result.name, quantity: system.result.quantity },
    resultData: system.resultData ?? {},
    minSkill: system.minSkill,
    difficulty: system.difficulty
  };
}

/** The everyday formulas of the library: the items of the world and the ones in the compendiums (every character knows them). */
async function everydayLibrary() {
  const world = game.items.filter(item => item.type === FORMULA_ITEM_TYPE && item.system.tier === EVERYDAY);
  const groups = await libraryGroups("Item", { fields: ["type", "system.tier"], accept: entry => entry.type === FORMULA_ITEM_TYPE && entry.system?.tier === EVERYDAY });
  const packed = await Promise.all(groups.flatMap(group => group.entries).map(entry => fromUuid(entry.uuid)));
  return [...world, ...packed.filter(Boolean)];
}

/** Read the everyday formulas once, early: the first opening of the workbench reads every item compendium, which took long enough after a reload that the button seemed to do nothing. A failure is only logged; the window reads them again. */
export const warmFormulaLibrary = () => everydayLibrary().catch(error => console.warn("Scarmark | the formula library could not be read ahead", error));

/** "3x name" for more than one, the bare name for one. */
export const counted = (name, quantity) => (quantity > 1 ? `${quantity}x ${name}` : name);

/** An amount of a measured substance: "0.1 kg wax". */
export const weighed = (name, amount) => `${amount} kg ${name}`;

/** What a row asks for, by name: the item ("Candle"), the item with its tags ("Candle (wax)"), or the tags alone. */
export const rowName = (tag, item = "") => (item ? (tag ? `${item} (${specLabel(tag)})` : item) : specLabel(tag));

/** One ingredient row as a player reads it: "2x cord", or "0.1 kg fuel" for a row that asks for a measured substance. */
export const rowText = (tag, quantity, item = "") => (isMeasuredRow(tag) ? weighed(rowName(tag, item), quantity) : counted(rowName(tag, item), quantity));

/** One tool row of a formula: "knife +10", with a "?" when the formula can be made without it. */
export const toolText = (row) => `${rowName(row.tag, row.item)}${row.bonus ? ` ${row.bonus > 0 ? "+" : ""}${row.bonus}` : ""}${row.required ? "" : "?"}`;

/** The text of the ingredients of a formula (as formulaView): "stick, 2x cord | Tools: knife +10? | Elements: Fire". */
const ingredientsText = (formula) => {
  const tools = formula.tools.map(toolText);
  const elements = formula.atHand.length ? ` | ${T("elements")}: ${elementsText(formula.atHand)}` : "";
  return formula.ingredients.map(row => rowText(row.tag, row.quantity, row.item)).join(", ") + (tools.length ? ` | ${T("tools")}: ${tools.join(", ")}` : "") + elements;
};

/** What the Gear tab shows of the formulas a character owns, by item id: the kind (everyday, handicraft, alchemy) and the text of the ingredients. */
export const formulaRows = (items) => Object.fromEntries(items.map(item => {
  const formula = formulaView(item, true);
  return [item.id, { tier: game.i18n.localize(FORMULA_TIERS[formula.tier]?.label ?? ""), text: ingredientsText(formula) }];
}));

/** The formulas a character knows: the ones they own, and the everyday ones of the library (a formula of the same name and tier is listed once, the owned one first). */
export async function knownFormulas(actor) {
  const owned = actor.items.filter(item => item.type === FORMULA_ITEM_TYPE).map(item => formulaView(item, true));
  const library = (await everydayLibrary()).map(item => formulaView(item, false));
  const seen = new Set();
  return [...owned, ...library].filter(formula => {
    const key = `${formula.tier}|${formula.name.toLowerCase()}`;
    return seen.has(key) ? false : seen.add(key);
  });
}

/** One item of the inventory as the bench reads it: the units put on it, how many there are, its tags. Only the items that have tags (gear) can be put on the bench; anything else gives null. */
export function benchEntryOf(item, units) {
  if (!Array.isArray(item?.system?.tags)) return null;
  const max = Math.max(0, item.system.quantity);
  const measured = isMeasuredItem(item.system.tags);
  // a weighed item may be put in part: its units are lumps, a fraction of one is allowed
  const put = measured ? Math.max(units, 1e-4) : Math.max(1, units);
  return { id: item.id, name: item.name, img: item.img, tags: item.system.tags, max, quantity: Math.min(put, max), value: Number(item.system.value) || 0, weight: Number(item.system.weight) || 0, notes: item.system.description ?? "", ...(measured ? { measured, unit: Number(item.system.weight) || 0 } : {}) };
}

/** The whole inventory of the character as a bench (every unit of every item with tags): what a formula picks its ingredients from when the window fills the bench for it. */
export function inventoryAsBench(actor) {
  return actor.items.map(item => benchEntryOf(item, item.system?.quantity ?? 0)).filter(entry => entry && entry.max > 0);
}

/** The names of elements ("fire, water") as the window and the cards say them. */
const elementsText = (keys) => keys.map(key => game.i18n.localize(CRAFT_ELEMENTS[key] ?? key)).join(", ");

/** The items of the character that have parts, as the rule breakSources reads them: each part with its way of destroying and the tags of the item it was made from (kept in partData), and the ways of the item with the names they are shown by. */
export function breakableViews(actor) {
  return actor.items
    .filter(item => Array.isArray(item.system?.parts) && item.system.parts.length)
    .map(item => ({ id: item.id, name: item.name, ways: destroyWaysOf({ parts: item.system.parts, actions: item.system.actions }), parts: item.system.parts.map(part => ({ name: part.name, quantity: part.quantity, type: part.type, tags: item.system.partData?.[part.id]?.system?.tags ?? [] })) }));
}

/** The value (the target of the test, before modifiers) of the skill a tier rolls; null for a tier that rolls nothing or a character without the skill. */
export const tierSkillValue = (actor, tier) => (tierSkill(tier) ? (findSkillByName(actor, tierSkill(tier))?.system.esl ?? null) : null);

/** Spend units of items: [{id, quantity}] of the actor; a use with an `amount` (kg) takes only that much of a measured item, which becomes one lump of what is left (and is gone when nothing is). */
async function spendUses(actor, uses) {
  for (const use of uses) {
    const item = actor.items.get(use.id);
    if (!item) continue;
    if (use.amount === undefined) { await setItemQuantity(item, item.system.quantity - use.quantity); continue; }
    const left = afterTaking(item.system, use.amount);
    if (left) await item.update({ "system.quantity": left.quantity, "system.weight": left.weight, "system.value": left.value });
    else await actor.deleteEmbeddedDocuments("Item", [item.id]);
  }
}

/** Put the result of a formula in the inventory: a copy of the item kept with it, or a plain item of its name. */
async function createResult(actor, formula, sets = 1) {
  const kept = Object.keys(formula.resultData).length ? formula.resultData : undefined;
  const name = formula.result.name || kept?.name || formula.name;
  const data = partItemData({ name, quantity: formula.result.quantity * sets }, kept);
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  return created;
}

/** Tell the user what the bench lacks for a formula (the first of: ingredients, tools, elements). */
function warnNotCovered(match) {
  if (match.missing.length) return warn("SCARMARK.Workbench.notCovered");
  if (match.missingTools.length) return warn("SCARMARK.Workbench.noTool", { what: match.missingTools.map(row => rowName(row.tag, row.item)).join(", ") });
  return warn("SCARMARK.Workbench.noElement", { what: elementsText(match.missingElements) });
}

/** The skill tests of a craft of `count` sets, rolled together: `[{ level, rolls, test }]`, one for each set (the outcome level, the dice and the test block of the card); nothing is rolled for a tier that rolls nothing (level null). Null (with the notice why) when the character lacks the skill. */
async function rollCraftTests(actor, formula, match, modifier, skillId, count) {
  if (!tierSkill(formula.tier)) return Array.from({ length: count }, () => ({ level: null, rolls: [], test: "" }));
  const skill = (skillId && skillsOf(actor).find(entry => entry.id === skillId)) || findSkillByName(actor, tierSkill(formula.tier));
  const verdict = mayTry(formula, skill?.system.esl ?? null);
  if (!verdict.ok) {
    warn(`SCARMARK.Workbench.${verdict.reason}`, { skill: skill?.name ?? tierSkill(formula.tier), min: formula.minSkill });
    return null;
  }
  const target = skillTarget(actor, skill, formula.difficulty + modifier + match.bonus);
  const rolled = await Promise.all(Array.from({ length: count }, () => rollD100(target, actor, skillRoll(...itemNames(skill)))));
  return rolled.map((result, index) => ({ level: result.level, rolls: [result.roll], test: testBlock({ title: count > 1 ? `${skillTestTitle(formula.name)} (${index + 1}/${count})` : skillTestTitle(formula.name), target, roll: result.roll.total, level: result.level, note: result.note }) }));
}

/** The units spent by several sets as one list: the same item once, its units (and kg, for a measured one) added up. */
const mergedUses = (uses) => [...uses.reduce((map, use) => {
  const sum = map.get(use.id);
  map.set(use.id, sum ? { id: use.id, quantity: sum.quantity + use.quantity, ...(sum.amount !== undefined ? { amount: Math.round((sum.amount + use.amount) * 10000) / 10000 } : {}) } : { ...use });
  return map;
}, new Map()).values()];

/**
 * Craft a formula from the items on the bench: a tier that rolls a skill rolls it (its target is the skill value, the difficulty of the formula and the modifier of the player), and the outcome decides what happens (rules/crafting.mjs craftOutcome); the everyday tier just succeeds. The card says what was made.
 *
 * @param {Actor} actor
 * @param {object} formula as formulaView
 * @param {{id: string, quantity: number, tags: string[]}[]} bench
 * @param {number} [modifier] the bonus or penalty the player added
 * @param {string[]} [elements] the elements the player claims to have at hand (a formula that needs one is refused without it; the card says what was claimed, for the GM to review)
 * @param {string} [skillId] the id of the skill to roll instead of the one of the tier ("" is the skill of the tier); a formula that rolls nothing ignores it
 * @param {number} [count] how many sets to make: each is its own test (all rolled together) with its own ingredients
 * @returns {Promise<boolean>} whether an item was made
 */
export async function craft(actor, formula, bench, modifier = 0, elements = [], skillId = "", count = 1) {
  const { matches, short } = craftableBatch(formula, bench, inventoryAsBench(actor), elements, count);
  if (short) return void warnNotCovered(short);
  const tests = await rollCraftTests(actor, formula, matches[0], modifier, skillId, count);
  if (!tests) return false;
  const outcomes = tests.map(tested => craftOutcome(tested.level));
  const made = outcomes.filter(outcome => outcome.made).length;
  const spoiled = outcomes.filter(outcome => outcome.spends && !outcome.made).length;
  const uses = mergedUses(matches.filter((match, index) => outcomes[index].spends).flatMap(match => match.uses));
  // what is spent is named before it goes: an item used up is gone from the character
  const spent = uses.map(use => ({ name: actor.items.get(use.id)?.name ?? "", quantity: use.quantity, amount: use.amount })).filter(row => row.name);
  await spendUses(actor, uses);
  const name = formula.result.name || formula.name;
  const created = made ? await createResult(actor, formula, made) : null;
  // the whole action is one card: what happened, the elements claimed, the rolls, what was spent and what was made
  const sentence = made ? "madeSay" : spoiled ? "spoiledSay" : "keptSay";
  const list = (title, rows) => (rows.length ? cardBlock(title, cardList(rows.map(row => `${row.amount !== undefined ? `${row.amount} kg` : `${row.quantity}x`} ${esc(row.name)}`))) : "");
  const body = cardLine(cardText(`SCARMARK.Workbench.${sentence}`, { actor: actorName(actor.name), item: name }))
    + (count > 1 ? cardLine(T("batchSay", { made, count, spoiled, kept: count - made - spoiled })) : "")
    + (formula.atHand.length ? cardLine(cardText("SCARMARK.Workbench.claimed", { actor: actorName(actor.name), elements: elementsText(formula.atHand) })) : "")
    + tests.map(tested => tested.test).join("")
    + list(T("cardSpent"), spent)
    + list(T("cardMade"), created ? [{ name: created.name, quantity: created.system.quantity ?? formula.result.quantity * made }] : []);
  await speak(actor, cardHtml({ cls: "craft-card", body }), { rolls: tests.flatMap(tested => tested.rolls) });
  return made > 0;
}

/** The lines of the items a request lists: "2x Rope (cord, rope)". */
const itemLines = (entries) => entries.map(entry => `<li>${entry.measured && entry.unit ? `${roundAmount(entry.quantity * entry.unit)} kg` : `${entry.quantity}x`} ${esc(entry.name)}${entry.tags.length ? ` <em>(${esc(entry.tags.join(", "))})</em>` : ""}</li>`).join("");

/**
 * Send the GM a request for something no formula covers: the items put together, what the player is trying to achieve and, when asked for, a skill roll made at once (the GM may take it or ignore it). The card is whispered to the GMs and the player; nothing is spent until the GM says so (the buttons of the card, wireRequestCard).
 *
 * @param {Actor} actor
 * @param {{id: string, name: string, quantity: number, tags: string[]}[]} bench
 * @param {{message: string, roll: boolean, skillId: string, modifier: number, elements?: string[], extras?: {text: string, quantity: number}[], tools?: {name: string, quantity: number, tags: string[]}[]}} request `elements` are the elements the player ticked, `extras` the things listed that are no item of the inventory and `tools` the items held and not spent: all are shown on the card for the GM to review
 */
export async function requestToGM(actor, bench, { message, itemName = "", roll, skillId, modifier, elements = [], extras = [], tools = [] }) {
  if (!bench.length && !extras.length) return void warn("SCARMARK.Workbench.emptyBench");
  const rolls = [];
  let test = "";
  if (roll) {
    const skill = skillsOf(actor).find(entry => entry.id === skillId);
    if (!skill) return void warn("SCARMARK.Workbench.noSkillPicked");
    const target = skillTarget(actor, skill, modifier);
    const rolled = await rollD100(target, actor, skillRoll(...itemNames(skill)));
    rolls.push(rolled.roll);
    test = testBlock({ title: skillTestTitle(skill.name), target, roll: rolled.roll.total, level: rolled.level, note: rolled.note });
  }
  const body = cardLine(`<strong>${esc(T("tryingTo"))}</strong> ${esc(message) || `<em>${esc(T("noMessage"))}</em>`}`)
    + (itemName.trim() ? cardLine(`<strong>${esc(T("itemNameLabel"))}</strong> ${esc(itemName.trim())}`) : "")
    + (bench.length ? cardBlock(T("itemsOnBench"), `<ul class="wb-request-items">${itemLines(bench)}</ul>`) : "")
    + (extras.length ? cardBlock(T("extrasOnBench"), `<ul class="wb-request-items">${extras.map(extra => `<li>${extra.quantity}x ${esc(extra.text)}</li>`).join("")}</ul>`) : "")
    + (tools.length ? cardBlock(T("toolsOnBench"), `<ul class="wb-request-items">${itemLines(tools)}</ul>`) : "")
    + (elements.length ? cardLine(`<strong>${esc(T("claimedLabel"))}</strong> ${esc(elementsText(elements))}`) : "")
    + test;
  const buttons = ["consume", "give", ...(bench.length ? ["createItem"] : []), "close"].map(action => `<button type="button" data-sm-craft="${action}">${esc(T(`gm.${action}`))}</button>`).join("");
  const flag = { actorUuid: actor.uuid, itemName: itemName.trim(), uses: bench.map(entry => (entry.measured && entry.unit ? { id: entry.id, quantity: Math.max(1, Math.ceil(entry.quantity)), amount: roundAmount(entry.quantity * entry.unit), name: entry.name } : { id: entry.id, quantity: entry.quantity, name: entry.name })), done: "" };
  await speak(actor, cardHtml({ cls: "craft-request", title: esc(T("requestTitle")), body, buttons }), { rolls, flags: { [SYSTEM_ID]: { [FLAGS.craftRequest]: flag } }, whisper: whisperGMsAnd(game.user.id) });
  ui.notifications.info(T(gmIds().length ? "sent" : "sentNoGM"));
}

/** The dialog of the GM that gives an item for a request: one from the library of gear, or a plain one by name, and how many. Returns { uuid, name, quantity } or null. */
async function askWhatToGive() {
  const groups = await listItemLibrary({ type: "gear" });
  const options = groups.map(group => `<optgroup label="${escAttr(group.label)}">${group.entries.map(entry => `<option value="${escAttr(entry.uuid)}">${esc(entry.name)}</option>`).join("")}</optgroup>`).join("");
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("gm.giveTitle") },
    content: `<div class="form-group"><label>${esc(T("gm.giveFrom"))}</label><select name="uuid"><option value="">${esc(T("gm.giveBlank"))}</option>${options}</select></div><div class="form-group"><label>${esc(T("gm.giveName"))}</label><input type="text" name="name" /></div><div class="form-group"><label>${esc(T("gm.giveQuantity"))}</label><input type="number" name="quantity" value="1" min="1" step="1" /></div>`,
    ok: { label: T("gm.give"), callback: (event, button) => ({ uuid: fieldValue(button.form, "uuid", ""), name: fieldValue(button.form, "name", "").trim(), quantity: Math.max(1, Math.round(fieldNumber(button.form, "quantity", 1))) }) },
    rejectClose: false
  });
  return answer ?? null;
}

/** The GM gives the item of a request to the character: a library item (its quantity set) or a plain item of the name typed. */
async function giveItem(actor) {
  const what = await askWhatToGive();
  if (!what) return false;
  if (what.uuid) {
    const created = await copyLibraryItem(actor, what.uuid);
    if (!created) {
      warn("SCARMARK.AddMenu.itemMissing");
      return false;
    }
    await created.update({ "system.quantity": what.quantity });
  } else {
    if (!what.name) {
      warn("SCARMARK.Workbench.gm.needName");
      return false;
    }
    await actor.createEmbeddedDocuments("Item", [partItemData({ name: what.name, quantity: what.quantity }, undefined)]);
  }
  return true;
}

/** The parts of a made item from the items a request lists: what the character still has of them (`entries`, as the rule madeItemData reads them) and how many units of each are used up (`used`). */
function benchEntries(actor, uses) {
  const entries = [];
  const used = [];
  for (const use of uses) {
    const item = actor.items.get(use.id);
    if (!item) continue;
    const snapshot = item.toObject();
    for (const key of ["_id", "_stats", "folder", "ownership", "sort"]) delete snapshot[key];
    const units = Math.max(1, Math.min(use.quantity, item.system.quantity));
    const measured = isMeasuredItem(item.system.tags);
    // a part of a lump: the part of the weight and, in proportion, of the value
    const lump = lumpOf({ quantity: item.system.quantity, weight: item.system.weight, value: item.system.value });
    const part = measured && use.amount !== undefined && lump.amount > 0 ? Math.min(use.amount, lump.amount) : null;
    if (part !== null) {
      snapshot.system.quantity = 1;
      snapshot.system.weight = part;
      snapshot.system.value = wholeValue(lump.value * (part / lump.amount));
    }
    entries.push({ id: foundry.utils.randomID(), name: item.name, quantity: part !== null ? 1 : units, weight: part !== null ? part : Number(item.system.weight) || 0, value: part !== null ? snapshot.system.value : Number(item.system.value) || 0, measured, snapshot, source: item.flags?.core?.sourceId ?? "" });
    used.push({ id: item.id, quantity: units });
  }
  return { entries, used };
}

/** The name of the item a request makes: the one the player gave, else the GM is asked (empty when the GM cancels). */
async function itemNameOf(flag) {
  const given = (flag.itemName ?? "").trim();
  if (given) return given;
  return await foundry.applications.api.DialogV2.prompt({
    window: { title: T("gm.createTitle") },
    content: `<div class="form-group"><label>${esc(T("gm.giveName"))}</label><input type="text" name="name" autofocus /></div>`,
    ok: { label: T("gm.createItem"), callback: (event, button) => fieldValue(button.form, "name", "").trim() },
    rejectClose: false
  });
}

/**
 * The GM makes the item of a request: named as the player named it (the GM is asked when no name came), its parts are the items that were on the bench, its weight and value follow from them (the value is a whole number, rounded down). The items used are spent.
 */
async function makeItem(actor, flag) {
  const { entries, used } = benchEntries(actor, flag.uses);
  if (!entries.length) return void warn("SCARMARK.Workbench.gm.nothingLeft");
  const name = await itemNameOf(flag);
  if (!name) return false;
  // an item of that name in the library is made from the library: the GM is told, and may still cancel
  const groups = await listItemLibrary({ type: "gear" });
  const known = groups.flatMap(group => group.entries).find(entry => entry.name.trim().toLowerCase() === name.toLowerCase());
  let created;
  if (known) {
    const go = await askYesNo({ title: T("gm.createTitle"), text: T("gm.inLibrary", { name: known.name }) });
    if (!go) return false;
    created = await copyLibraryItem(actor, known.uuid);
    if (!created) return void warn("SCARMARK.AddMenu.itemMissing");
  } else {
    [created] = await actor.createEmbeddedDocuments("Item", [madeItemData(name, entries)]);
  }
  await spendUses(actor, used);
  await speak(actor, cardHtml({ cls: "craft-card", body: cardLine(cardText("SCARMARK.Workbench.gm.madeSay", { actor: actorName(actor.name), item: created.name })) }), {});
  return true;
}

/** A button of a request card: what the GM chose. */
async function answerRequest(message, flag, action) {
  const actor = await fromUuid(flag.actorUuid);
  if (!actor) return void warn("SCARMARK.Workbench.gm.gone");
  if (action === "consume") await spendUses(actor, flag.uses);
  else if (action === "give" && !(await giveItem(actor))) return;
  else if (action === "createItem" && !(await makeItem(actor, flag))) return;
  await message.setFlag(SYSTEM_ID, FLAGS.craftRequest, { ...flag, done: action });
}

/** Wire the buttons of a request card (renderChatMessageHTML): only a GM sees them, and they are gone once one was pressed (the card then says what was done). */
export const wireRequestCard = (message, element) => wireShopCard(message, element, {
  flagKey: FLAGS.craftRequest,
  attribute: "data-sm-craft",
  emphasize: false,
  doneLine: (flag) => T(`gm.done.${flag.done}`),
  answer: (card, flag, action) => answerRequest(card, flag, action).catch(error => fail("craft request", "SCARMARK.Workbench.failed", error))
});
