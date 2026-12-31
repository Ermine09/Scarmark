/** Sheet actions of the profile, skills, traits and effects. Called by ApplicationV2 with the sheet as `this`. */
import { rollAttributeTest, rollNerveTest, rollSkillTest } from "../../helpers/dice.mjs";
import { openEffectMenu, openSearchMenu } from "../effect-menu.mjs";
import { updateFromLibrary } from "../../helpers/library-sync.mjs";
import { effectIdOf, onEditImage, openEffect } from "./effects.mjs";
import { addItem, openItem, deleteItem } from "./item-rows.mjs";
import { SKILLS, SKILL_ICON_PATH } from "../../config/index.mjs";
import { SKILL_TABS } from "../../view/actor-view.mjs";
import { actorSkill, addSkills, addLanguage, updateSkill, removeSkill, skillName } from "../../helpers/skills.mjs";
import { fieldValue } from "../../helpers/form-fields.mjs";
import { warn } from "../../helpers/notify.mjs";
import { esc, escAttr } from "../../helpers/escape.mjs";

/** The skill of the row clicked (data-skill-id: the key of a skill of the list, the id of an old skill item). */
const rowSkill = (sheet, target) => actorSkill(sheet.document, target.closest("[data-skill-id]")?.dataset.skillId);

/** Ask for the name of a language; "" when the dialog was closed or left empty. */
async function askLanguageName(current = "") {
  const label = game.i18n.localize("SCARMARK.Skill.languageName");
  const typed = await foundry.applications.api.DialogV2.prompt({
    window: { title: label },
    content: `<div class="form-group"><label>${esc(label)}</label><input type="text" name="language" value="${escAttr(current)}" autofocus /></div>`,
    ok: { label: game.i18n.localize("SCARMARK.CapacityUse.ok"), callback: (event, button) => fieldValue(button.form, "language") },
    rejectClose: false
  });
  return String(typed ?? "").trim();
}

/** The data-action handlers of the Profile, Skills and Effects tabs, by action name. */
export const PROFILE_ACTIONS = {
  /** An attribute test of the attribute in data-attribute. */
  rollAttribute(event, target) {
    rollAttributeTest(this.document, target.dataset.attribute);
  },
  /** A test of nerve (the Nerve of the Skills tab and of the header). */
  rollNerve() {
    rollNerveTest(this.document);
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
    return addItem(category === "psyche" ? "SCARMARK.Trait.newPsyche" : "SCARMARK.Trait.newPhysical", { type: "trait", system: { category } }, { type: "trait", category }).call(this, event, target);
  },
  editTrait: openItem,
  deleteTrait: deleteItem,
  /** A skill of the list (config/skills.mjs) of the category in data-category that the actor does not have yet, picked in the search menu (a fixed skill is there already; a sheet that hides a kind does not offer it). There is no blank skill. */
  addSkill(event, target) {
    const category = target.dataset.category;
    const owned = new Set(Object.keys(this.document.system.skills ?? {}));
    const free = SKILLS.filter(skill => skill.category === category && !skill.fixed && !owned.has(skill.key) && this.showSkill({ system: { category, esotericKind: skill.esotericKind ?? "" } }));
    if (!free.length) return warn("SCARMARK.Skill.noneToAdd");
    const entryOf = (skill) => ({ uuid: skill.key, name: skillName(skill.key), img: `${SKILL_ICON_PATH}${skill.img}` });
    const kindLabels = { arcane: "SCARMARK.Skill.kindArcane", religion: "SCARMARK.Skill.kindReligion" };
    const groupLabel = (kind) => game.i18n.localize(kindLabels[kind] ?? SKILL_TABS.find(tab => tab.key === category)?.fullLabel ?? "");
    const kinds = [...new Set(free.map(skill => skill.esotericKind ?? ""))];
    const groups = kinds.map(kind => ({ label: groupLabel(kind), entries: free.filter(skill => (skill.esotericKind ?? "") === kind).map(entryOf).sort((a, b) => a.name.localeCompare(b.name)) }));
    return openSearchMenu(this, target, { groups, cls: "skill-add-menu", onPick: key => key && addSkills(this.document, [key]) });
  },
  /** One more language: its name is asked, it starts at 0. */
  async addLanguage() {
    const name = await askLanguageName();
    if (name) return addLanguage(this.document, name);
  },
  async renameLanguage(event, target) {
    const skill = rowSkill(this, target);
    if (!skill) return;
    const name = await askLanguageName(skill.system.label ?? "");
    if (name) return updateSkill(this.document, skill, { label: name });
  },
  /** The tag of an old skill item opens its sheet (its effects live there); a skill of the list only has its tooltip (helpers/item-tooltip.mjs). */
  skillInfo(event, target) {
    const skill = rowSkill(this, target);
    if (skill && !skill.listed) return skill.sheet.render({ force: true });
  },
  deleteSkill(event, target) {
    const skill = rowSkill(this, target);
    if (skill) return removeSkill(this.document, skill);
  },
  rollSkill(event, target) {
    const skill = rowSkill(this, target);
    if (skill) return rollSkillTest(this.document, skill.id);
  }
};
