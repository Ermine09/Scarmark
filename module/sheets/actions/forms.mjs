/** Sheet actions of the forms (the header of a sheet): add a form, change into one, remove one. Called by ApplicationV2 with the sheet as `this`. */
import { FORM_AREA_KEYS } from "../../config/index.mjs";
import { addForm, changeForm, removeForm, originalOf, formCandidates } from "../../helpers/forms.mjs";
import { fieldValue, fieldValues } from "../../helpers/form-fields.mjs";
import { esc, escAttr } from "../../helpers/escape.mjs";
import { askYesNo } from "../../helpers/confirm.mjs";

/** The areas that are ticked at first: what usually follows the character. */
const TICKED = ["wounds", "effects"];

/** Ask how the form is made: a new sheet or an existing one, its name and what it takes along. Null when the dialog was closed. */
async function askForm(original) {
  const t = (key) => game.i18n.localize(`SCARMARK.Forms.${key}`);
  const sheets = formCandidates(original);
  const options = sheets.map(actor => `<option value="${escAttr(actor.id)}">${esc(actor.name)}</option>`).join("");
  const areas = FORM_AREA_KEYS.map(key => `<label class="checkbox"><input type="checkbox" name="carry" value="${key}" ${TICKED.includes(key) ? "checked" : ""} /> ${esc(t(`area.${key}`))}</label>`).join("");
  const content = `<div class="form-group"><label><input type="radio" name="mode" value="new" checked /> ${esc(t("sheetNew"))}</label><input type="text" name="name" value="" placeholder="${escAttr(t("name"))}" /></div>`
    + `<div class="form-group"><label><input type="radio" name="mode" value="existing" ${sheets.length ? "" : "disabled"} /> ${esc(t("sheetExisting"))}</label><select name="source">${options}</select></div>`
    + `<fieldset><legend>${esc(t("carry"))}</legend>${areas}</fieldset><p class="hint">${esc(t("carryHint"))}</p>`;
  return foundry.applications.api.DialogV2.prompt({
    window: { title: t("addTitle") },
    content,
    // Only the field of the chosen way can be typed in.
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      const sync = () => {
        const existing = fieldValue(form, "mode") === "existing";
        form.querySelector("[name=source]").disabled = !existing;
        form.querySelector("[name=name]").disabled = existing;
      };
      form.addEventListener("change", sync);
      sync();
    },
    ok: { label: t("addOk"), callback: (event, button) => ({ sourceId: fieldValue(button.form, "mode") === "existing" ? fieldValue(button.form, "source") : "", name: fieldValue(button.form, "name"), carry: fieldValues(button.form, "carry") }) },
    rejectClose: false
  });
}

export const FORMS_ACTIONS = {
  /** The Add form button of the header (GM). */
  async addForm() {
    const answer = await askForm(this.document);
    if (answer) await addForm(this.document, answer);
  },
  /** A Change form to button: the character changes into the sheet in data-to. */
  async changeForm(event, target) {
    await changeForm(originalOf(this.document), target.dataset.to);
  },
  /** The remove mark of a form (GM): after a question, the sheet stops being a form and stays as it is. */
  async removeForm(event, target) {
    const form = game.actors.get(target.dataset.to);
    const original = originalOf(this.document);
    const ok = await askYesNo({ title: game.i18n.localize("SCARMARK.Forms.removeTitle"), text: game.i18n.format("SCARMARK.Forms.removeConfirm", { form: form?.name ?? "", original: original.name }) });
    if (ok) await removeForm(original, target.dataset.to);
  }
};
