/**
 * The window of a player looting a corpse or picking things up from a pile on the map (helpers/loot.mjs opens it). A corpse: the first search takes LOOT_SCAN_MS and the items show up one by one, taking one takes LOOT_TAKE_MS, and closing the window lets the body go. A pile (`instant`): everything is there at once and taking is immediate. Either way one item is taken at a time, and closing the window waits for a transfer that is running. The window knows nothing about the GM: it is handed what to do (`take`, `end`).
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { LOOT_SCAN_MS, LOOT_TAKE_MS } from "../config/index.mjs";
import { revealDelays } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { ownedCharacters } from "../helpers/characters.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** What the GM said when it refused that ends the window: the lock is gone. */
const REFUSED_ENDS = ["expired", "notYours"];

class LootWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "loot-window"],
    position: { width: 380, height: "auto" },
    window: { icon: "fa-solid fa-sack-xmark", resizable: false },
    actions: { take: LootWindow.#onTake }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/loot.hbs` } };

  #title;
  #items;
  #instant;
  #takeFn;
  #endFn;
  #takenFn;
  #shown = new Set();
  #scanEnds = 0;
  #taking = null;
  #targetUuid;
  #timers = [];
  #countdown = null;
  #inFlight = null;
  #ended = false;

  /**
   * @param {object} loot
   * @param {string} loot.title the title of the window
   * @param {object[]} loot.items the lines (lootEntries)
   * @param {boolean} [loot.instant] a pile: no search, no delay
   * @param {(itemId: string, targetUuid: string) => Promise<object|null>} loot.take asks the GM to move one item; { ok, items } or { ok: false, reason }, null when no GM answered
   * @param {() => Promise<unknown>} [loot.end] lets the body go (a corpse)
   * @param {(result: object, targetUuid: string) => Promise<unknown>} [loot.taken] called after a take that went through, with the GM's answer and the character that got the item (a pile runs the "taken" actions of the item)
   */
  constructor({ title, items, instant = false, take, end, taken, ...options }) {
    super(options);
    this.#title = title;
    this.#items = items;
    this.#instant = instant;
    this.#takeFn = take;
    this.#endFn = end;
    this.#takenFn = taken;
    if (instant) items.forEach(item => this.#shown.add(item.id));
    const characters = ownedCharacters();
    this.#targetUuid = (characters.find(actor => actor.id === game.user.character?.id) ?? characters[0])?.uuid;
  }

  /** @override */
  get title() {
    return this.#title;
  }

  /** @override */
  async _prepareContext() {
    const rows = this.#items.filter(item => this.#shown.has(item.id)).map(item => ({
      ...item,
      quantityLabel: item.quantity > 1 ? `×${item.quantity}` : "",
      contentsLabel: item.contents ? game.i18n.format("SCARMARK.Loot.contents", { count: item.contents }) : ""
    }));
    const scanning = Date.now() < this.#scanEnds;
    return {
      targets: ownedCharacters().map(actor => ({ uuid: actor.uuid, name: actor.name, selected: actor.uuid === this.#targetUuid })),
      rows,
      scanning,
      busy: !!this.#taking,
      takingLabel: this.#taking ? game.i18n.format("SCARMARK.Loot.taking", { item: this.#taking.name }) : "",
      seconds: this.#taking ? this.#secondsLeft() : 0,
      empty: !scanning && !this.#taking && rows.length === 0
    };
  }

  #secondsLeft = () => Math.max(0, Math.ceil((this.#taking.endsAt - Date.now()) / 1000));

  /** @override The first search of a corpse starts with the first drawing of the window; the choice of character is kept on every drawing. */
  _onRender(context, options) {
    if (options.isFirstRender && !this.#instant) this.#startScan();
    this.element.querySelector("select[name=target]")?.addEventListener("change", event => { this.#targetUuid = event.target.value; });
  }

  /** The items show up one by one, each at its own random moment inside the scan. */
  #startScan() {
    this.#scanEnds = Date.now() + LOOT_SCAN_MS;
    const order = [...this.#items].sort(() => Math.random() - 0.5);
    revealDelays(order.length, LOOT_SCAN_MS, Math.random).forEach((delay, index) => {
      this.#timers.push(setTimeout(() => { this.#shown.add(order[index].id); this.render(); }, delay));
    });
    this.#timers.push(setTimeout(() => this.render(), LOOT_SCAN_MS));
  }

  /** The Take button: a corpse takes LOOT_TAKE_MS, then the GM moves the item; a pile moves it at once. Only one item at a time. */
  static #onTake(event, target) {
    const item = this.#items.find(entry => entry.id === target.dataset.id);
    if (!item || this.#taking || this.#inFlight || !this.#targetUuid) return;
    if (this.#instant) {
      this.#taking = { id: item.id, name: item.name, endsAt: Date.now() };
      this.#inFlight = this.#finishTake(item);
      return;
    }
    this.#taking = { id: item.id, name: item.name, endsAt: Date.now() + LOOT_TAKE_MS };
    this.render();
    this.#countdown = window.setInterval(() => {
      const span = this.element?.querySelector("[data-loot-countdown]");
      if (span && this.#taking) span.textContent = this.#secondsLeft();
    }, 250);
    this.#timers.push(setTimeout(() => { this.#inFlight = this.#finishTake(item); }, LOOT_TAKE_MS));
  }

  /** The time is up: ask the GM to move the item and show what came of it. */
  async #finishTake(item) {
    window.clearInterval(this.#countdown);
    const target = this.#targetUuid;
    const result = await this.#takeFn(item.id, target);
    this.#taking = null;
    this.#inFlight = null;
    if (result?.ok) {
      this.#items = result.items;
      ui.notifications.info(game.i18n.format("SCARMARK.Loot.took", { item: item.name }));
      await this.#takenFn?.(result, target).catch(error => console.error("Scarmark | the actions of a taken item failed", error));
      if (this.#instant && !result.items.length) this.#ended = true;
    } else if (result) {
      warn(`SCARMARK.Loot.refused.${result.reason}`);
      if (REFUSED_ENDS.includes(result.reason)) this.#ended = true;
      if (result.reason === "gone" && this.#instant) this.#ended = true;
    }
    if (this.#ended) return this.close();
    this.render();
  }

  /** @override Closing stops a take that has not started, waits for one that is running, and lets the body go. */
  async close(options) {
    this.#timers.forEach(clearTimeout);
    window.clearInterval(this.#countdown);
    if (this.#inFlight) await this.#inFlight;
    if (!this.#ended) {
      this.#ended = true;
      await this.#endFn?.();
    }
    return super.close(options);
  }
}

/** Open the loot window (see the constructor for what it is handed). */
export const openLootWindow = (loot) => new LootWindow(loot).render({ force: true });
