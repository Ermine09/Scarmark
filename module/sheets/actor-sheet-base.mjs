/** The base of every actor sheet: ApplicationV2 wiring, template context, drag and drop. */
import { SCARMARK } from "../config.mjs";
import { consumeItem } from "../helpers/consume.mjs";
import { usePotion } from "../helpers/potion.mjs";
import { useItem } from "../helpers/item-actions.mjs";
import { categorizeEffects, potionEffectsOnItems } from "../view/effects-view.mjs";
import { SKILL_TABS } from "../view/actor-view.mjs";
import ScrollKeeper from "./scroll-keeper.mjs";
import { wireRowClicks } from "./row-clicks.mjs";
import { enhanceAccessibility, wireButtonKeys } from "./a11y.mjs";
import { wireInventoryDrop, inventoryDestination, endDrag } from "./inventory-drop.mjs";
import { containerTransfer, runLocked, reorderItems, deleteMovedOriginal } from "../helpers/inventory.mjs";
import { FORM_LIMITS } from "../config/index.mjs";
import { prepareHeader, prepareSkills, prepareInventory, prepareWeight, prepareCombat, prepareEsoterics } from "./actor-context.mjs";
import { wireActorListeners, isDropBelow } from "./actor-listeners.mjs";
import { wireAdaptiveView, unwireAdaptiveView, fitSheet } from "./adaptive-view.mjs";
import { refreshTabMenu } from "./tab-menu.mjs";
import { PROFILE_ACTIONS } from "./actions/profile.mjs";
import { FORMS_ACTIONS } from "./actions/forms.mjs";
import { GEAR_ACTIONS } from "./actions/gear.mjs";
import { COMBAT_ACTIONS } from "./actions/combat.mjs";
import { ESOTERICS_ACTIONS } from "./actions/esoterics.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/** The Race line under the name, shared by the Character and NPC sheets. */
export const RACE_SUBTITLE = { path: "race", label: "SCARMARK.Race" };

/**
 * ApplicationV2 wiring of every actor sheet (Character, NPC, Creature, Animal, Container): the window frame, the template context (_prepareContext, built from view/actor-view.mjs and sheets/actor-context.mjs), the listeners (sheets/actor-listeners.mjs), drag and drop, and the data-action handlers (sheets/actions/). Subclasses choose their tabs and parts and the getters below.
 */
export default class ScarmarkActorSheetBase extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "sheet", "actor"],
    position: { width: 820, height: 780 },
    window: { resizable: true },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      ...PROFILE_ACTIONS,
      ...FORMS_ACTIONS,
      ...GEAR_ACTIONS,
      ...COMBAT_ACTIONS,
      ...ESOTERICS_ACTIONS
    }
  };

  /** @override */
  get title() {
    return this.document.name;
  }

  /** @override Promote the (Prototype) Token control of the menu to its own header button; it reuses core's control entry, so it opens Prototype Token on a world actor and Configure Token on a token's actor. */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    const control = this._getHeaderControls?.()
      .find(c => c.action === "configurePrototypeToken" || c.action === "configureToken");
    if (control && this.document.isOwner) {
      const label = game.i18n.localize(control.label);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `header-control icon ${control.icon}`;
      button.dataset.action = control.action;
      button.dataset.tooltip = label;
      button.setAttribute("aria-label", label);
      const anchor = this.window?.controls ?? this.window?.close;
      if (anchor) anchor.before(button);
      else this.window?.header?.append(button);
    }
    return frame;
  }

  /** The attribute keys this actor type displays: all 9 for Character and NPC, SCARMARK.creatureAttributeKeys (no Presence) for Creature and Animal. */
  get attributeKeys() {
    return SCARMARK.characterAttributeKeys;
  }

  /** The header subtitle field under the name (Race for Character, Species for Creature), or null for none. @returns {{path: string, label: string}|null} */
  get subtitleField() {
    return null;
  }

  /** Whether the Profile tab shows the birth block (Sunsign, date of birth, Birthplace): the Character does, the NPC does not. */
  get showBirthInfo() {
    return true;
  }

  /** Whether the Profile tab shows the Special Abilities block: Creature and Animal do, Character and NPC do not. */
  get showSpecialAbilities() {
    return false;
  }

  /** The skill categories in display order: Skill (the Skills tab), Combat (the Combat tab), Esoterics (the Esoterics tab). @returns {{key: string, label: string, piety?: boolean, tab?: string}[]} */
  get skillCategories() {
    return SKILL_TABS;
  }

  /** Whether a skill row is listed on the sheet (Creature and Animal hide the Religion skills). */
  // eslint-disable-next-line no-unused-vars -- the parameter documents the override signature
  showSkill(skill) {
    return true;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const gm = Boolean(globalThis.game?.user?.isGM);

    context.system = actor.system;
    context.tabs = this._prepareTabs("primary");
    context.isOwner = actor.isOwner;
    // Only a GM takes a skill away, adds and deletes hit locations, is offered the Update from library link and types the stress (templates read it as isGM).
    context.isGM = gm;
    context.limits = FORM_LIMITS;
    // Own effects + effects transferred from owned items (weapon/armor/gear with "Apply to Actor" on) so the tab shows every effect actually on the actor.
    context.effectCategories = categorizeEffects([...actor.allApplicableEffects(), ...potionEffectsOnItems(actor.items)]);

    // Every list on the sheet follows the item's `sort` value, so the order set by drag-and-drop (see _onSortItem) sticks. Ties keep creation order.
    const items = actor.items.contents.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    prepareHeader(context, this);
    prepareSkills(context, this, items);
    prepareInventory(context, this, items);
    prepareWeight(context, actor);
    prepareCombat(context, actor, items);
    prepareEsoterics(context, actor, items);

    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) context.tab = context.tabs[partId];
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    // A redraw of some parts wires only those (see quietly); a full one wires the whole sheet and leaves nothing stale.
    const parts = options?.smPartial ? options.parts.map(id => this.parts?.[id]).filter(Boolean) : null;
    if (parts) {
      for (const id of options.parts) this._stale.delete(id);
      wireActorListeners(this, parts, { doll: options.parts.includes("armor") });
    } else {
      this._stale.clear();
      wireActorListeners(this);
    }
    wireAdaptiveView(this);
    enhanceAccessibility(this.element);
    this._scroll?.afterRender();
  }

  /** @override Stop the row-click timers, drop a drag in progress and let go of the Armor tab's figure: they must not act for a window that is gone. */
  _onClose(options) {
    this._cancelRowClicks?.();
    endDrag();
    unwireAdaptiveView(this);
    this._armorDoll?.destroy();
    this._armorDoll = null;
    super._onClose(options);
  }

  /** @override Wire the listeners that live on the sheet's root element (it survives re-renders) once. */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // The root survives re-renders, so these two go on it once (in _onRender they piled up, one more pair per render).
    const clearDropMarks = () => {
      for (const el of this.element.querySelectorAll(".sort-drop-before, .sort-drop-after")) {
        el.classList.remove("sort-drop-before", "sort-drop-after");
      }
    };
    this.element.addEventListener("drop", clearDropMarks);
    this.element.addEventListener("dragend", clearDropMarks);
    wireButtonKeys(this.element);
    this._scroll = new ScrollKeeper(this);
    this._scroll.listen();
    this._cancelRowClicks = wireRowClicks(this);
    wireInventoryDrop(this);
  }

  /** The parts that show something a quiet update changed and have not been drawn again since (they are drawn when their tab is opened). */
  _stale = new Set();

  /**
   * Run a change of documents (`run` returns when it is made) so that the sheet draws again only what is in sight: the header and the open tab, not the whole sheet (which made it twitch). The other tabs are marked stale and drawn when they are opened (changeTab). Anything that is not a plain redraw of the sheet, such as a full render asked for by something else, stays a full render.
   *
   * @param {() => Promise<*>} run
   */
  async quietly(run) {
    this._quiet = true;
    try {
      return await run();
    } finally {
      this._quiet = false;
    }
  }

  /** @override During a quiet update a plain redraw becomes the redraw of the header and the open tab. */
  async render(options = {}, _options = {}) {
    if (this._quiet && this.rendered && options !== null && typeof options === "object" && !options.parts && !options.force) {
      const all = Object.keys(this.constructor.PARTS).filter(id => id !== "tabs" && this.parts?.[id]);
      const live = ["header", this.tabGroups?.primary].filter(id => all.includes(id));
      if (live.length) {
        for (const id of all) if (!live.includes(id)) this._stale.add(id);
        return super.render({ ...options, parts: live, smPartial: true }, _options);
      }
    }
    return super.render(options, _options);
  }

  /** @override Remember the scroll positions while the old HTML is still there. */
  async _preRender(context, options) {
    await super._preRender(context, options);
    this._scroll?.capture();
  }

  /** @override Switching tabs hides and shows the panels: keep and restore their scroll positions. */
  changeTab(tab, group, options) {
    this._scroll?.capture();
    super.changeTab(tab, group, options);
    if (this._stale.has(tab) && this.rendered) void this.render({ parts: [tab], smPartial: true });
    fitSheet(this);
    refreshTabMenu(this);
    this._scroll?.afterRender();
  }

  /**
   * @override Re-order an item within the list it was dropped on. The sibling
   * set is the rows of that one list (a skill category, the Weapons table, the
   * spells table, ...), in their displayed order; the dragged item is placed
   * before/after the target row and the list is renumbered. Dropping onto a row
   * of a list the item isn't shown in (e.g. a sword onto a skill) does nothing.
   */
  async _onSortItem(event, itemData) {
    const source = this.document.items.get(itemData?.id ?? itemData?._id);
    const dropTarget = event.target.closest("[data-item-id]");
    if (!source || !dropTarget) return [];
    const rowIds = [...dropTarget.parentElement.children].map(el => el.dataset.itemId).filter(Boolean);
    return reorderItems(this.document, source.id, dropTarget.dataset.itemId, rowIds, isDropBelow(event, dropTarget));
  }

  /**
   * @override Dragging an item from one Actor onto another (or onto a Container
   * actor) should MOVE it, not copy: after the default create on this actor,
   * delete the source item. Items dropped from the world/a compendium still copy.
   */
  async _onDropItem(event, item) {
    // Into a container, a container with its contents, out of a container, to or from a chest: see inventory-drop.mjs.
    const dest = inventoryDestination(this, event, item);
    if (dest) {
      await runLocked([dest.source, dest.target], () => containerTransfer(dest.source, dest.target, item.id, dest.place));
      return null;
    }
    const created = await super._onDropItem(event, item);
    await deleteMovedOriginal(this.document, item, created);
    return created;
  }

  /* -------------------------------------------- */
  /*  Shared Actions                               */
  /* -------------------------------------------- */

  /** Find an ActiveEffect by id among the actor's own effects or those on its items. */
  _findEffect(id) {
    const own = this.document.effects.get(id);
    if (own) return own;
    for (const item of this.document.items) {
      const e = item.effects.get(id);
      if (e) return e;
    }
    return null;
  }

  /** Consume a consumable (see helpers/consume.mjs). Bound via an explicit listener in actor-listeners.mjs (not data-action). */
  _consumeItem(itemId) {
    const item = this.document.items.get(itemId);
    if (item) return item.type === "potion" ? usePotion(this.document, item) : consumeItem(this.document, item);
  }

  /** Use a usable item: set off its "when used" actions (see helpers/item-actions.mjs). Bound via an explicit listener in actor-listeners.mjs. */
  _useItem(itemId) {
    const item = this.document.items.get(itemId);
    if (item) return useItem(item);
  }

}
