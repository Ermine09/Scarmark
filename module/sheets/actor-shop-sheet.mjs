/** The sheet of the shop actor: the GM's side of a shop. Tabs: the goods (the real items of the shop with their marks), what it sells (rules), what it buys (rules), the shopkeeper (percentages, haggling) and the services. */
import ScarmarkActorSheetBase from "./actor-sheet-base.mjs";
import { tabsConfig, partsConfig } from "./sheet-layout.mjs";
import { parseTags, ruleActive, ruleMatches, isOpenAt } from "../rules/index.mjs";
import { SHOP_ITEM_TYPES } from "../config/index.mjs";
import { SYSTEM_ID } from "../constants.mjs";
import { openShop } from "../helpers/shop.mjs";
import { speciesOf } from "../helpers/shop-gm.mjs";
import { worldNow } from "../helpers/world-time.mjs";
import { openAddMenu, openSearchMenu } from "./effect-menu.mjs";
import { listItemLibrary, copyLibraryItem, copyLibraryItems, libraryItems, libraryTags } from "../helpers/item-library.mjs";
import { warn } from "../helpers/notify.mjs";

/** The most rows the table of found items shows (the count above it is the whole number). */
const FOUND_SHOWN = 300;

const TABS = ["goods", "sells", "buys", "keeper", "services"];

/** The tabs that explain themselves when the pointer rests on their name (SCARMARK.Shop.<id>Hint). */
const TAB_HINTS = ["goods", "sells", "buys", "services"];

/** A new row of each list the sheet edits. */
const NEW_ROW = {
  services: () => ({ name: "", description: "", price: 0, quantity: -1 }),
  speciesPercents: () => ({ species: "", sell: null, buy: null }),
  typePercents: () => ({ type: SHOP_ITEM_TYPES[0], sell: null, buy: null }),
  characterPercents: () => ({ uuid: game.actors.find(actor => actor.type === "character")?.uuid ?? "", name: game.actors.find(actor => actor.type === "character")?.name ?? "", sell: null, buy: null })
};

/** The words of a field written as a list: split at commas and semicolons, trimmed, none empty (the names of a rule; parseTags in rules/tags.mjs is the same for tags, which also unfolds them). */
const splitWords = (text) => String(text).split(/[,;]/).map(word => word.trim()).filter(Boolean);

/** A rule as the form shows it: the words as text, the types as ticks. */
const ruleView = (rule) => ({
  names: (rule.names ?? []).join(", "),
  tags: (rule.tags ?? []).join(", "),
  types: SHOP_ITEM_TYPES.map(key => ({ key, label: `SCARMARK.Shop.itemType.${key}`, checked: (rule.types ?? []).includes(key) })),
  minPrice: rule.minPrice ?? "",
  maxPrice: rule.maxPrice ?? ""
});

export default class ScarmarkShopActorSheet extends ScarmarkActorSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["shop-actor"],
    position: { width: 760, height: 660 },
    actions: { openShop: ScarmarkShopActorSheet.#onOpenShop, addRow: ScarmarkShopActorSheet.#onAddRow, removeRow: ScarmarkShopActorSheet.#onRemoveRow, addGood: ScarmarkShopActorSheet.#onAddGood, pickName: ScarmarkShopActorSheet.#onPickName, pickTag: ScarmarkShopActorSheet.#onPickTag, stockFound: ScarmarkShopActorSheet.#onStockFound, stockOne: ScarmarkShopActorSheet.#onStockOne, goodPlus: ScarmarkShopActorSheet.#onGoodPlus, goodMinus: ScarmarkShopActorSheet.#onGoodMinus }
  };

  static TABS = tabsConfig(TABS, { initial: "goods" });

  static PARTS = partsConfig(TABS, { header: "shop-header" });

  /** @override The shop sheet is the GM's: a player shops through the shop window. */
  async _canRender(options) {
    if (!game.user.isGM) return false;
    return super._canRender?.(options);
  }

  /** @override - a shop has no attributes. */
  get attributeKeys() {
    return [];
  }

  /** @override - a shop has no skills. */
  get skillCategories() {
    return [];
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    context.hideGearSummary = true;
    const { hour, minute } = worldNow();
    context.openNow = isOpenAt(system.hours, hour, minute);
    context.subtitleField = { name: "system.keeper.greeting", label: "SCARMARK.Shop.keeper.greeting", value: system.keeper.greeting };
    context.goods = this.document.items.filter(item => SHOP_ITEM_TYPES.includes(item.type) && !item.system.container).map(item => {
      const marks = item.getFlag(SYSTEM_ID, "shop") ?? {};
      return { id: item.id, name: item.name, img: item.img, type: item.type, quantity: item.system.quantity, value: item.system.value, hidden: !!marks.hidden, notForSale: !!marks.notForSale, infinite: !!marks.infinite, price: marks.price ?? "" };
    });
    context.sellsView = ruleView(system.sells);
    const have = new Set(this.document.items.map(item => item.name.trim().toLowerCase()));
    const found = ruleActive(system.sells) ? (await libraryItems()).filter(entry => SHOP_ITEM_TYPES.includes(entry.type) && ruleMatches(system.sells, entry)).sort((a, b) => a.name.localeCompare(b.name)).map(entry => ({ ...entry, typeLabel: `SCARMARK.Shop.itemType.${entry.type}`, inShop: have.has(entry.name.trim().toLowerCase()) })) : [];
    context.found = found.slice(0, FOUND_SHOWN);
    context.foundCount = found.length;
    context.foundNew = found.filter(entry => !entry.inShop).length;
    context.foundRule = ruleActive(system.sells);
    context.buysView = { ...ruleView(system.buys), all: system.buys.all };
    context.typeChoices = SHOP_ITEM_TYPES.map(key => ({ key, label: `SCARMARK.Shop.itemType.${key}` }));
    context.typeRows = system.typePercents.map((row, index) => ({ ...row, index, sell: row.sell ?? "", buy: row.buy ?? "", types: context.typeChoices.map(choice => ({ ...choice, selected: choice.key === row.type })) }));
    context.speciesRows = system.speciesPercents.map((row, index) => ({ ...row, index, sell: row.sell ?? "", buy: row.buy ?? "" }));
    context.speciesChoices = [...new Set(game.actors.map(actor => speciesOf(actor)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const characters = game.actors.filter(actor => actor.type === "character");
    context.characterRows = system.characterPercents.map((row, index) => ({ ...row, index, sell: row.sell ?? "", buy: row.buy ?? "", characters: characters.map(actor => ({ uuid: actor.uuid, name: actor.name, selected: actor.uuid === row.uuid })) }));
    context.serviceRows = system.services.map((row, index) => ({ ...row, index }));
    return context;
  }

  /** @override The fields without a name of their own (marks of an item, the words of a rule, the rows of a list) write what they hold themselves. */
  _onRender(context, options) {
    super._onRender?.(context, options);
    for (const id of TAB_HINTS) {
      const tab = this.element.querySelector(`nav [data-tab="${id}"]`);
      if (tab) tab.title = game.i18n.localize(`SCARMARK.Shop.${id}Hint`);
    }
    const when = (selector, handler) => this.element.querySelectorAll(selector).forEach(input => input.addEventListener("change", () => handler(input)));
    when("[data-mark]", (input) => this.#writeMark(input));
    when("[data-rule]", (input) => this.#writeRule(input));
    when("[data-list]", (input) => this.#writeRow(input));
  }

  /** Change a stored part of the shop's system data (`system.<key>`, a rule or a list): `change` gets a copy of it, edits it in place or returns the new value, and the result is saved. */
  async #mutate(key, change) {
    const current = foundry.utils.deepClone(this.document._source.system[key]);
    await this.document.update({ [`system.${key}`]: change(current) ?? current });
  }

  /** A mark of the shop on an item (hidden, not for sale, endless, its own price). */
  async #writeMark(input) {
    const item = this.document.items.get(input.closest("[data-item-id]")?.dataset.itemId);
    if (!item) return;
    const { mark } = input.dataset;
    const value = input.type === "checkbox" ? input.checked : (input.value === "" ? null : Math.max(0, Number(input.value) || 0));
    await item.setFlag(SYSTEM_ID, "shop", { ...(item.getFlag(SYSTEM_ID, "shop") ?? {}), [mark]: value });
  }

  /** A part of the sell or buy rule: words as text, the types as ticks, the prices as numbers. */
  async #writeRule(input) {
    const { rule, part } = input.dataset;
    await this.#mutate(rule, (current) => {
      if (part === "types") {
        const types = new Set(current.types);
        if (input.checked) types.add(input.value);
        else types.delete(input.value);
        current.types = [...types];
      } else if (part === "tags") {
        current.tags = parseTags(input.value);
      } else if (part === "names") {
        current.names = splitWords(input.value);
      } else {
        current[part] = input.value === "" ? null : Math.max(0, Number(input.value) || 0);
      }
    });
  }

  /** A field of a row of a list (services, percentages of an item type or of a character). */
  async #writeRow(input) {
    const { list, index, field } = input.dataset;
    if (!this.document._source.system[list][Number(index)]) return;
    await this.#mutate(list, (rows) => {
      const row = rows[Number(index)];
      if (input.type === "number") {
        const blank = input.value === "";
        row[field] = blank ? (field === "quantity" ? -1 : (field === "price" ? 0 : null)) : Number(input.value);
      } else {
        row[field] = input.value;
      }
      if (list === "characterPercents" && field === "uuid") row.name = game.actors.find(actor => actor.uuid === input.value)?.name ?? "";
    });
  }

  static async #onAddRow(event, target) {
    const { list } = target.dataset;
    if (!NEW_ROW[list]) return;
    await this.#mutate(list, (rows) => [...rows, NEW_ROW[list]()]);
  }

  static async #onRemoveRow(event, target) {
    const { list, index } = target.dataset;
    await this.#mutate(list, (rows) => { rows.splice(Number(index), 1); });
  }

  /** The Shop button: the GM looks at the shop as the selected character does. */
  static #onOpenShop() {
    return openShop(this.document);
  }

  /** The items the library offers a shop: the types a shop trades in. */
  static #library() {
    return { exclude: (entry) => !SHOP_ITEM_TYPES.includes(entry.type) };
  }

  /** The + of the goods: search the compendiums and put a copy of the pick into the shop. */
  static async #onAddGood(event, target) {
    openAddMenu(this, target, {
      blankLabel: null,
      groups: await listItemLibrary(ScarmarkShopActorSheet.#library()),
      cls: "shop-add-menu",
      onPick: async (uuid) => {
        if (uuid && await copyLibraryItem(this.document, uuid) === null) warn("SCARMARK.AddMenu.itemMissing");
      }
    });
  }

  /** The search beside the names of a rule: the pick's name is added to the field. */
  static async #onPickName(event, target) {
    const field = target.closest(".shop-field")?.querySelector("input[type=text]");
    if (!field) return;
    openSearchMenu(this, target, { groups: await listItemLibrary(ScarmarkShopActorSheet.#library()), cls: "shop-name-menu", onPick: (uuid) => ScarmarkShopActorSheet.#append(field, uuid && fromUuidSync(uuid)?.name) });
  }

  /** The search beside the tags of a rule: the tags the items of the compendiums carry. */
  static async #onPickTag(event, target) {
    const field = target.closest(".shop-field")?.querySelector("input[type=text]");
    if (!field) return;
    const entries = (await libraryTags()).map(tag => ({ uuid: tag, name: tag }));
    openSearchMenu(this, target, { groups: [{ label: game.i18n.localize("SCARMARK.Shop.rule.tags"), entries }], images: false, cls: "shop-tag-menu", onPick: (uuid) => ScarmarkShopActorSheet.#append(field, uuid) });
  }

  /** Add a word to a comma-separated field and save it the way a typed change is saved. */
  static #append(field, word) {
    if (!word) return;
    const words = splitWords(field.value);
    if (!words.includes(word)) words.push(word);
    field.value = words.join(", ");
    field.dispatchEvent(new Event("change"));
  }

  /** Put every found item the shop does not hold yet into the shop (the filters of the Sells tab are the list). */
  static async #onStockFound() {
    const system = this.document.system;
    const have = new Set(this.document.items.map(item => item.name.trim().toLowerCase()));
    const uuids = (await libraryItems()).filter(entry => SHOP_ITEM_TYPES.includes(entry.type) && ruleMatches(system.sells, entry) && !have.has(entry.name.trim().toLowerCase())).map(entry => entry.uuid);
    const count = uuids.length ? await copyLibraryItems(this.document, uuids) : 0;
    ui.notifications.info(game.i18n.format("SCARMARK.Shop.stocked", { count }));
  }

  /** Put one found item into the shop. */
  static async #onStockOne(event, target) {
    if (await copyLibraryItem(this.document, target.dataset.uuid) === null) warn("SCARMARK.AddMenu.itemMissing");
  }

  /** The + beside the quantity of a good. */
  static #onGoodPlus(event, target) {
    return ScarmarkShopActorSheet.#changeQuantity(this.document, target, 1);
  }

  /** The - beside the quantity of a good (never below nothing). */
  static #onGoodMinus(event, target) {
    return ScarmarkShopActorSheet.#changeQuantity(this.document, target, -1);
  }

  static async #changeQuantity(shop, target, step) {
    const item = shop.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) await item.update({ "system.quantity": Math.max(0, (Number(item.system.quantity) || 0) + step) });
  }
}
