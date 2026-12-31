/** The listeners an actor sheet wires onto its rendered HTML after every render: skill fields, gear filter, consume and effect links, draggable item rows, the figure of the Armor tab. */
import { unworn, durabilitySetAt, effectiveStat } from "../rules/index.mjs";
import { actorSkill, updateSkill } from "../helpers/skills.mjs";
import { startDrag } from "./inventory-drop.mjs";
import { effectIdOf, toggleEffect, deleteEffectConfirmed } from "./actions/effects.mjs";
import { saveEffectToCompendium } from "../helpers/save-to-compendium.mjs";
import { loadEffectFromCompendium } from "../helpers/load-from-compendium.mjs";
import { wireArmorDoll } from "./armor-doll.mjs";
import { wireLocationControls } from "./armor-locations.mjs";
import { wireTableSort } from "./table-sort.mjs";
import { wireContainerFold } from "./container-fold.mjs";
import { wireSectionLayout } from "./section-layout.mjs";
import { wireGearSearch } from "./gear-search.mjs";
import { offTheForm } from "../helpers/form-fields.mjs";

/** The item of the row an element stands in. */
const itemOf = (sheet, element) => sheet.document.items.get(element.closest("[data-item-id]")?.dataset.itemId);

/** Whether the pointer is in the lower half of a row (drop after it, not before). */
export function isDropBelow(event, row) {
  const rect = row.getBoundingClientRect();
  return event.clientY > rect.top + rect.height / 2;
}

/**
 * Wire every listener of a freshly rendered actor sheet.
 *
 * @param {ApplicationV2} sheet the actor sheet (offers `element`, `document`, `_findEffect(id)`, `_useItem(id)` and `_consumeItem(id)`)
 * @param {HTMLElement[]} [roots] where to look for the elements to wire: the whole sheet, or only the parts that were drawn again (an element that was not drawn again has its listeners already, and a second set would make every click act twice)
 * @param {{doll?: boolean}} [options] doll: whether the figure of the Armor tab is built again (it is drawn with the Armor part)
 */
export function wireActorListeners(sheet, roots = [sheet.element], { doll = true } = {}) {
  for (const root of roots) {
    wireSkillFields(sheet, root);
    wireResourceFields(sheet, root);
    wireGearFilter(sheet, root);
    wireTableSort(sheet, root);
    wireContainerFold(sheet, root);
    wireSectionLayout(sheet, root);
    wireItemButton(sheet, root, ".gear-consume", "_consumeItem");
    wireItemButton(sheet, root, ".gear-use", "_useItem");
    wireEffectLinks(sheet, root);
    wireItemRows(sheet, root);
    wireItemFields(sheet, root);
    wireHealDays(sheet, root);
    wireArmorFields(sheet, root);
    wireLocationControls(sheet, root);
  }
  if (doll) wireArmorDoll(sheet);
}

/** The Stress and Spirit Capacity fields of the header (data-resource): the Actor form already holds a field of the same name on the Skills and Esoterics tabs, so these have no name and write the resource themselves. Anything but a whole number of 0 or more puts the stored number back. */
function wireResourceFields(sheet, root) {
  const actor = sheet.document;
  for (const input of root.querySelectorAll("[data-resource]")) {
    input.addEventListener("change", (event) => {
      const key = event.target.dataset.resource;
      const value = Math.trunc(Number(event.target.value));
      if (Number.isFinite(value) && value >= 0) actor.update({ [`system.resources.${key}`]: value });
      else event.target.value = actor._source.system.resources?.[key] ?? 0;
    });
  }
}

/** The fields of a skill (ML, Piety and Notes on the Skills tab, Faith Points on the Esoterics tab; a row with data-skill-id, written by helpers/skills.mjs updateSkill) and of the spell, invocation and psionic rows (embedded Item fields, data-item-id) are not fields of the Actor form, so they get their own listeners. */
function wireSkillFields(sheet, root) {
  const actor = sheet.document;
  for (const input of root.querySelectorAll("[data-skill-field]")) {
    input.addEventListener("change", (event) => {
      const field = event.target.dataset.skillField;
      const value = field === "notes" ? event.target.value : (Number(event.target.value) || 0);
      const skillId = event.target.closest("[data-skill-id]")?.dataset.skillId;
      if (skillId) {
        const skill = actorSkill(actor, skillId);
        if (skill) updateSkill(actor, skill, { [field]: value });
        return;
      }
      const item = actor.items.get(event.target.closest("[data-item-id]")?.dataset.itemId);
      if (item) item.update({ [`system.${field}`]: value });
    });
  }
}

/** The Armor Durability cell of the Gear tab: type the durability right in the row (an embedded Item field, so the Actor form does not save it); it counts for every location of the piece, whose wear it clears. Natural armor is -1. */
function wireItemFields(sheet, root) {
  for (const input of root.querySelectorAll("[data-item-field]")) {
    input.addEventListener("change", (event) => {
      const item = itemOf(sheet, event.target);
      const value = Math.trunc(Number(event.target.value));
      if (item && Number.isFinite(value)) item.update({ [`system.${event.target.dataset.itemField}`]: Math.max(-1, value), "system.coverage": unworn(item._source.system.coverage) });
    });
  }
}

/** The days to heal typed right into an injury row (an embedded Item field). Anything but a whole number of at least 1 puts the stored number back; what the number does to the Wound Level is rules/healing.mjs woundEdit. */
function wireHealDays(sheet, root) {
  for (const input of root.querySelectorAll("[data-heal-days]")) {
    offTheForm(input, (event) => {
      const item = itemOf(sheet, event.target);
      if (!item) return;
      const days = Math.trunc(Number(event.target.value));
      if (days >= 1) item.update({ "system.healDays": days });
      else event.target.value = item.system.daysLeft;
    });
  }
}

/** A durability typed into a box of the Armor tab: it counts for that location only (rules/armor-wear.mjs durabilitySetAt). What is shown carries the durability modifiers of effects, so they are taken off what is stored. */
function wireArmorFields(sheet, root) {
  for (const input of root.querySelectorAll("[data-armor-durability]")) {
    offTheForm(input, (event) => {
      const { pieceId, locationType, side } = event.target.dataset;
      const item = sheet.document.items.get(pieceId);
      const typed = Number(event.target.value);
      if (!item || !Number.isFinite(typed)) return;
      const stored = item._source.system;
      const modifier = (effectiveStat(item.system, "quality") ?? stored.quality) - stored.quality;
      const next = durabilitySetAt(stored, locationType, side, typed - modifier);
      if (next) item.update({ "system.quality": next.quality, "system.coverage": next.coverage });
    });
  }
}

/** The search box of the Gear tab. A character finds every item it owns in a list of results (sheets/gear-search.mjs); the chest list of a Container actor is filtered in place - no need to touch the server for either. */
function wireGearFilter(sheet, root) {
  const filterInput = root.querySelector("[data-gear-filter]");
  if (!filterInput) return;
  if (sheet.document.type !== "container") return wireGearSearch(sheet, filterInput);
  filterInput.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    for (const row of sheet.element.querySelectorAll(".gear-entry")) {
      const name = row.dataset.itemName?.toLowerCase() ?? "";
      row.style.display = name.includes(query) ? "" : "none";
    }
    filterChest(sheet.element, query);
  });
}

/**
 * Filter the chest list of a Container actor: a row stays if it or its container matches the text (name or notes); a group with no visible row is hidden.
 * @param {HTMLElement} root the sheet's root element
 * @param {string} query lower-case search text
 */
function filterChest(root, query) {
  for (const group of root.querySelectorAll(".sm-chest-group")) {
    const heading = group.querySelector(".sm-chest-box > .sm-chest-row");
    const matchesHeading = !!heading?.dataset.search.includes(query);
    const rows = [...group.querySelectorAll("[data-search]")];
    for (const el of rows) {
      const visible = !query || matchesHeading || el.dataset.search.includes(query);
      el.hidden = !visible;
      if (el.parentElement.tagName === "LI") el.parentElement.hidden = !visible;
    }
    group.hidden = !rows.some(el => !el.hidden);
    if (!group.hidden && heading) heading.hidden = false;
  }
}

/** Click listener of the item buttons of a row (Consume, Use): calls the sheet method with the id of the item of the row. Explicit listeners, not data-action: errors surface instead of a silent no-op. */
function wireItemButton(sheet, root, selector, method) {
  for (const el of root.querySelectorAll(selector)) {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      const id = event.currentTarget.closest("[data-item-id]")?.dataset.itemId;
      if (id) sheet[method](id);
    });
  }
}

/**
 * Effect toggle / delete via explicit listeners (robust against any data-action quirks on the disabled/inactive rows). Effects may be the actor's own OR transferred from an owned item, so look them up across both.
 */
function wireEffectLinks(sheet, root) {
  const links = [[".effect-toggle", toggleEffect], [".effect-load", loadEffectFromCompendium], [".effect-save", saveEffectToCompendium], [".effect-delete", effect => effect && deleteEffectConfirmed(effect)]];
  for (const [selector, run] of links) {
    for (const el of root.querySelectorAll(selector)) {
      el.addEventListener("click", (event) => {
        event.preventDefault();
        Promise.resolve(run(sheet._findEffect(effectIdOf(event.currentTarget)))).catch(error => console.error("Scarmark | effect row", error));
      });
    }
  }
}

/**
 * Make embedded-item rows draggable so they can be dropped into the Items directory, chat, or another actor. Foundry reads the standard Item drag data. Drags that begin on an editable control are left alone. Dropping a row onto another row of the same list re-orders it (the sheet's _onSortItem); a line above/below the hovered row shows where it will land.
 */
function wireItemRows(sheet, root) {
  for (const row of root.querySelectorAll("[data-item-id]")) {
    row.setAttribute("draggable", "true");
    row.addEventListener("dragstart", (event) => {
      // Rows nest (items inside a container block): only the innermost row drags.
      event.stopPropagation();
      // A bag moved in the layout by its title is not an item drag (sheets/section-layout.mjs).
      if (event.target.closest(".sm-layout-handle")) return;
      if (event.target.closest("input, select, textarea")) { event.preventDefault(); return; }
      const item = sheet.document.items.get(row.dataset.itemId);
      if (!item) return;
      startDrag(item);
      event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
    });
    row.addEventListener("dragover", (event) => {
      if (event.target.closest("[data-item-id]") !== row) return;
      // The row is outlined as the container the item goes into (inventory-drop.mjs): no sort line.
      if (row.classList.contains("sm-drop-target")) return row.classList.remove("sort-drop-before", "sort-drop-after");
      const below = isDropBelow(event, row);
      row.classList.toggle("sort-drop-before", !below);
      row.classList.toggle("sort-drop-after", below);
    });
    row.addEventListener("dragleave", () => row.classList.remove("sort-drop-before", "sort-drop-after"));
  }
}
