/**
 * The picker of using an item: every step of using a potion (helpers/potion.mjs) and the "on whom" of any item (helpers/creature-pick.mjs). The item is shown on top (its picture, name, kind and toxicity), then the question, then the choices as rows with a picture and a name; a choice that cannot be taken is greyed out and says why. A click picks; closing the dialog or Cancel picks nothing.
 */
import { POTION_KINDS } from "../config/index.mjs";
import { esc } from "./escape.mjs";
import { localize as t } from "./i18n.mjs";


/**
 * The HTML of the picker. Pure apart from the lang calls.
 *
 * @param {{img: string, name: string, kind: string, toxicity: number}} potion
 * @param {string} question
 * @param {{label?: string, choices: {img: string, name: string, note?: string, disabled?: boolean}[]}[]} groups the choices, in titled groups (a group with no label has no title)
 */
export function pickerHtml(potion, question, groups) {
  const kind = POTION_KINDS[potion.kind] ? t(POTION_KINDS[potion.kind]) : "";
  const toxicity = Number(potion.toxicity) > 0 ? t("SCARMARK.Potion.pick.toxicity", { value: potion.toxicity }) : "";
  const facts = [kind, toxicity].filter(Boolean).map(text => `<span class="sm-pick-chip">${esc(text)}</span>`).join("");
  let index = 0;
  const row = (choice) => {
    const attrs = choice.disabled ? `disabled aria-disabled="true"` : `data-pick="${index}"`;
    index += 1;
    return `<button type="button" class="sm-pick-row${choice.disabled ? " is-disabled" : ""}" ${attrs}>
      <img src="${esc(choice.img)}" alt="">
      <span class="sm-pick-text"><span class="sm-pick-name">${esc(choice.name)}</span>${choice.note ? `<span class="sm-pick-note">${esc(choice.note)}</span>` : ""}</span>
    </button>`;
  };
  const group = ({ label, choices }) => `<section class="sm-pick-group">${label ? `<h3 class="sm-group-title">${esc(label)}</h3>` : ""}${choices.map(row).join("")}</section>`;
  return `<div class="sm-pick">
    <header class="sm-pick-head"><img src="${esc(potion.img)}" alt=""><div><div class="sm-pick-title">${esc(potion.name)}</div><div class="sm-pick-facts">${facts}</div></div></header>
    <p class="sm-pick-question">${esc(question)}</p>
    ${groups.map(group).join("")}
  </div>`;
}

/**
 * Ask the player to pick one of the choices. A potion shows its kind and toxicity on top; any other item only its picture and name.
 *
 * @param {Item} item the item that is used
 * @param {string} question
 * @param {{label?: string, choices: {value: *, img: string, name: string, note?: string, disabled?: boolean}[]}[]} groups
 * @returns {Promise<*>} the value of the choice picked, null when nothing was
 */
export async function pickForItem(item, question, groups) {
  const isPotion = item.type === "potion";
  const choices = groups.flatMap(entry => entry.choices);
  let picked = null;
  await foundry.applications.api.DialogV2.wait({
    window: { title: t("SCARMARK.Potion.useTitle", { item: item.name }), icon: isPotion ? "fa-solid fa-flask" : "fa-solid fa-hand" },
    classes: ["sm-pick-dialog"],
    position: { width: 380 },
    content: pickerHtml({ img: item.img, name: item.name, kind: isPotion ? item.system.kind : "", toxicity: isPotion ? item.system.toxicity : 0 }, question, groups),
    buttons: [{ action: "cancel", label: t("Cancel") }],
    rejectClose: false,
    render: (_event, app) => {
      app.element.querySelector(".sm-pick")?.addEventListener("click", (event) => {
        const row = event.target.closest("[data-pick]");
        if (!row) return;
        // The data-pick numbers count every row, the greyed ones too.
        picked = choices[Number(row.dataset.pick)]?.value ?? null;
        app.close();
      });
    }
  });
  return picked;
}
