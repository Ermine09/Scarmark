/** Sheet of an armor piece: properties, coverage entries (picked on the mannequin or in the roll-down) and effects. */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { propertiesTabs, itemSheetParts } from "./item-layout.mjs";
import { pickerEntries, entryValue, entryFromValue, locationKey, toggleCoverage } from "../rules/index.mjs";
import { MANNEQUIN_COVERED, ARMOR_LAYER_MAX } from "../config/index.mjs";
import { coverageLabel } from "../view/armor-coverage.mjs";
import { coverageFigure, slotOf, slotLocation } from "../view/armor-view.mjs";
import { Mannequin } from "./mannequin.mjs";
import { offTheForm } from "../helpers/form-fields.mjs";

export default class ScarmarkArmorSheet extends ScarmarkItemSheetBase {

  /** The mannequin of the rendered sheet. */
  #mannequin = null;

  /** A click on the mannequin waits for the update of the one before, so a quick second click reads the coverage the first one wrote. */
  #picking = false;

  static DEFAULT_OPTIONS = {
    classes: ["armor"],
    position: { width: 520, height: 880 },
    actions: {
      addLocation: ScarmarkArmorSheet.#onAddLocation,
      removeLocation: ScarmarkArmorSheet.#onRemoveLocation
    }
  };

  static TABS = propertiesTabs();

  static PARTS = itemSheetParts("armor/properties", ["item-basics", "aspect-grid", "container-select", "details-tab", "quantity-weight-value"]);

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const coverage = Array.from(system.coverage ?? []);
    const i18n = { localize: (key) => game.i18n.localize(key), format: (key, data) => game.i18n.format(key, data) };
    context.layerOptions = Array.from({ length: ARMOR_LAYER_MAX + 1 }, (_, layer) => ({ value: layer, label: `SCARMARK.ArmorLayer.${layer}`, selected: system.layer === layer }));
    context.coverageRows = coverage.map((entry, index) => ({
      index,
      type: entry.type,
      side: entry.side ?? "",
      wear: entry.wear ?? 0,
      slot: slotOf(entry),
      label: coverageLabel(entry, i18n)
    }));
    // The picker offers the locations the piece does not cover yet and that the wearer has: the hit locations of the actor it is on, or every location when it is not on an actor.
    const wearer = this.document.parent?.documentName === "Actor" ? this.document.parent : null;
    const wearerLocations = wearer ? wearer.items.filter(i => i.type === "armorLocation") : null;
    const offered = pickerEntries(wearerLocations);
    context.availableCoverage = offered
      .filter(entry => !coverage.some(c => locationKey(c.type) === entry.type && (c.side ?? "") === entry.side))
      .map(entry => ({ value: entryValue(entry), label: coverageLabel(entry, i18n) }));
    // The same locations on the mannequin, with their names for its pointer; none when no location of the wearer is on the figure.
    const figure = coverageFigure(coverage, offered);
    context.mannequin = figure && { ...figure, labels: Object.fromEntries(figure.present.map(slot => [slot, coverageLabel(slotLocation(slot), i18n)])) };
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    // The location picker is not a stored field: choosing a location must not re-render the sheet and reset the picker before Add is clicked.
    const picker = this.element.querySelector("select.location-picker");
    offTheForm(picker);
    this.#wireMannequin(context.mannequin);
  }

  /** @override */
  _onClose(options) {
    this.#mannequin?.destroy();
    this.#mannequin = null;
    super._onClose(options);
  }

  /** The mannequin of the Locations box: the covered parts tinted, a click covers a part or takes it off; a part and its row are marked together (Mannequin `linked`). */
  #wireMannequin(figure) {
    this.#mannequin?.destroy();
    this.#mannequin = null;
    const canvas = this.element.querySelector(".sm-armor-figure canvas");
    if (!canvas || !figure) return;
    this.#mannequin = new Mannequin(canvas, {
      tints: Object.fromEntries(figure.covered.map(slot => [slot, { color: "--sm-mannequin-tint", alpha: MANNEQUIN_COVERED }])),
      present: new Set(figure.present),
      label: (slot) => figure.labels[slot] ?? "",
      linked: canvas.closest(".sm-armor-coverage"),
      onPick: this.document.isOwner ? (slot) => this.#pick(slot) : null
    });
  }

  async #pick(slot) {
    if (this.#picking) return;
    this.#picking = true;
    try {
      const { type, side } = slotLocation(slot);
      await this.document.update({ "system.coverage": toggleCoverage(ScarmarkArmorSheet.#coverage(this.document), type, side) });
    } finally {
      this.#picking = false;
    }
  }

  /**
   * The coverage rows are form fields named system.coverage.<index>.<field>, which the form turns into an object keyed by index; send it as the array it is, so no entry is dropped.
   * @override
   */
  _prepareSubmitData(event, form, formData) {
    const submitData = super._prepareSubmitData(event, form, formData);
    const coverage = submitData.system?.coverage;
    if (coverage && !Array.isArray(coverage)) {
      submitData.system.coverage = Object.keys(coverage).sort((a, b) => a - b).map(key => coverage[key]);
    }
    return submitData;
  }

  /* -------------------------------------------- */
  /*  Location Actions                             */
  /* -------------------------------------------- */

  static #onAddLocation() {
    const entry = entryFromValue(this.element.querySelector("select.location-picker")?.value);
    if (!entry) return;
    const current = ScarmarkArmorSheet.#coverage(this.document);
    if (current.some(c => locationKey(c.type) === entry.type && c.side === entry.side)) return;
    this.document.update({ "system.coverage": [...current, entry] });
  }

  static #onRemoveLocation(event, target) {
    const index = Number(target.closest("[data-index]")?.dataset.index);
    if (!Number.isInteger(index)) return;
    this.document.update({ "system.coverage": ScarmarkArmorSheet.#coverage(this.document).filter((entry, i) => i !== index) });
  }

  /** The armor's coverage entries as plain objects, ready to be written back. */
  static #coverage(item) {
    return Array.from(item.system.coverage ?? [], entry => ({ type: entry.type, side: entry.side ?? "", wear: entry.wear ?? 0 }));
  }
}
