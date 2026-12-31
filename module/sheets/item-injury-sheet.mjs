/** Sheet of an injury: Wound Level, kind, when it was made and days to heal; for a physical kind also severity, place, fatal wound and treatment, with the bleeding and arrowhead ticks of the kinds that have them; the notes and the effects. */
import { INJURY_CAUSES, HEAL_MODES } from "../config/index.mjs";
import { placeText } from "../helpers/wound-place.mjs";
import { isFemale, placeValue, splitPlace, vitalChoices, woundPlaces, woundFields } from "../rules/index.mjs";
import { worldTimeText, worldTimeFromText } from "../helpers/world-time.mjs";
import { severityWord } from "../view/action-card.mjs";
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { itemSheetParts, nameHeaderPart, effectsPart } from "./item-layout.mjs";

/** The injury sheet: the Details panel (rules/wounds.mjs and rules/healing.mjs hold the rules) and the Effects tab so poisons, infections and diseases can ride the wound (what is added there passes to the character, as on a trait). No Actions tab: a wound does nothing by itself. */
export default class ScarmarkInjurySheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["injury"],
    position: { width: 540, height: 470 }
  };

  static TABS = { primary: { tabs: [{ id: "details", label: "SCARMARK.Tabs.properties" }, { id: "effects", label: "SCARMARK.Tabs.effects" }], initial: "details" } };

  // A wound has no icon: its header is the name only.
  static PARTS = { ...itemSheetParts("injury/body", ["details-tab", "notes-field", "key-field"], { effects: effectsPart() }), header: nameHeaderPart() };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system, parent } = this.document;
    context.severityLabel = severityWord(system.woundLevel, key => game.i18n.localize(key));
    context.vitalChoices = vitalChoices(isFemale(parent)).map(choice => ({ ...choice, selected: choice.key === (system.vital ?? "") }));
    context.aspectOptions = INJURY_CAUSES;
    context.healModeOptions = HEAL_MODES;
    context.fields = woundFields(system.aspect, system);
    context.woundedText = worldTimeText(system.woundedAt);
    context.canEditMade = game.user?.isGM === true;
    // A place the list does not hold (a sided type of an old wound that has no side) is still shown, so the sheet does not change it by itself.
    const current = placeValue(system.bodyPart, system.side);
    const places = woundPlaces();
    if (current && !places.some(place => place.value === current)) places.push({ value: current, ...splitPlace(current) });
    context.placeOptions = places.map(({ value, type, side }) => ({ value, label: placeText(type, side), selected: value === current }));
    return context;
  }

  /** The one roll-down of the place ("Pravá paže") is stored as the location and its side. */
  _processFormData(event, form, formData) {
    const data = foundry.utils.expandObject(super._processFormData(event, form, formData) ?? formData.object);
    // The GM may write the day the wound was made: a changed, valid date becomes the time; one that is not a day of the calendar is dropped with a warning.
    if (data.system && "madeText" in data.system) {
      const text = String(data.system.madeText ?? "").trim();
      delete data.system.madeText;
      if (game.user.isGM && text !== worldTimeText(this.document.system.woundedAt)) {
        const time = worldTimeFromText(text);
        if (time === null) ui.notifications.warn(game.i18n.localize("SCARMARK.Injury.madeInvalid"));
        else data.system.woundedAt = time;
      }
    }
    if (data.system && "place" in data.system) {
      const { type, side } = splitPlace(data.system.place);
      Object.assign(data.system, { bodyPart: type, side });
      delete data.system.place;
    }
    return data;
  }
}
