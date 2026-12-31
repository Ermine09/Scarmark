/** Sheet actions of the profile, skills, traits and effects. Called by ApplicationV2 with the sheet as `this`. */
import { rollAttributeTest, rollSkillTest } from "../../helpers/dice.mjs";
import { openEffectMenu } from "../effect-menu.mjs";
import { updateFromLibrary } from "../../helpers/library-sync.mjs";
import { effectIdOf, onEditImage, openEffect } from "./effects.mjs";
import { addItem, openItem, deleteItem, rowAction } from "./item-rows.mjs";

/** The data-action handlers of the Profile, Skills and Effects tabs, by action name. */
export const PROFILE_ACTIONS = {
  /** An attribute test of the attribute in data-attribute. */
  rollAttribute(event, target) {
    rollAttributeTest(this.document, target.dataset.attribute);
  },
  editImage: onEditImage,
  /** The Add button of the Effects tab opens the effect menu. */
  createEffect(event, target) {
    return openEffectMenu(this, target);
  },
  /** The Update from library link of the Effects tab: the effects of this character that are copies of a library effect become identical to it again (shows what would change first; GM only). */
  updateFromLibrary() {
    return updateFromLibrary([this.document]);
  },
  /** The actor's own effect or one transferred from an owned item (e.g. a racial trait). */
  editEffect(event, target) {
    openEffect(this._findEffect(effectIdOf(target)));
  },
  /** A blank trait of the category in data-category. */
  addTrait(event, target) {
    const category = target.dataset.category;
    addItem(category === "psyche" ? "SCARMARK.Trait.newPsyche" : "SCARMARK.Trait.newPhysical", { type: "trait", system: { category } }).call(this);
  },
  editTrait: openItem,
  deleteTrait: deleteItem,
  /** A blank skill of the category in data-category; a new Esoterics skill starts as a religion (the skill sheet switches it to Arcane). */
  addSkill(event, target) {
    const category = target.dataset.category;
    const system = (category === "esoterics") ? { category, esotericKind: "religion" } : { category };
    addItem("SCARMARK.Skill.new", { type: "skill", system }).call(this);
  },
  editSkill: openItem,
  deleteSkill: deleteItem,
  rollSkill: rowAction(rollSkillTest)
};
