/** The base of every item sheet: the Details tab (subclass-provided), the common Effects tab and the portrait picker. */
import { saveItemToCompendium } from "../helpers/save-to-compendium.mjs";
import { canStoreInto, movedOf } from "../rules/index.mjs";
import { FORM_LIMITS } from "../config/index.mjs";
import { enhanceAccessibility, wireButtonKeys } from "./a11y.mjs";
import { onEditImage, effectIdOf, blankEffectData, toggleEffect, openEffect } from "./actions/effects.mjs";
import { openEffectMenu } from "./effect-menu.mjs";
import { copyLibraryEffect } from "../helpers/effect-library.mjs";
import { inspect } from "../helpers/item-actions.mjs";
import { saveEffectToCompendium } from "../helpers/save-to-compendium.mjs";
import { inspectTrap } from "../helpers/trap-trigger.mjs";
import { loadEffectFromCompendium } from "../helpers/load-from-compendium.mjs";
import { ActionsPanelMixin } from "./actions/action-panel.mjs";
import { effectChangesLabel, isCharacterEffect, transfersToOwner } from "../view/effects-view.mjs";
import { skillLabel } from "../helpers/skills.mjs";
import { keyFieldContext } from "./key-field.mjs";
import ScrollKeeper from "./scroll-keeper.mjs";
import { itemTabs, headerPart, tabsPart, effectsPart, actionsPart } from "./item-layout.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/** The Add button of the Effects tab: a blank effect or a copy from the effect library (the effect compendiums, which hold effects of the item kinds too), searchable, like the Add menu of the Actions tab. A sheet without an Actions tab (a trait, an injury) transfers what it adds; on any other item a blank effect starts about the item, and a character effect from the library passes to the owner when the item hands effects on and is not consumable (transfersToOwner). */
function onCreateEffect(event, target) {
  const catalog = this.constructor.TABS?.primary?.tabs?.some(tab => tab.id === "actions");
  return openEffectMenu(this, target, {
    blank: () => this.document.createEmbeddedDocuments("ActiveEffect", [catalog ? { ...blankEffectData(), transfer: false } : blankEffectData()]),
    apply: async (uuid) => {
      const copy = await copyLibraryEffect(this.document, uuid);
      if (copy && (!catalog || (isCharacterEffect(copy) && transfersToOwner(this.document)))) await copy.update({ transfer: true });
      return copy;
    }
  });
}

/** Open the effect of this row. */
function onEditEffect(event, target) {
  openEffect(this.document.effects.get(effectIdOf(target)));
}

/** Delete the effect of this row. */
function onDeleteEffect(event, target) {
  const effectId = effectIdOf(target);
  if (effectId) this.document.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
}

/** Save the effect of this row to a compendium (the dialog asks which). */
function onSaveEffect(event, target) {
  saveEffectToCompendium(this.document.effects.get(effectIdOf(target)));
}

/** Make the effect of this row the same as the library effect of its name (asks first, helpers/load-from-compendium.mjs). */
function onLoadEffect(event, target) {
  loadEffectFromCompendium(this.document.effects.get(effectIdOf(target)));
}

/** Switch the effect of this row on or off. */
function onToggleEffect(event, target) {
  toggleEffect(this.document.effects.get(effectIdOf(target)));
}

/** Shared behavior of every Item type: the Details tab (subclass-provided) plus a common Effects tab (create, edit, delete, toggle). */
export default class ScarmarkItemSheetBase extends ActionsPanelMixin(HandlebarsApplicationMixin(ItemSheetV2)) {

  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "sheet", "item"],
    position: { width: 480, height: 460 },
    window: { resizable: true },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      editImage: onEditImage,
      createEffect: onCreateEffect,
      editEffect: onEditEffect,
      deleteEffect: onDeleteEffect,
      saveEffect: onSaveEffect,
      loadEffect: onLoadEffect,
      toggleEffect: onToggleEffect,
      saveItemToCompendium: function saveItem() { return saveItemToCompendium(this.document); }
    }
  };

  /** @override A GM can save the item to a compendium from its own window (an item made from an inventory, say); the item of a compendium is there already. */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    if (game.user.isGM && !this.document.pack) controls.push({ icon: "fa-solid fa-book-atlas", label: "SCARMARK.Compendium.saveItem", action: "saveItemToCompendium" });
    return controls;
  }

  static TABS = itemTabs("details");

  static PARTS = {
    header: headerPart(),
    tabs: tabsPart(),
    effects: effectsPart(),
    actions: actionsPart()
  };

  /** @override Wire the key handling on the root once. */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    wireButtonKeys(this.element);
    inspect(this.document);
    inspectTrap(this.document);
    // A change re-renders the sheet and would throw the scrolled tab back to the top: remember the position and put it back.
    this._scroll = new ScrollKeeper(this);
    this._scroll.listen();
  }

  /** @override Foundry keeps one sheet per item and remembers its tab: reopen it on the first tab (Properties), not on the tab it was closed on. */
  _onClose(options) {
    const initial = this.constructor.TABS?.primary?.initial;
    if (initial) this.tabGroups.primary = initial;
    super._onClose(options);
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
    this._scroll?.afterRender();
  }

  /** @override Label links and button roles for the rendered HTML (sheets/a11y.mjs). */
  _onRender(context, options) {
    super._onRender(context, options);
    enhanceAccessibility(this.element);
    this._scroll?.afterRender();
  }

  /** @override */
  get title() {
    return this.document.name;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.system = this.document.system;
    // Add and Delete controls are for those who may change the item (templates read it as @root.isOwner, like the actor sheets).
    context.isOwner = this.document.isOwner;
    context.limits = FORM_LIMITS;
    if (this.constructor.TABS?.primary) context.tabs = this._prepareTabs("primary");
    context.effects = Array.from(this.document.effects);
    // Only the GM is offered the Update from library link of the Effects tab (helpers/library-sync.mjs).
    context.isGM = Boolean(globalThis.game?.user?.isGM);
    // The Changes column of the Effects tab: effect id -> readable names of the stats it changes.
    context.effectChanges = Object.fromEntries(context.effects.map(effect => [effect.id, effectChangesLabel(effect, key => game.i18n.localize(key), skillLabel)]));
    context.containerOptions = this.#containerOptions();
    context.keyField = keyFieldContext(this.document);
    return context;
  }

  /**
   * The containers on the owning actor, for the "In container" selector of the storable item types (templates/item/partials/container-select.hbs); empty when the item is not on an actor.
   * @returns {{id: string, name: string}[]}
   */
  #containerOptions() {
    const actor = this.document.parent;
    const items = actor ? Array.from(actor.items) : [];
    const moved = movedOf(items, this.document, true);
    return items
      .filter(i => i.type === "container" && i.id !== this.document.id && canStoreInto(items, i.id, moved))
      .map(i => ({ id: i.id, name: i.name }));
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) context.tab = context.tabs[partId];
    return context;
  }
}
