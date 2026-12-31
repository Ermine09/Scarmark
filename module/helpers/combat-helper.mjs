/**
 * The combat helper: a dialog with every attack, artifact and rune of the attacking character.
 *
 * It opens with the T key over a targeted token, or with a double click on a token the user does not own (when the user controls a character or has one assigned). It remembers the attacker, leaves the tokens that another part claims first (corpses, piles, traps) or that have a double click of their own (chests) alone (helpers/token-double-click.mjs), and shows the extra columns other parts of the system register with registerCombatColumn (the maneuvers, the tactics).
 */
import { combatBuckets, damageLetters, gearIsCarried, HELPER_GROUP, HELPER_GROUPS } from "../rules/index.mjs";
import { declareMeleeAttack, declareRangeAttack } from "./combat.mjs";
import { artifactRuneUse, usableArtifact } from "./artifact-use.mjs";
import { esc } from "./escape.mjs";
import { HELPER_COLUMN_WIDTH } from "../config/index.mjs";
import { localizer, collator } from "./i18n.mjs";
import { claimTokenDoubleClick } from "./token-double-click.mjs";
import { isReadyWeapon } from "./combat/lookup.mjs";
import { controlledActor } from "./dice/shared.mjs";

const T = localizer("SCARMARK.CombatHelper");

/** The open dialog (true while it is being built) and the last attacker. */
let dialog = null;
let lastActor = null;
let registered = false;

// ---------- Extra columns ----------

/**
 * Extra columns of the dialog: another part of the system (the maneuvers, the tactics) registers one and the dialog lists them after its own groups.
 * A column is { title, order?, keepOpen?, entries(actor, target) -> [{id, name, img?, tooltip?, stored?}], run(actor, target, entryId) }; keepOpen leaves the dialog open while and after an entry runs (the attacks and artifacts close it).
 */
const columns = new Map();

/** Add a column to the combat helper dialog (`column`: see above); a second one of the same id replaces it. */
export const registerCombatColumn = (id, column) => { columns.set(id, column); };

/** The registered columns as [id, column], sorted by order and then title. */
const combatColumns = (compare) => [...columns]
  .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0) || compare(a.title ?? "", b.title ?? ""));

/** Log an error and show its message (or the fallback text) to the user. */
const report = (error, fallback) => {
  console.error("Scarmark | combat helper", error);
  ui.notifications.error(error.message || fallback);
};

/** The character that attacks `target`: a controlled token's actor, else the last one used, else the user's character; never the target itself. */
function attackerFor(target) {
  return [
    ...(canvas.tokens?.controlled ?? []).filter(t => t !== target).map(t => t.actor),
    lastActor,
    game.user.character
  ].find(a => a?.isOwner && a.uuid !== target.actor?.uuid) ?? null;
}

// ---------- The dialog ----------

/** HTML of one item or column button of the dialog. */
const button = ({ data, img, name, title, chip = "", stored }) => `
  <button type="button" ${data} class="smch-item ${stored ? "smch-stored" : ""}" title="${esc(title)}">
    <img src="${esc(img)}" alt="">
    <span class="smch-name">${esc(name)}</span>${chip}
  </button>`;

/** HTML of one column (a titled group of buttons). */
const section = ({ title, buttons }) => `
  <section class="smch-group">
    <h3 class="sm-group-title">${esc(title)}</h3>
    ${buttons.join("")}
  </section>`;

/** The button for one of the actor's items; artifacts and runes that are not ready are shown as stored. */
function itemButton(actor, item, group) {
  const magic = group >= HELPER_GROUP.ARTIFACTS;
  // Carried as the load counts it: the item and every container above it (rules/inventory.mjs gearIsCarried).
  const usable = magic ? usableArtifact(actor, item) : gearIsCarried(id => actor.items.get(id))(item);
  const note = magic && !usable ? T("notReady") : "";
  return button({
    data: `data-id="${esc(item.id)}" data-group="${group}"`,
    img: item.img || "icons/svg/item-bag.svg",
    name: item.name,
    title: item.name + note,
    chip: `<span class="smch-aspects">${esc(damageLetters(item))}</span>`,
    stored: !usable
  });
}

/** The registered columns as dialog sections; a column whose entries() throws is shown empty (and logged). */
function extraSections(actor, target) {
  return combatColumns((a, b) => collator().compare(a, b)).map(([id, column]) => {
    let entries = [];
    try {
      entries = column.entries?.(actor, target) ?? [];
    } catch (error) {
      console.error(`Scarmark | combat helper column ${id}`, error);
    }
    return {
      title: column.title ?? id,
      buttons: entries.map(entry => button({
        data: `data-col="${esc(id)}" data-entry="${esc(entry.id)}"`,
        img: entry.img || "icons/svg/combat.svg",
        name: entry.name,
        title: entry.tooltip ?? entry.name,
        stored: entry.stored
      }))
    };
  });
}

// ---------- Starting an attack or using an artifact ----------

/** Start what a clicked item does: a melee or range attack declaration, or the use of an artifact or rune (it must be ready and have a token on the scene); an artifact weapon goes on to its attack declaration, with the weapon chosen, once its use is paid. */
async function start(actor, item, group) {
  if (group <= HELPER_GROUP.CLOSE) return declareMeleeAttack(actor, item.id);
  if (group <= HELPER_GROUP.MISSILES) return declareRangeAttack(actor, item.id);

  if (!usableArtifact(actor, item)) return ui.notifications.warn(T("mustBeReady", { name: item.name }));
  const token = canvas.tokens?.placeables.find(t => t.actor?.uuid === actor.uuid && t.actor.isOwner);
  if (!token) return ui.notifications.warn(T("noToken", { name: actor.name }));
  if (!token.controlled) token.control({ releaseOthers: true });

  const used = await artifactRuneUse({ preselect: item.id });
  if (used?.type === "weapon") await declareMeleeAttack(actor, used.id);
}

/** The items the dialog offers: a weapon or a missile only when it is equipped. */
const offeredItems = (actor) => actor.items.contents.filter(item => !["weapon", "missile"].includes(item.type) || isReadyWeapon(actor, item));

/** The sections of the dialog: the actor's items in their groups, then the registered columns; empty ones are left out. */
function dialogSections(actor, target) {
  return [
    ...combatBuckets(offeredItems(actor), (a, b) => collator().compare(a, b)).map((items, group) => ({
      title: T(`group.${HELPER_GROUPS[group]}`),
      buttons: items.map(item => itemButton(actor, item, group))
    })),
    ...extraSections(actor, target)
  ].filter(s => s.buttons.length);
}

/** What a click on an item or column button does: check it is still there, close the dialog (not for a column that keeps it open), then start the attack or run the column. */
async function runClicked(app, element, actor, target) {
  const { id, group, col, entry } = element.dataset;
  const column = col ? columns.get(col) : null;
  const item = id ? actor.items.get(id) : null;
  if (col && typeof column?.run !== "function") throw new Error(T("columnGone"));
  if (id && !item) throw new Error(T("itemGone"));
  if (!column?.keepOpen) await app.close();
  await (column ? column.run(actor, target, entry) : start(actor, item, Number(group)));
}

/** Listen for clicks on the dialog's buttons, one at a time (a second click while one runs is ignored). */
function wireDialogClicks(app, actor, target) {
  let busy = false;
  app.element.querySelector(".smch").addEventListener("click", async (event) => {
    const element = event.target.closest("[data-id], [data-col]");
    if (!element || busy) return;
    busy = true;
    try {
      await runClicked(app, element, actor, target);
    } catch (error) {
      report(error, T("actionFailed"));
    } finally {
      busy = false;
    }
  });
}

/** Open the dialog and wait until it closes (only one at a time). */
async function show(target, actor) {
  if (dialog) return;
  dialog = true;
  try {
    const sections = dialogSections(actor, target);
    const grid = `grid-template-columns: repeat(${sections.length}, minmax(0, 1fr))`;
    await foundry.applications.api.DialogV2.wait({
      window: { title: `${actor.name} → ${target.name}` },
      position: { width: Math.min(HELPER_COLUMN_WIDTH * Math.max(sections.length, 1), innerWidth - 24) },
      content: `<div class="smch" style="${grid}">${sections.map(section).join("")}</div>`,
      buttons: [{ action: "close", label: T("close"), default: true }],
      rejectClose: false,
      render: (_event, app) => {
        dialog = app;
        wireDialogClicks(app, actor, target);
      }
    });
  } finally {
    dialog = null;
  }
}

/** Open the dialog for a target; nothing happens without an attacker (see attackerFor) or when the dialog is already open. */
function launchCombatHelper(target) {
  const actor = attackerFor(target);
  if (!actor || dialog) return;
  void show(target, actor).catch(error => report(error, T("helperFailed")));
}

// ---------- T key and the attacker memory ----------

/** T over a targeted token opens the dialog (not while typing, with a modifier key, or when it is already open). */
function onKeyUp(event) {
  if (
    event.key?.toLowerCase() !== "t" || event.repeat || dialog
    || event.ctrlKey || event.altKey || event.metaKey
    || document.activeElement?.closest?.("input,textarea,select,[contenteditable]")
  ) return;
  const target = canvas.tokens?.hover;
  if (target && game.user.targets.has(target)) launchCombatHelper(target);
}

// ---------- Double click on a token the user does not own ----------

/** The tokens the combat helper opens on with a double click (helpers/token-double-click.mjs): a token of another side, for a player who has a character to attack with, while no helper is open. */
const COMBAT_CLAIM = {
  owns: (token) => !game.user.isGM && !dialog && !token.actor.isOwner && !!attackerFor(token),
  run: (token) => {
    token.setTarget(true, { releaseOthers: true });
    launchCombatHelper(token);
  }
};

/** Set up the combat helper once (the ready hook): the T key, the attacker memory and the token double click. */
export function registerCombatHelper() {
  if (registered) return;
  registered = true;
  lastActor = controlledActor();
  window.addEventListener("keyup", onKeyUp, true);
  Hooks.on("controlToken", (token, controlled) => {
    if (controlled && token.actor?.isOwner) lastActor = token.actor;
  });
  claimTokenDoubleClick(COMBAT_CLAIM);
}
