/**
 * The window of a customer in a shop (helpers/shop.mjs opens it). It shows what the shop sells, what it would take from the customer's character, its services and, when the shop allows it, the barter tab (items for items, proposed to the GM, helpers/shop-barter.mjs), keeps the basket, shows what the customer pays and in which coins, and sends the trade to the GM (helpers/shop-gm.mjs), which works the prices out again. Everything of the trade ends in the chat.
 */
import { TEMPLATE_DIR, SYSTEM_ID, FLAGS } from "../constants.mjs";
import { COIN_CHANGE_VALUES, SHOP_ITEM_TYPES } from "../config/index.mjs";
import { isTaken, buyPrice, defaultPayment, paymentWith, wholeCount } from "../rules/index.mjs";
import { requestShopOpen, requestShopTrade, coinsOf, isCoin, shopItemOf, moneyText, buyerOf } from "../helpers/shop-gm.mjs";
import { requestShopBarter } from "../helpers/shop-barter.mjs";
import { requestShopBargain } from "../helpers/shop-bargain.mjs";
import { itemTooltipModel } from "../helpers/item-tooltip.mjs";
import { warn } from "../helpers/notify.mjs";
import { makeAccessible } from "./a11y.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The part of the shop window: its template and the partials it calls (tests/partials-loaded.test.mjs checks the list). */
export const SHOP_WINDOW_PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/shop.hbs`, templates: [`${TEMPLATE_DIR}common/shop-stepper.hbs`, `${TEMPLATE_DIR}common/shop-barter-list.hbs`], scrollable: [".shop-scroll"] } };

class ShopWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "shop-window"],
    position: { width: 780, height: 720 },
    window: { icon: "fa-solid fa-store", resizable: true },
    actions: { shopTab: ShopWindow.#onTab, bargain: ShopWindow.#onBargain, bargainRow: ShopWindow.#onBargainRow, qtyStep: ShopWindow.#onStep, pay: ShopWindow.#onPay, autoCoins: ShopWindow.#onAutoCoins, proposeBarter: ShopWindow.#onBarter }
  };

  static PARTS = SHOP_WINDOW_PARTS;

  #snapshot;
  #character;
  #tab = "goods";
  #buy = {};
  #sell = {};
  #services = {};
  /** The barter: what the customer offers ({ item id of the character: quantity }) and wants ({ item id of the shop: quantity }). */
  #give = {};
  #take = {};
  /** The prices the customer proposes, in pfennigs by row ("buy:<id>", "sell:<id>", "service:<index>"). */
  #offers = {};
  #tip = 0;
  /** The coins the customer chose themselves ({ coin item id: count }), or null while the system picks. */
  #coins = null;
  #busy = false;
  #messageHook = null;

  /**
   * @param {object} shop the answer of shopOpen
   * @param {Actor} character the character that is shopping
   */
  constructor({ shop, character, ...options }) {
    super(options);
    this.#snapshot = shop;
    this.#character = character;
  }

  /** @override The answers of the GM to a bargain (the card is changed) are shown at once. */
  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.#messageHook = Hooks.on("updateChatMessage", (message, changes) => {
      const flag = message.getFlag(SYSTEM_ID, FLAGS.shopBargain);
      if (!flag || flag.shopUuid !== this.#snapshot.shopUuid || flag.characterUuid !== this.#character.uuid) return;
      const changed = (key) => foundry.utils.hasProperty(changes, `flags.${SYSTEM_ID}.${FLAGS.shopBargain}.${key}`);
      if (changed("done")) ui.notifications[flag.done === "accept" ? "info" : "warn"](game.i18n.localize(`SCARMARK.Shop.bargain.done.${flag.done}`));
      else if (changed("turn") && flag.turn === "player") ui.notifications.info(game.i18n.localize("SCARMARK.Shop.bargain.countered"));
      this.render();
    });
  }

  /** @override */
  _onClose(options) {
    if (this.#messageHook !== null) Hooks.off("updateChatMessage", this.#messageHook);
    this.#messageHook = null;
    super._onClose?.(options);
  }

  /** @override */
  get title() {
    return this.#snapshot.name;
  }

  /** The rules' view of the shop, for pricing what the customer would sell. */
  get #rules() {
    return { closed: false, ...this.#snapshot.shop, services: [] };
  }

  /** The items of the character the shop takes, with the price of one unit. */
  #sellables() {
    const context = buyerOf(this.#character);
    return this.#character.items.filter(item => SHOP_ITEM_TYPES.includes(item.type) && !item.system.container && !isCoin(item))
      .map(item => ({ item, plain: shopItemOf(item) }))
      .filter(({ plain }) => isTaken(this.#rules, plain))
      .map(({ item, plain }) => ({ item, plain, price: buyPrice(this.#rules, plain, context) }));
  }

  /** The quantities of a basket by the name a field gives it. */
  #basket(name) {
    return { buy: this.#buy, sell: this.#sell, service: this.#services, give: this.#give, take: this.#take }[name];
  }

  /** The items of the character the shop may be offered in a barter: loose, not coins, worth something; priced as the shop would pay for them. */
  #offerables() {
    const context = buyerOf(this.#character);
    return this.#character.items.filter(item => SHOP_ITEM_TYPES.includes(item.type) && !item.system.container && !isCoin(item))
      .map(item => ({ item, plain: shopItemOf(item) }))
      .filter(({ plain }) => plain.quantity > 0 && plain.value > 0)
      .map(({ item, plain }) => ({ item, plain, price: buyPrice(this.#rules, plain, context) }));
  }

  /** The box of a row as plain data (helpers/item-tooltip.mjs buildShopTip asks for it by the key of the row: "good:<id>", "service:<index>", "own:<id>"). */
  tipModel(key) {
    const [kind, id] = key.split(":");
    if (kind === "good") return this.#snapshot.goods.find(good => good.id === id)?.tip ?? null;
    if (kind === "service") return this.#snapshot.services.find(service => String(service.index) === id)?.tip ?? null;
    const item = this.#character.items.get(id);
    return item ? itemTooltipModel(item, this.#character.items.contents) : null;
  }

  /** A row of the lists: what one line of a tab shows (a good, an item of the customer, a service, a barter line). */
  #row({ basket, id, name, img, tip, stock, stockTitle, price, max, locked = false, offers = true }) {
    const chosen = wholeCount(this.#basket(basket)[id]);
    const key = `${basket}:${id}`;
    // A price the shopkeeper accepted in a bargain holds for exactly the quantity it was about.
    const deal = this.#deals[key];
    const dealt = !!deal && deal.quantity === chosen && chosen > 0;
    const lineTotal = dealt ? deal.offer : price * chosen;
    return { basket, id, key, name, img, tip, stock, stockTitle, priceText: moneyText(price), price, max, chosen, locked, lineTotal, dealt, dealId: dealt ? deal.messageId : "", lineText: chosen ? moneyText(lineTotal) : "", offers, offer: this.#offers[key] ?? "" };
  }

  /** The prices the GM accepted in bargains of this customer in this shop that no trade has used yet, by row: { quantity, offer, messageId } (the newest card of a row wins). */
  get #deals() {
    const found = {};
    for (const message of game.messages.contents) {
      const flag = message.getFlag(SYSTEM_ID, FLAGS.shopBargain);
      if (!flag || flag.done !== "accept" || flag.used || flag.shopUuid !== this.#snapshot.shopUuid || flag.characterUuid !== this.#character.uuid) continue;
      for (const line of flag.lines) if (Number.isFinite(line.offer)) found[`${line.basket}:${line.id}`] = { quantity: line.quantity, offer: line.offer, messageId: message.id };
    }
    return found;
  }

  /** @override */
  async _prepareContext() {
    const snapshot = this.#snapshot;
    const goods = snapshot.goods.map(good => this.#row({ basket: "buy", id: good.id, name: good.name, img: good.img, tip: `good:${good.id}`, stock: good.quantity === null ? "∞" : good.quantity, stockTitle: "SCARMARK.Shop.stock", price: good.price, max: good.quantity ?? 99, locked: !good.forSale }));
    const sellables = this.#sellables().map(({ item, plain, price }) => this.#row({ basket: "sell", id: item.id, name: item.name, img: item.img, tip: `own:${item.id}`, stock: plain.quantity, stockTitle: "SCARMARK.Shop.owned", price, max: plain.quantity }));
    const services = snapshot.services.map(service => this.#row({ basket: "service", id: service.index, name: service.name, img: "", tip: service.tip ? `service:${service.index}` : "", stock: service.quantity < 0 ? "∞" : service.quantity, stockTitle: "SCARMARK.Shop.stock", price: Math.ceil(service.price), max: service.quantity < 0 ? 99 : service.quantity }));
    const bought = goods.reduce((sum, row) => sum + row.lineTotal, 0);
    const sold = sellables.reduce((sum, row) => sum + row.lineTotal, 0);
    const serviced = services.reduce((sum, row) => sum + row.lineTotal, 0);
    const tip = wholeCount(this.#tip);
    const net = bought + serviced + tip - sold;
    const purse = coinsOf(this.#character);
    let payment = null;
    if (net > 0) payment = this.#coins ? paymentWith(net, purse, this.#coins, COIN_CHANGE_VALUES) : defaultPayment(net, purse, COIN_CHANGE_VALUES);
    const used = payment?.used ?? {};
    const empty = !goods.some(row => row.chosen) && !sellables.some(row => row.chosen) && !services.some(row => row.chosen);
    const give = this.#offerables().map(({ item, plain, price }) => this.#row({ basket: "give", id: item.id, name: item.name, img: item.img, tip: `own:${item.id}`, stock: plain.quantity, stockTitle: "SCARMARK.Shop.owned", price, max: plain.quantity, offers: false }));
    const take = snapshot.goods.filter(good => good.forSale).map(good => this.#row({ basket: "take", id: good.id, name: good.name, img: good.img, tip: `good:${good.id}`, stock: good.quantity === null ? "∞" : good.quantity, stockTitle: "SCARMARK.Shop.stock", price: good.price, max: good.quantity ?? 99, offers: false }));
    const offered = give.reduce((sum, row) => sum + row.price * row.chosen, 0);
    const requested = take.reduce((sum, row) => sum + row.price * row.chosen, 0);
    const rows = { goods, buys: sellables, services }[this.#tab] ?? [];
    return {
      tab: this.#tab,
      isTab: { goods: this.#tab === "goods", buys: this.#tab === "buys", services: this.#tab === "services", barter: this.#tab === "barter" },
      shop: { name: snapshot.name, img: snapshot.img, greeting: snapshot.greeting },
      rows, emptyKey: { goods: "SCARMARK.Shop.nothingToSell", buys: "SCARMARK.Shop.nothingToBuy" }[this.#tab] ?? "",
      goods, sellables, services, give, take,
      hasServices: services.length > 0,
      hasBarter: !!snapshot.barter,
      barter: { offered: moneyText(offered), requested: moneyText(requested), canPropose: !this.#busy && give.some(row => row.chosen) && take.some(row => row.chosen) },
      coins: purse.map(coin => ({ ...coin, use: this.#coins ? wholeCount(this.#coins[coin.id]) : wholeCount(used[coin.id]) })),
      manual: !!this.#coins,
      tip,
      totals: { bought: moneyText(bought), sold: moneyText(sold), serviced: moneyText(serviced), net, netText: moneyText(Math.abs(net)) },
      pays: net > 0,
      receives: net < 0,
      payment: payment && { ok: payment.ok, paid: moneyText(payment.paid), change: payment.change.length ? moneyText(payment.changeTotal) : "", missing: payment.ok ? "" : moneyText(payment.missing ?? 0) },
      canPay: !this.#busy && !empty && (net <= 0 || payment?.ok),
      busy: this.#busy
    };
  }

  /** @override The basket, the tip and the coins are typed in fields; a change is read and the window drawn again. */
  _onRender() {
    const read = (selector, handler) => this.element.querySelectorAll(selector).forEach(input => input.addEventListener("change", () => { handler(input); this.render(); }));
    read("input[data-basket]", (input) => {
      const { basket, id } = input.dataset;
      this.#basket(basket)[id] = Math.min(wholeCount(input.value), wholeCount(input.max) || 99);
    });
    read("input[data-offer]", (input) => {
      if (input.value === "") delete this.#offers[input.dataset.offer];
      else this.#offers[input.dataset.offer] = wholeCount(input.value);
    });
    read("input[data-coin]", (input) => {
      if (!this.#coins) this.#coins = Object.fromEntries([...this.element.querySelectorAll("input[data-coin]")].map(field => [field.dataset.coin, wholeCount(field.value)]));
      this.#coins[input.dataset.coin] = Math.min(wholeCount(input.value), wholeCount(input.max));
    });
    read("input[name=tip]", (input) => { this.#tip = wholeCount(input.value); });
    makeAccessible(this.element);
  }

  static #onTab(event, target) {
    this.#tab = target.dataset.tab;
    this.render();
  }

  static #onAutoCoins() {
    this.#coins = null;
    this.render();
  }

  /** The cards of the accepted bargains whose price a row of the basket uses (the GM's client reads them again and checks them). */
  #appliedDeals() {
    const deals = this.#deals;
    const rows = { buy: this.#buy, sell: this.#sell, service: this.#services };
    return [...new Set(Object.entries(deals).filter(([key, deal]) => {
      const [basket, id] = key.split(":");
      return wholeCount(rows[basket]?.[id]) === deal.quantity;
    }).map(([, deal]) => deal.messageId))];
  }

  /** The + and - of a quantity field. */
  static #onStep(event, target) {
    const { basket, id, step } = target.dataset;
    const max = wholeCount(target.closest("[data-row]")?.querySelector("input[data-basket]")?.max) || 99;
    const quantities = this.#basket(basket);
    quantities[id] = Math.max(0, Math.min(max, wholeCount(quantities[id]) + Number(step)));
    this.render();
  }

  /** Send the GM a bargain: the lines (what the customer would buy, sell or use, with the price they propose for a whole line) and wait for the card in the chat. The window stays open and no price changes until the GM accepts. */
  async #sendBargain(rows) {
    const lines = rows.map(row => ({ basket: row.basket, id: row.id, quantity: row.chosen, ...(row.offer === "" ? {} : { offer: row.offer }) }));
    if (!lines.length) return void warn("SCARMARK.Shop.bargain.pickFirst");
    const answer = await requestShopBargain({ shopUuid: this.#snapshot.shopUuid, characterUuid: this.#character.uuid, lines });
    if (answer?.ok) ui.notifications.info(game.i18n.localize("SCARMARK.Shop.bargain.sent"));
    else if (answer) warn(`SCARMARK.Shop.refused.${answer.reason}`);
  }

  /** The bargain button at the bottom: the whole basket. */
  static async #onBargain() {
    const context = await this._prepareContext();
    await this.#sendBargain([...context.goods, ...context.sellables, ...context.services].filter(row => row.chosen));
  }

  /** The bargain button of one row: only that line. */
  static async #onBargainRow(event, target) {
    const context = await this._prepareContext();
    const row = [...context.goods, ...context.sellables, ...context.services].find(entry => entry.key === `${target.dataset.basket}:${target.dataset.id}`);
    await this.#sendBargain(row?.chosen ? [row] : []);
  }

  /** One request to the GM (a trade or a barter): the window is busy until the answer, a second click meanwhile does nothing. A good answer runs `onDone`; a refusal is told with its reason; the window is drawn again either way. */
  async #transact(request, onDone) {
    if (this.#busy) return;
    this.#busy = true;
    this.render();
    try {
      const answer = await request();
      this.#busy = false;
      if (answer?.ok) await onDone();
      else if (answer) warn(`SCARMARK.Shop.refused.${answer.reason}`);
    } finally {
      // A request that throws must not leave the window busy for good.
      this.#busy = false;
      this.render();
    }
  }

  /** Vyměnit?: the proposal goes to the GM (a card with the values of both sides and the buttons Trade, Refuse and Alter). */
  static async #onBarter() {
    await this.#transact(
      () => requestShopBarter({ shopUuid: this.#snapshot.shopUuid, characterUuid: this.#character.uuid, give: this.#give, take: this.#take }),
      () => {
        ui.notifications.info(game.i18n.localize("SCARMARK.Shop.barter.sent"));
        this.#give = {};
        this.#take = {};
      }
    );
  }

  /** The pay button: the GM makes the trade, the basket is emptied and the goods are read again. */
  static async #onPay() {
    await this.#transact(
      () => requestShopTrade({ shopUuid: this.#snapshot.shopUuid, characterUuid: this.#character.uuid, buy: this.#buy, sell: this.#sell, services: this.#services, deals: this.#appliedDeals(), tip: this.#tip, ...(this.#coins ? { coins: this.#coins } : {}) }),
      async () => {
        ui.notifications.info(game.i18n.localize("SCARMARK.Shop.done"));
        this.#buy = {};
        this.#sell = {};
        this.#services = {};
        this.#offers = {};
        this.#tip = 0;
        this.#coins = null;
        const fresh = await requestShopOpen({ shopUuid: this.#snapshot.shopUuid, characterUuid: this.#character.uuid });
        if (fresh?.ok) this.#snapshot = fresh;
      }
    );
  }
}

/** Open the shop window for a character (the answer of shopOpen is what the shop shows). */
export const openShopWindow = (shop, character) => new ShopWindow({ shop, character }).render({ force: true });
