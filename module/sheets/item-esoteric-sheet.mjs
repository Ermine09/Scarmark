/** The base of the Spell and Invocation sheets: one Properties panel with a skill chosen from the owning actor's Esoterics skills of one kind. */
import { keyOf, refersTo } from "../rules/names.mjs";
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { skillsOf } from "../helpers/skills.mjs";

export default class ScarmarkEsotericSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    position: { width: 500, height: 520 }
  };

  // No tab group - everything lives on a single page.
  static TABS = {};

  /**
   * The Esoterics skill kind the item's skill is chosen from ("arcane" for a spell, "religion" for an invocation).
   * @returns {string}
   */
  get skillKind() {
    throw new Error("An esoteric sheet must name its skill kind.");
  }

  /** The skill reference the item stores (a spell: its magic type; an invocation: its religion). */
  #reference() {
    return this.document.system.religion ?? this.document.system.magicType ?? "";
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document.parent;
    context.skillNames = actor
      ? skillsOf(actor).filter(i => i.system.category === "esoterics" && i.system.esotericKind === this.skillKind)
        // The stored reference stays as it is for the skill it means; a newly picked skill stores its key.
        .map(skill => ({ value: refersTo(skill, this.#reference()) ? this.#reference() : keyOf(skill), label: skill.name }))
      : [];
    return context;
  }
}
