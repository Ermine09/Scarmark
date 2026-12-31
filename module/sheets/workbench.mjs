/**
 * The workbench window of a character (the hammer among the token tools, foundry/workbench.mjs). The craft tabs: a roll-down of the formulas the character knows, a help for the formula picked (what the inventory has of each ingredient and tool, and which items can be broken up into it), the bench with a slot for each ingredient and tool (filled from the inventory, by drop or by the roll-down of the slot), the skill and modifier of the craft test, the elements (a fire, water) the player claims to have at hand and one Craft button. The own-way tab: a free bench, extra things in words, tools, elements, a name and the words of the request to the GM. The rules are rules/crafting.mjs, the workflows helpers/crafting.mjs.
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { FORMULA_TIERS, CRAFT_ELEMENTS, CRAFT_MAX_COUNT } from "../config/index.mjs";
import { ingredientOffers, breakSources, mayTry, tierSkill, craftableSets, scaledRows, mergedChips, benchLines, spreadOver } from "../rules/index.mjs";
import { counted, weighed, rowText, toolText, knownFormulas, benchEntryOf, inventoryAsBench, breakableViews, tierSkillValue, craft, requestToGM } from "../helpers/crafting.mjs";
import { destroyItem } from "../helpers/destroy.mjs";
import { skillsOf } from "../helpers/skills.mjs";
import { listItemLibrary } from "../helpers/item-library.mjs";
import { findSkillByName } from "../helpers/skills.mjs";
import { warn, fail } from "../helpers/notify.mjs";
import { localizer } from "../helpers/i18n.mjs";
import { makeAccessible } from "./a11y.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const T = localizer("SCARMARK.Workbench");

/** The windows that are open, by the id of the actor: a second click on the hammer brings the window of the same character to the front. */
const OPEN = new Map();

/** The name of a way of breaking up an item as the button shows it: the item, and after a colon the name of the way when it is not the plain one ("White flag: into rags"). */
const wayName = (source, views) => {
  const label = views.find(view => view.id === source.id)?.ways.find(way => way.type === source.type)?.label;
  return source.type && label ? `${source.name}: ${label}` : source.name;
};

/** The words of a row of a formula, as the help and the slots show them: a tool as its own text, an ingredient by its tag, quantity and item (`source` is the row, or the offer made for it, which holds the same three). */
const describeRow = (row, source = row) => (row.tool ? toolText(row) : rowText(source.tag, source.quantity, source.item));

/** Several items that are the same (the same name and way, giving the same parts) show as one button; it breaks up the first of them. */
const uniqueSources = (sources) => sources.filter((source, index) => sources.findIndex(other => other.name === source.name && other.gives === source.gives) === index);


/** The tabs of the window and the tiers of formulas each shows ("own": no formulas, a request to the GM). */
const WORKBENCH_TABS = {
  alchemy: { label: "SCARMARK.Workbench.tabAlchemy", tiers: ["alchemy"] },
  craft: { label: "SCARMARK.Workbench.tabCraft", tiers: ["everyday", "handicraft"] },
  own: { label: "SCARMARK.Workbench.tabOwn", tiers: [] }
};

class WorkbenchWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "workbench"],
    position: { width: 720, height: 680 },
    window: { icon: "fa-solid fa-hammer", resizable: true },
    actions: { benchTab: WorkbenchWindow.#onTab, removeItem: WorkbenchWindow.#onRemoveItem, removeUnit: WorkbenchWindow.#onRemoveUnit, removeTool: WorkbenchWindow.#onRemoveTool, craft: WorkbenchWindow.#onCraft, send: WorkbenchWindow.#onSend, breakItem: WorkbenchWindow.#onBreak, addExtra: WorkbenchWindow.#onAddExtra, removeExtra: WorkbenchWindow.#onRemoveExtra, countStep: WorkbenchWindow.#onCountStep }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/workbench.hbs` } };

  #actor;
  /** the tab shown (a key of WORKBENCH_TABS); each tab holds its own bench, tools, elements, extras, picked formula and craft settings, kept in #saved while another tab is shown */
  #tab = "alchemy";
  #saved = {};
  /** item id -> the units of it on the bench */
  #bench = new Map();
  /** the items held as tools on the own-way tab (they are listed on the request and never spent): item ids */
  #tools = new Set();
  /** the elements the player ticked (keys of CRAFT_ELEMENTS) */
  #elements = new Set();
  /** things the player lists for a request that are no item of the inventory: [{text, quantity}] */
  #extras = [];
  /** the uuid of the formula picked in the knowledge list (its help is shown) */
  #selected = "";
  /** how many sets of the picked formula are made in one go (1 at least) */
  #count = 1;
  /** what the player typed, kept over the redraws */
  #form = { message: "", itemName: "", roll: false, skillId: "", modifier: 0 };
  /** how a craft is rolled: the id of the skill that replaces the one of the formula ("" keeps it) and the modifier */
  #craft = { skillId: "", modifier: 0 };
  #hooks = [];
  /** the names of the gear of the library, offered to the name field (loaded once) */
  #libraryNames = null;
  /** a break up is running: a second click meanwhile must not break up another item */
  #breaking = false;

  constructor(actor, options = {}) {
    super(options);
    this.#actor = actor;
  }

  get title() {
    return T("title", { name: this.#actor.name });
  }

  /** The name of an item of the inventory ("" when it is gone). */
  #nameOf(id) {
    return this.#actor.items.get(id)?.name ?? "";
  }

  /** The bench entries of the items held in `held` (a Map of item id to units, or a Set of ids that count one unit), as far as they are still in the inventory: an item that is gone or has fewer units now is dropped from `held` or lowered. */
  #liveEntries(held) {
    const entries = [];
    for (const [id, units] of held instanceof Map ? held : Array.from(held, id => [id, 1])) {
      const entry = benchEntryOf(this.#actor.items.get(id), units);
      if (entry) entries.push(entry);
      else held.delete(id);
    }
    return entries;
  }

  /** The items on the bench with their units, as far as they are still in the inventory. */
  #benchEntries() {
    return this.#liveEntries(this.#bench);
  }

  /** The lines of the own-way bench: the inventory with stacks of completely the same properties as one line (see benchLines). */
  #lines() {
    return benchLines(inventoryAsBench(this.#actor).map(entry => ({ ...entry, put: this.#bench.get(entry.id) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name)));
  }

  /** What hovering over a line of the bench tells: name, tags, value, weight, notes. */
  #tipOf(line) {
    const rows = [line.name, line.tags.length ? `${T("colTags")}: ${line.tags.join(", ")}` : "", `${T("tipValue")}: ${line.value}`, `${T("tipWeight")}: ${line.weight} kg`, line.notes ? `${T("tipNotes")}: ${line.notes}` : ""];
    return rows.filter(Boolean).join("\n");
  }

  /** Put `total` (units, or kg of a weighed item) of the line that has the item `id` on the bench, over its stacks one after another; 0 takes the line off. */
  #setLine(id, total) {
    const line = this.#lines().find(entry => entry.ids.includes(id));
    if (!line) return;
    const amounts = spreadOver(line.caps, total);
    line.ids.forEach((stackId, index) => {
      if (amounts[index] > 0) this.#bench.set(stackId, line.measured ? amounts[index] / line.unit : amounts[index]);
      else this.#bench.delete(stackId);
    });
    this.render();
  }

  /** The formula picked, as far as the tab lists it. */
  #pickedOf(formulas) {
    return formulas.find(entry => entry.uuid === this.#selected) ?? null;
  }

  /** The rows of a formula made `count` times: its ingredients (each `count` times as much) and its tools (a tool is one unit that is only held). */
  static #rowsOf(formula, count = 1) {
    return scaledRows([...formula.ingredients, ...formula.tools.map(row => ({ ...row, quantity: 1, tool: true }))], count);
  }

  /** What an inventory holds of a row as one text: stacks of the same name are added up ("9x Nit", not "3x Nit, 3x Nit, 3x Nit"). */
  #haveText(entries, measured) {
    const totals = new Map();
    for (const entry of entries) {
      const name = this.#nameOf(entry.id);
      if (name) totals.set(name, (totals.get(name) ?? 0) + entry.quantity);
    }
    return [...totals].map(([name, quantity]) => (measured ? weighed : counted)(name, Math.round(quantity * 10000) / 10000)).join(", ");
  }

  /** What the inventory has of each ingredient and tool of the picked formula and, for what it lacks, the items that can be broken up into it; no rows when no formula is picked. A line reads "what you have" or "Nic takového nemáš." and, when the rest can be got by breaking up, says from what. */
  #help(formula, count) {
    if (!formula) return { rows: [] };
    const inventory = inventoryAsBench(this.#actor);
    const views = breakableViews(this.#actor);
    const sourcesOf = (tag) => uniqueSources(breakSources(tag, views).map(source => ({ id: source.id, type: source.type, name: wayName(source, views), gives: source.gives.map(part => counted(part.name, part.quantity)).join(", ") })));
    const rows = WorkbenchWindow.#rowsOf(formula, count);
    const sets = count > 1 ? craftableSets(formula, inventory, formula.atHand, count).matches.length : count;
    return {
      // the most sets the inventory covers, told only when it is some but fewer than asked
      only: sets > 0 && sets < count ? T("onlyEnough", { count: sets }) : "",
      rows: ingredientOffers(rows, inventory).map((offer, index) => {
        const have = this.#haveText(offer.have, offer.measured);
        const sources = offer.covered ? [] : sourcesOf(offer.tag);
        const lead = have ? (sources.length ? `${have}. ${T("helpAlso")}` : have) : T(sources.length ? "helpNoneBreak" : "helpNone");
        return { text: describeRow(rows[index], offer), lead, sources, covered: offer.covered };
      })
    };
  }

  /** The slots of the bench for the picked formula: a slot for each ingredient and tool with the items on the bench that serve it and the inventory items that could be added to it. */
  #slots(formula, bench, inventory) {
    const rows = WorkbenchWindow.#rowsOf(formula);
    const placed = ingredientOffers(rows, bench);
    const offered = ingredientOffers(rows, inventory);
    return rows.map((row, index) => ({
      text: describeRow(row),
      tool: Boolean(row.tool),
      covered: placed[index].covered,
      items: mergedChips(placed[index].have, id => this.#nameOf(id), placed[index].measured),
      // only as many units as the row needs: a covered row offers nothing more
      options: placed[index].covered ? [] : offered[index].have
        .filter(entry => (this.#bench.get(entry.id) ?? 0) < (inventory.find(owned => owned.id === entry.id)?.max ?? 0))
        .map(entry => ({ id: entry.id, name: this.#nameOf(entry.id) }))
    }));
  }

  /** The tools of the own-way tab as the request lists them, as far as they are still in the inventory. */
  #toolEntries() {
    return this.#liveEntries(this.#tools).map(entry => ({ ...entry, quantity: 1 }));
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const isOwn = this.#tab === "own";
    const bench = this.#benchEntries();
    const elements = Object.entries(CRAFT_ELEMENTS).map(([key, label]) => ({ key, label, checked: this.#elements.has(key) }));
    const skills = skillsOf(this.#actor).map(skill => ({ id: skill.id, name: skill.name }));
    context.tabs = Object.entries(WORKBENCH_TABS).map(([id, { label }]) => ({ id, label, active: id === this.#tab }));
    context.isOwn = isOwn;
    context.elementBoxes = elements;
    if (isOwn) {
      if (!this.#form.skillId) this.#form.skillId = findSkillByName(this.#actor, tierSkill("handicraft"))?.id ?? skills[0]?.id ?? "";
      this.#libraryNames ??= [...new Set((await listItemLibrary({ type: "gear" })).flatMap(group => group.entries).map(entry => entry.name))].sort((a, b) => a.localeCompare(b));
      const inventory = inventoryAsBench(this.#actor).sort((a, b) => a.name.localeCompare(b.name));
      const tools = this.#toolEntries();
      const lines = this.#lines();
      return Object.assign(context, {
        bench: lines.filter(line => line.put > 0).map(line => ({ ...line, id: line.ids[0], idsText: line.ids.join(","), tagsText: line.tags.join(", "), tip: this.#tipOf(line) })),
        addOptions: lines.filter(line => line.put < line.max).map(line => ({ id: line.ids[0], name: line.name })),
        extras: this.#extras.map((extra, index) => ({ ...extra, index })),
        tools: tools.map(entry => ({ id: entry.id, name: entry.name })),
        toolOptions: inventory.filter(entry => !this.#tools.has(entry.id)).map(entry => ({ id: entry.id, name: entry.name })),
        libraryNames: this.#libraryNames,
        skills: skills.map(skill => ({ ...skill, selected: skill.id === this.#form.skillId })),
        form: this.#form
      });
    }
    const formulas = (await knownFormulas(this.#actor)).filter(formula => WORKBENCH_TABS[this.#tab].tiers.includes(formula.tier));
    const picked = this.#pickedOf(formulas);
    const chosen = this.#craft.skillId ? skillsOf(this.#actor).find(entry => entry.id === this.#craft.skillId) : null;
    const verdictOf = (formula) => mayTry(formula, chosen && tierSkill(formula.tier) ? (chosen.system.esl ?? null) : tierSkillValue(this.#actor, formula.tier));
    const lockNote = (formula) => {
      const verdict = verdictOf(formula);
      return verdict.ok ? "" : T(verdict.reason, { skill: chosen?.name ?? tierSkill(formula.tier), min: formula.minSkill });
    };
    return Object.assign(context, {
      formulas: Object.entries(FORMULA_TIERS).map(([tier, { label }]) => ({
        label,
        rows: formulas.filter(formula => formula.tier === tier).map(formula => ({ uuid: formula.uuid, name: formula.name, selected: formula.uuid === picked?.uuid, lockNote: lockNote(formula) }))
      })).filter(group => group.rows.length),
      count: this.#count,
      maxCount: CRAFT_MAX_COUNT,
      help: this.#help(picked, this.#count),
      table: {
        slots: picked ? this.#slots(picked, bench, inventoryAsBench(this.#actor)) : [],
        ready: Boolean(picked) && verdictOf(picked).ok,
        rolls: Boolean(picked && tierSkill(picked.tier)),
        skills: [{ id: "", name: T("craftSkillAuto"), selected: !chosen }, ...skills.map(skill => ({ ...skill, selected: skill.id === chosen?.id }))],
        modifier: this.#craft.modifier,
        lockNote: picked ? lockNote(picked) : ""
      }
    });
  }

  /** @override The drop area takes items from the inventory, the form fields are remembered over the redraws, and the window follows the inventory. */
  _onRender(context, options) {
    super._onRender(context, options);
    const zone = this.element.querySelector("[data-bench-drop]");
    zone?.addEventListener("dragover", event => { event.preventDefault(); zone.classList.add("over"); });
    zone?.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone?.addEventListener("drop", event => { zone.classList.remove("over"); this.#onDrop(event).catch(error => fail("workbench drop", "SCARMARK.Workbench.failed", error)); });
    this.element.querySelector("[name=formula]")?.addEventListener("change", event => { this.#selected = event.target.value; this.#bench = new Map(); this.#count = 1; this.render(); });
    this.element.querySelector("[name=craftCount]")?.addEventListener("change", event => { this.#setCount(event.target.value); });
    for (const select of this.element.querySelectorAll("[data-add-item]")) {
      select.addEventListener("change", () => this.#addUnit(select.value));
    }
    this.element.querySelector("[data-add-tool]")?.addEventListener("change", event => { if (event.target.value) this.#tools.add(event.target.value); this.render(); });
    for (const input of this.element.querySelectorAll("[data-bench-units]")) {
      input.addEventListener("change", () => this.#setLine(input.dataset.benchUnits, Math.max(input.step === "1" ? 1 : 0.001, Number(input.value) || 0)));
    }
    for (const box of this.element.querySelectorAll("[data-element]")) {
      box.addEventListener("change", () => {
        if (box.checked) this.#elements.add(box.dataset.element);
        else this.#elements.delete(box.dataset.element);
        this.render();
      });
    }
    this.element.querySelector("[name=itemName]")?.addEventListener("input", event => { this.#form.itemName = event.target.value; });
    this.element.querySelector("[name=message]")?.addEventListener("input", event => { this.#form.message = event.target.value; });
    this.element.querySelector("[name=roll]")?.addEventListener("change", event => { this.#form.roll = event.target.checked; });
    this.element.querySelector("[name=skillId]")?.addEventListener("change", event => { this.#form.skillId = event.target.value; });
    this.element.querySelector("[name=modifier]")?.addEventListener("input", event => { this.#form.modifier = Number(event.target.value) || 0; });
    this.element.querySelector("[name=craftSkillId]")?.addEventListener("change", event => { this.#craft.skillId = event.target.value; this.render(); });
    this.element.querySelector("[name=craftModifier]")?.addEventListener("input", event => { this.#craft.modifier = Number(event.target.value) || 0; });
    makeAccessible(this.element);
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    const follow = (item) => { if (item.parent?.id === this.#actor.id) this.render(); };
    for (const hook of ["createItem", "updateItem", "deleteItem"]) this.#hooks.push([hook, Hooks.on(hook, follow)]);
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    for (const [hook, id] of this.#hooks) Hooks.off(hook, id);
    OPEN.delete(this.#actor.id);
  }

  /** An item dragged from the inventory onto the bench: one unit of it (another drop adds another unit, up to what the character has). */
  async #onDrop(event) {
    event.preventDefault();
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
      return;
    }
    if (data?.type !== "Item") return;
    const item = await fromUuid(data.uuid);
    if (item?.parent?.id !== this.#actor.id) return void warn("SCARMARK.Workbench.fromInventory");
    const entry = benchEntryOf(item, 1);
    if (!entry) return void warn("SCARMARK.Workbench.noTags", { name: item.name });
    if (this.#tab !== "own") {
      const formula = this.#pickedOf(await knownFormulas(this.#actor));
      if (!formula) return void warn("SCARMARK.Workbench.pickFirst");
      // only the rows that are still short take an item
      const rows = WorkbenchWindow.#rowsOf(formula);
      const placed = ingredientOffers(rows, this.#benchEntries());
      const short = rows.filter((row, index) => !placed[index].covered);
      if (!ingredientOffers(short, [entry]).some(offer => offer.have.length)) return void warn("SCARMARK.Workbench.notNeeded", { name: item.name });
    }
    this.#addUnit(item.id);
  }

  /** The number of sets to make: a whole number from 1 to the most, whatever was typed. The bench stays as it is: it asks for one set whatever the number. */
  #setCount(value) {
    const next = Math.min(CRAFT_MAX_COUNT, Math.max(1, Math.round(Number(value)) || 1));
    this.#count = next;
    this.render();
  }

  /** The - and + of the number field. */
  static #onCountStep(event, target) {
    this.#setCount(this.#count + Number(target.dataset.step));
  }

  /** One more unit of an inventory item on the bench, up to what the character has. */
  #addUnit(id) {
    if (this.#tab === "own") {
      const line = this.#lines().find(entry => entry.ids.includes(id));
      // a unit; a weighed item: one lump, or what is left of it
      if (line) this.#setLine(id, line.put + (line.measured ? Math.min(line.unit, line.max - line.put) : 1));
      return;
    }
    const entry = benchEntryOf(this.#actor.items.get(id), 1);
    if (entry) this.#bench.set(id, Math.min(entry.max, (this.#bench.get(id) ?? 0) + 1));
    this.render();
  }

  static #onRemoveItem(event, target) {
    for (const id of String(target.dataset.ids ?? target.dataset.id).split(",")) this.#bench.delete(id);
    this.render();
  }

  /** The cross of a slot: one unit of the item goes back (the item leaves the bench with its last unit). */
  static #onRemoveUnit(event, target) {
    const left = (this.#bench.get(target.dataset.id) ?? 0) - 1;
    if (left > 0) this.#bench.set(target.dataset.id, left);
    else this.#bench.delete(target.dataset.id);
    this.render();
  }

  static #onRemoveTool(event, target) {
    this.#tools.delete(target.dataset.id);
    this.render();
  }

  /** The Break button of the help: the item is destroyed the way the button names (its parts land in the inventory). */
  static async #onBreak(event, target) {
    if (this.#breaking) return;
    const item = this.#actor.items.get(target.dataset.id);
    if (!item) return;
    this.#breaking = true;
    try {
      // one click breaks up one item (of a stack, one piece: destroyItem takes one away)
      await destroyItem(this.#actor, item, target.dataset.way ?? "");
    } catch (error) {
      return void fail("break item", "SCARMARK.Workbench.failed", error);
    } finally {
      this.#breaking = false;
    }
    this.render();
  }

  static async #onCraft() {
    const formula = this.#pickedOf(await knownFormulas(this.#actor));
    if (!formula) return void warn("SCARMARK.Workbench.pickFirst");
    try {
      await craft(this.#actor, formula, this.#benchEntries(), this.#craft.modifier, [...this.#elements], this.#craft.skillId, this.#count);
    } catch (error) {
      fail("craft", "SCARMARK.Workbench.failed", error);
    }
    this.render();
  }

  /** The click on a tab: the bench, tools, elements, extras and picked formula of the tab left are put away, the ones of the new tab come back (empty the first time). */
  static #onTab(event, target) {
    const next = target.dataset.tab;
    if (!WORKBENCH_TABS[next] || next === this.#tab) return;
    this.#saved[this.#tab] = { bench: this.#bench, tools: this.#tools, elements: this.#elements, extras: this.#extras, selected: this.#selected, craft: this.#craft, count: this.#count };
    const kept = this.#saved[next] ?? { bench: new Map(), tools: new Set(), elements: new Set(), extras: [], selected: "", craft: { skillId: "", modifier: 0 }, count: 1 };
    ({ bench: this.#bench, tools: this.#tools, elements: this.#elements, extras: this.#extras, selected: this.#selected, craft: this.#craft, count: this.#count } = kept);
    this.#tab = next;
    this.render();
  }

  /** The Add button of the extra things: a line of text and a number, listed on the request for the GM to review. */
  static #onAddExtra() {
    const text = this.element.querySelector("[name=extraText]")?.value.trim();
    const quantity = Math.max(1, Math.round(Number(this.element.querySelector("[name=extraQuantity]")?.value) || 1));
    if (text) this.#extras.push({ text, quantity });
    this.render();
  }

  static #onRemoveExtra(event, target) {
    this.#extras.splice(Number(target.dataset.index), 1);
    this.render();
  }

  static async #onSend() {
    try {
      await requestToGM(this.#actor, this.#benchEntries(), { ...this.#form, elements: [...this.#elements], extras: this.#extras, tools: this.#toolEntries() });
      this.#form.message = "";
      this.#form.itemName = "";
      this.#extras = [];
      this.#tools = new Set();
    } catch (error) {
      fail("craft request", "SCARMARK.Workbench.failed", error);
    }
    this.render();
  }
}

/** Open the workbench of a character (the window of the character that is already open comes to the front). */
export function openWorkbench(actor) {
  const open = OPEN.get(actor.id);
  if (open) return open.render({ force: true });
  const window = new WorkbenchWindow(actor);
  OPEN.set(actor.id, window);
  return window.render({ force: true });
}
