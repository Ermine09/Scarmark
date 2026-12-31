/**
 * "Save to compendium" for a region (the saved region is an item, data/item-region.mjs, edited on its own sheet): a button next to "Update region" in the dialog of a region, and the same in the header of that dialog (the footer is found by its markup, so the header button is there in case it is not). Only a GM has the dialog. The saving is helpers/save-to-compendium.mjs saveRegionToCompendium.
 */
import { saveRegionToCompendium } from "../helpers/save-to-compendium.mjs";
import { esc } from "../helpers/escape.mjs";

/** renderRegionConfig: put the button after the one that saves the form. */
export function addSaveButton(app, element) {
  const region = app?.document;
  if (region?.documentName !== "Region" || !game.user.isGM || !element?.querySelector) return;
  if (element.querySelector("[data-scarmark-save-region]")) return;
  const submit = element.querySelector("footer button[type=submit]");
  if (!submit) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.scarmarkSaveRegion = "";
  button.innerHTML = `<i class="fa-solid fa-book-atlas"></i> ${esc(game.i18n.localize("SCARMARK.Region.save"))}`;
  button.addEventListener("click", () => saveRegionToCompendium(region));
  submit.after(button);
}

/** getHeaderControlsApplicationV2: the same action in the header of the dialog of a region. */
export function addSaveControl(app, controls) {
  const region = app?.document;
  if (region?.documentName !== "Region" || !game.user.isGM) return;
  controls.push({ icon: "fa-solid fa-book-atlas", label: "SCARMARK.Region.save", action: "scarmarkSaveRegion", visible: true, onClick: () => saveRegionToCompendium(region) });
}

/** Register the hooks (called when the module loads). */
export function registerRegionConfigHooks() {
  Hooks.on("renderRegionConfig", addSaveButton);
  Hooks.on("getHeaderControlsApplicationV2", addSaveControl);
}
