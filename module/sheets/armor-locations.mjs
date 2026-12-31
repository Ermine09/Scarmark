/**
 * The hit locations of the Armor tab, for the GM: "+ Vložiti" in the frame of the box opens a dialog with the locations the actor lacks and adds the one picked; "- Odníti" switches the box to removing (the box is outlined, the table of a location, its part of the figure, or its name in the list of those with neither is clicked to delete it after a question; a second click on the link, or any pick, ends it). The figure darkens a part whose location the actor lacks (sheets/armor-doll.mjs). The state of removing is `sheet._removingLocation`; it is put back after every redraw.
 */
import { entryFromValue, entryValue, missingLocations } from "../rules/index.mjs";
import { armorLocationItem } from "../helpers/actor-setup.mjs";
import { coverageLabel } from "../view/armor-coverage.mjs";
import { esc } from "../helpers/escape.mjs";
import { fieldValue } from "../helpers/form-fields.mjs";
import { warn } from "../helpers/notify.mjs";
import { localizer } from "../helpers/i18n.mjs";
import { askYesNo } from "../helpers/confirm.mjs";

const T = localizer("SCARMARK.ArmorTab");

/** Switch the removing on or off: the box, its link and the figure. */
function setRemoving(sheet, on) {
  sheet._removingLocation = on;
  const section = sheet.element.querySelector(".armor-locations");
  section?.classList.toggle("is-removing", on);
  section?.querySelector("[data-location-remove]")?.setAttribute("aria-pressed", String(on));
  sheet._armorDoll?.sync();
}

/** The dialog of "+ Vložiti": a roll-down of the locations the actor does not have yet; the one picked is created, named and filled as a default location. */
async function addLocation(actor) {
  const i18n = { localize: (key) => game.i18n.localize(key), format: (key, data) => game.i18n.format(key, data) };
  const choices = missingLocations(actor.items.filter(item => item.type === "armorLocation")).map(entry => ({ value: entryValue(entry), label: coverageLabel(entry, i18n) }));
  if (!choices.length) return warn("SCARMARK.ArmorTab.nothingToAdd");
  const options = choices.map(choice => `<option value="${esc(choice.value)}">${esc(choice.label)}</option>`).join("");
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("addLocation") },
    content: `<div class="form-group"><label for="sm-add-location">${esc(T("locationLabel"))}</label><select id="sm-add-location" name="location">${options}</select></div>`,
    ok: { label: game.i18n.localize("SCARMARK.Add"), callback: (event, button) => fieldValue(button.form, "location") },
    rejectClose: false
  });
  const entry = value && entryFromValue(value);
  const data = entry && armorLocationItem(entry.type, entry.side, choices.find(choice => choice.value === value)?.label ?? "");
  if (data) await actor.createEmbeddedDocuments("Item", [data]);
}

/** Delete a location after a question (the armor that covers it keeps its coverage). */
async function deleteLocation(actor, id) {
  const location = actor.items.get(id);
  if (!location) return;
  const yes = await askYesNo({ title: T("deleteLocation"), text: T("deleteConfirm", { name: location.name }) });
  if (yes) await location.delete();
}

/** A pick while removing (a table of a location, or its part of the figure): ends the removing and deletes the location. */
export function removeLocation(sheet, id) {
  setRemoving(sheet, false);
  return id ? deleteLocation(sheet.document, id) : undefined;
}

/** The id of the location of a figure part, from the list the template leaves in the doll. */
export const locationOfSlot = (sheet, slot) => [...sheet.element.querySelectorAll(".armor-slots [data-slot]")].find(li => li.dataset.slot === slot)?.dataset.locationId;

/** Wire "+ Vložiti", "- Odníti" and the pick of a table while removing; put the removing back after a redraw. */
export function wireLocationControls(sheet, root) {
  const section = root.querySelector(".armor-locations");
  if (!section) return;
  section.classList.toggle("is-removing", !!sheet._removingLocation);
  section.querySelector("[data-location-add]")?.addEventListener("click", () => {
    setRemoving(sheet, false);
    void addLocation(sheet.document);
  });
  section.querySelector("[data-location-remove]")?.addEventListener("click", () => setRemoving(sheet, !sheet._removingLocation));
  section.addEventListener("click", (event) => {
    const box = sheet._removingLocation && event.target.closest(".armor-box[data-location-id], .armor-loose [data-location-id]");
    if (!box) return;
    event.preventDefault();
    event.stopPropagation();
    void removeLocation(sheet, box.dataset.locationId);
  }, true);
}
