/** The long roll-downs of the action window (effect, test, macro, region, the stat of a change) pick from a menu with a search field (sheets/effect-menu.mjs wireSearchPickers); the "add effect" one also offers a blank effect. */
import { wireSearchPickers } from "../effect-menu.mjs";
import { saveEffectToCompendium } from "../../helpers/save-to-compendium.mjs";
import { libraryEffectsNamed } from "../../helpers/effect-names.mjs";
import { freeName } from "../../rules/index.mjs";
import { blankEffectData } from "./effects.mjs";

/** The roll-downs that only search. */
const SEARCH_ONLY = "select.action-effect:not(.action-effect-add), select.action-test, select.action-macro, select.action-region-entry, select.action-change-key";

/**
 * Make a blank effect in the effect library (a name nobody has, the compendium asked), open its sheet and hand it back as an option for the roll-down of the action.
 *
 * @returns {Promise<{value: string, label: string}|null>} null when it was not saved
 */
async function makeBlankLibraryEffect() {
  const name = freeName(game.i18n.localize("SCARMARK.Effect.new"), taken => libraryEffectsNamed(taken).length > 0);
  const entry = await saveEffectToCompendium(new ActiveEffect.implementation({ ...blankEffectData(), name }));
  if (!entry) return null;
  entry.sheet?.render({ force: true });
  return { value: entry.uuid, label: entry.name };
}

/** @param {ApplicationV2} sheet the action window, drawn */
export function wireActionPickers(sheet) {
  wireSearchPickers(sheet, sheet.element.querySelectorAll(SEARCH_ONLY));
  wireSearchPickers(sheet, sheet.element.querySelectorAll("select.action-effect-add"), { cls: "effect-pick-menu", blankLabel: game.i18n.localize("SCARMARK.Effect.blank"), onBlank: makeBlankLibraryEffect });
}
