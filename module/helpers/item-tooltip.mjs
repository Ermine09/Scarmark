/**
 * The floating tooltip: hover an item row of a gear list (Gear tab, Containers tab, chest list; the weapons and armor of the Combat and Armor tabs) for a quarter of a second and a box shows every detail of the item; hover the (i) of a skill row for its attributes, sunsign bonuses and description, the Wound Level of a sheet header for the injuries and its Burden for the load; hover an effect or an action on the sheet of an item and it says what that one changes or does; hover the chat card of a run of actions with a chain (Outcomes) and it shows what each action of the chain did (view/action-card.mjs chainRows). It hides when a button is pressed, a drag starts, the page scrolls or a window renders. SOURCES lists what can be hovered and how its box is built.
 */
import { SCARMARK } from "../config.mjs";
import { INJURY_CAUSES, VITAL_STATES, VITAL_STATES_FEMALE, ACTION_KINDS, ACTION_TRIGGERS, ATTRIBUTES, SUNSIGNS, LANGUAGE_SKILL, ARMOR_LAYER_MAX } from "../config/index.mjs";
import { itemTooltip, effectTooltip, actionTooltip, changeRows, skillTooltip, woundsTooltip, burdenTooltip } from "../view/item-tooltip.mjs";
import { effectKeyLabel } from "../view/effects-view.mjs";
import { skillLabel, actorSkill, skillDescription, actionTestName } from "./skills.mjs";
import { isCompendiumUuid } from "./packs.mjs";
import { getPath } from "../rules/index.mjs";
import { FLAGS } from "../constants.mjs";
import { chainRows, severityWord } from "../view/action-card.mjs";
import { coverageLabel } from "../view/armor-coverage.mjs";
import { localizer } from "./i18n.mjs";
import { tipPosition } from "./tooltip-position.mjs";
import { placeText } from "./wound-place.mjs";
import { worldTimeText } from "./world-time.mjs";
import { showHiddenDescription } from "../foundry/settings.mjs";

const T = localizer("SCARMARK.Tooltip");
const SHOW_DELAY_MS = 250;
const ROW_SELECTOR = [
  ".scarmark.sheet.actor .tab.gear [data-item-id]",
  ".scarmark.sheet.actor .tab.containers [data-item-id]",
  // The weapons, the wounds and the armor of the Combat and Armor tabs are rows of the same kind as the gear.
  ".scarmark.sheet.actor .tab.combat .gear-entry[data-item-id]",
  ".scarmark.sheet.actor .tab.armor .gear-entry[data-item-id]",
  ".scarmark.sheet.actor .tab.armor .armor-piece[data-item-id]",
  ".scarmark.sheet.actor [data-sm-chest-id]"
].join(",");
const CONTROLS = ".col-actions,.container-actions,[data-sm-container-action],input,select,textarea,[contenteditable]";

/** The actor of the sheet an element is in. */
function sheetActor(element) {
  const root = element.closest(".scarmark.sheet.actor");
  for (const app of foundry.applications.instances.values()) if (app.element === root) return app.document;
  return null;
}

/** Names for the keys the tooltip prints: skills, aspects, range bands, velocities and hit locations come from config and lang. */
const LABEL_TABLES = {
  skill: SCARMARK.combatSkills,
  aspect: SCARMARK.damageAspects,
  cause: INJURY_CAUSES,
  severity: SCARMARK.injurySeverities,
  vital: VITAL_STATES,
  vitalFemale: VITAL_STATES_FEMALE,
  velocity: SCARMARK.missileVelocities,
  armorLayer: Object.fromEntries(Array.from({ length: ARMOR_LAYER_MAX + 1 }, (_, layer) => [layer, `SCARMARK.ArmorLayer.${layer}`])),
  band: { short: "SCARMARK.Missile.short", medium: "SCARMARK.Missile.medium", long: "SCARMARK.Missile.long", extreme: "SCARMARK.Missile.extreme" },
  // The verb of the trigger an action's tooltip row names (ACTION_TRIGGERS; "after a test" never shows here, its actions are filtered out).
  trigger: Object.fromEntries(Object.entries(ACTION_TRIGGERS).map(([key, def]) => [key, def.label]))
};

function label(group, key) {
  const entry = LABEL_TABLES[group]?.[key];
  return entry ? game.i18n.localize(entry) : (key ?? "");
}

const localizeKey = (key) => game.i18n.localize(key);
const formatKey = (key, data) => game.i18n.format(key, data);
const i18n = { localize: localizeKey, format: formatKey };

const context = {
  t: T,
  typeLabel: (type) => game.i18n.localize(`TYPES.Item.${type}`),
  label,
  placeLabel: placeText,
  // The day a wound was made, without the hour ("dd.mm.yyyy"); "" when it has no time.
  dateText: (time) => worldTimeText(time).split(" ").pop(),
  // A number that is set reads "= 0" here, as a poison or disease is written on paper.
  effectChanges: (effect) => changeRows(effect, { ...detailContext, localize: (key) => (key === "SCARMARK.Effect.changeType.override" ? "=" : localizeKey(key)) }),
  coverageLabel: (entry) => coverageLabel(entry, i18n)
};

let tip = null;
let registered = false;

/** A DOM element with a class and text (textContent only: nothing the user typed is ever read as HTML). */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** The cells "0" and "-" of a table are dimmed: they say nothing. */
const dim = (text) => (text === "0" || text === "-" ? "dim" : "");

/** One section of the model as a DOM element. */
function renderSection(section) {
  const box = el("div", `section ${section.type}`);
  switch (section.type) {
    case "facts":
      for (const { label: name, value } of section.items) {
        const fact = el("div", "fact");
        fact.append(el("span", "k", name), el("span", "v", value));
        box.append(fact);
      }
      break;
    case "table": {
      box.style.setProperty("--cols", section.head.length);
      box.append(el("span", "corner"));
      for (const head of section.head) box.append(el("span", "col-head", head));
      for (const row of section.rows) {
        box.append(el("span", "row-label", row.label));
        for (const cell of row.cells) box.append(el("span", `cell ${dim(cell)}`, cell));
      }
      break;
    }
    case "bar": {
      const line = el("div", "bar-line");
      line.append(el("span", "k", section.label), el("span", `v ${section.tone}`, section.text));
      box.append(line);
      if (section.ratio !== null) {
        const track = el("div", "track");
        const fill = el("div", `fill ${section.tone}`);
        fill.style.width = `${Math.round(section.ratio * 100)}%`;
        track.append(fill);
        box.append(track);
      }
      break;
    }
    case "list":
      if (section.label) box.append(el("div", "k list-title", section.label));
      for (const row of section.rows) {
        const line = el("div", "list-row");
        line.append(el("span", "name", row.name), el("span", "v", row.value));
        box.append(line);
      }
      break;
    case "text": {
      if (section.label) box.append(el("span", "k", section.label));
      box.append(el("span", "v", section.value));
      break;
    }
  }
  return box;
}

function buildItem(element, row) {
  const actor = sheetActor(row);
  const item = actor?.items.get(row.dataset.smChestId ?? row.dataset.itemId);
  if (!item) return false;
  fill(element, itemTooltip(item, actor.items.contents, { ...context, showDescription: showHiddenDescription(), showContents: !row.closest(".tab.containers") }));
  return true;
}

/** The model of the box of an item, as plain data: the GM's client builds it for the goods of a shop, so a customer sees what they cannot read (the shop window draws it, buildShopTip). */
export const itemTooltipModel = (item, items) => itemTooltip(item, items, { ...context, showDescription: showHiddenDescription() });

/** Fill the box from a model (itemTooltip, effectTooltip, actionTooltip): the header, the badges, the sections and the notes. */
function fill(element, model) {
  element.replaceChildren();
  const head = el("div", "head");
  if (model.img) {
    const icon = el("img", "icon");
    icon.src = model.img;
    icon.alt = "";
    head.append(icon);
  }
  const names = el("div", "names");
  names.append(el("h3", "", model.title), el("div", "subtitle", model.subtitle));
  head.append(names);
  if (model.quantity) head.append(el("span", "qty", model.quantity));
  element.append(head);

  if (model.badges.length) {
    const badges = el("div", "badges");
    for (const { text, tone } of model.badges) badges.append(el("span", `badge ${tone}`, text));
    element.append(badges);
  }
  for (const section of model.sections) element.append(renderSection(section));
  if (model.notes) element.append(el("div", "notes", model.notes));
}

/** The document an element sits in: the item, or the chest or region behavior that has the sheet (the open window that contains it). */
function documentOf(element) {
  for (const app of foundry.applications.instances.values()) if (app.element?.contains(element)) return app.document ?? null;
  return null;
}

/** The words an effect or action tooltip needs: Tooltip texts, full lang keys, and the readable name of a stat. */
const detailContext = { t: T, localize: localizeKey, format: formatKey, keyLabel: (key) => effectKeyLabel(key, localizeKey, skillLabel) };

/** The box of a tooltip model as HTML, for a dialog that shows it: the same box the hover shows, built with textContent only, so no name or note is read as HTML. */
function inlineBoxHtml(model) {
  const box = document.createElement("div");
  box.className = "scarmark sm-item-tooltip sm-inline-tooltip";
  fill(box, model);
  return box.outerHTML;
}

/** The box of an effect as HTML, for a dialog that shows it (load from compendium): the same box the hover shows. Built with textContent only, so no name or note is read as HTML. */
export function effectTooltipHtml(effect) {
  return inlineBoxHtml(effectTooltip(effect, detailContext));
}

/** The tooltip of an effect row of an item sheet (its Effects tab). */
function buildEffect(element, row) {
  const owner = documentOf(row);
  const id = row.dataset.effectId;
  // An actor's Effects tab also lists the effects of its items.
  const effect = owner?.effects?.get(id) ?? [...(owner?.allApplicableEffects?.() ?? [])].find(candidate => candidate.id === id);
  if (!effect) return false;
  fill(element, effectTooltip(effect, detailContext));
  return true;
}

/** What an action tooltip names up: the effects, entries, tests and other actions of the list `actions` that `owner` (the document that holds them) has. */
function actionLookups(owner, actions) {
  return {
    effectName: (reference) => owner.effects?.get(reference)?.name ?? (isCompendiumUuid(reference) ? (fromUuidSync(reference)?.name ?? "") : ""),
    effectChanges: (reference) => { const own = owner.effects?.get(reference); return own ? changeRows(own, detailContext) : []; },
    // The compendium entry an action names by uuid: the name the item remembers for it, else what the uuid still resolves to.
    entryName: (entry) => owner.getFlag?.(FLAGS.scope, FLAGS.entryNames)?.[entry.id] || (ACTION_KINDS[entry.kind]?.field ? (fromUuidSync(entry[ACTION_KINDS[entry.kind].field])?.name ?? "") : ""),
    testName: actionTestName,
    actionName: (id) => { const other = actions.find(candidate => candidate.id === id); return other ? (other.name || actionTestName(other.test)) : ""; }
  };
}

/** The tooltip of an action row of an Actions panel (an item, a chest, a region behavior). */
function buildAction(element, row) {
  const owner = documentOf(row);
  const path = row.closest("[data-actions-path]")?.dataset.actionsPath;
  const actions = owner && path ? (getPath(owner._source ?? owner, path) ?? []) : [];
  const action = actions[Number(row.dataset.index)];
  if (!action) return false;
  fill(element, actionTooltip(action, { ...detailContext, lookups: actionLookups(owner, actions) }));
  return true;
}

/** The box of one action as HTML, for a dialog that shows it (load an action from the compendium): the same box the hover shows. `owner` is the document the action would sit on, `actions` its list. */
export function actionTooltipHtml(action, owner, actions) {
  return inlineBoxHtml(actionTooltip(action, { ...detailContext, lookups: actionLookups(owner, actions) }));
}

/** The box of the chain of a run of actions: one row per action, indented by its depth, with the outcome of a test or what came of the action. The card keeps the chain in `data-sm-chain` (helpers/actions/cards.mjs postRun); a card whose chain cannot be read shows no tooltip. */
function buildChain(element, card) {
  let chain;
  try {
    chain = JSON.parse(card.dataset.smChain ?? "");
  } catch {
    return false;
  }
  const rows = chainRows(chain, { t: localizeKey, kindLabel: (kind) => localizeKey(ACTION_KINDS[kind]?.label ?? kind) });
  if (!rows.length) return false;
  element.replaceChildren();
  const head = el("div", "head");
  const names = el("div", "names");
  names.append(el("h3", "", localizeKey("SCARMARK.Action.chainTitle")));
  head.append(names);
  const box = el("div", "section chain");
  for (const row of rows) {
    const line = el("div", "chain-row");
    line.style.setProperty("--sm-depth", row.depth);
    line.append(el("span", "name", row.name), el("span", `v ${row.tone}`, row.detail));
    box.append(line);
  }
  element.append(head, box);
  return true;
}

/** The words the tooltips of the sheet (skills, header) need. */
const sheetContext = {
  t: T,
  localize: localizeKey,
  format: formatKey,
  attributeLabel: (key) => localizeKey(ATTRIBUTES[key]?.label ?? key),
  sunsignLabel: (key) => localizeKey(SUNSIGNS[key] ?? key),
  severityLabel: (woundLevel) => severityWord(woundLevel, localizeKey)
};

/** The (i) of a skill row: its attributes, sunsign bonuses and description (a text of the lang files, trusted HTML, as the old info window had it). */
function buildSkill(element, icon) {
  const actor = sheetActor(icon);
  const skill = actor && actorSkill(actor, icon.closest("[data-skill-id]")?.dataset.skillId);
  if (!skill) return false;
  fill(element, skillTooltip(skill, sheetContext));
  const description = skill.listed ? skillDescription(skill.language ? LANGUAGE_SKILL : skill.key) : "";
  if (description) {
    const box = el("div", "section description");
    box.innerHTML = description;
    element.append(box);
  }
  return true;
}

/** A source whose box is made from the actor of the sheet (`modelOf` hands back a model, or nothing to show nothing). */
const fromActor = (modelOf) => (element, hovered) => {
  const actor = sheetActor(hovered);
  const model = actor && modelOf(actor);
  if (!model) return false;
  fill(element, model);
  return true;
};

/** The Wound Level of a sheet header: the injuries. The Burden: the load. */
const buildWounds = fromActor(actor => woundsTooltip(actor.system.wl, actor.items.filter(item => item.type === "injury"), sheetContext));
const buildBurden = fromActor(actor => actor.system.load && burdenTooltip(actor.system.load, actor.system.burden, sheetContext));

/** The box of a row of the shop window: the window gives the model of the row (what it holds, or what the GM's client sent for the goods). */
function buildShopTip(element, row) {
  const model = foundry.applications.instances.get(row.closest(".application")?.id)?.tipModel?.(row.dataset.smTip);
  if (!model) return false;
  fill(element, model);
  return true;
}

/** What can be hovered, in order: the selector of the hovered element and the function that fills the box from it (false: nothing to show). */
const SOURCES = [
  { selector: ".scarmark.sheet.actor .skill-entry", build: buildSkill },
  { selector: ".scarmark.sheet.actor .header-vitals [data-sm-header-tip=\"wounds\"]", build: buildWounds },
  { selector: ".scarmark.sheet.actor .header-vitals [data-sm-header-tip=\"burden\"]", build: buildBurden },
  { selector: ROW_SELECTOR, build: buildItem },
  { selector: ".scarmark.sheet.item .effect-entry[data-effect-id]", build: buildEffect },
  { selector: ".scarmark .actions-panel .action-entry[data-index]", build: buildAction },
  { selector: ".scarmark.sheet.actor .tab.effects .effect-entry[data-effect-id]", build: buildEffect },
  { selector: ".scarmark-card[data-sm-chain]", build: buildChain },
  { selector: ".scarmark.shop-window [data-sm-tip]", build: buildShopTip }
];

/** The element under the pointer that has a tooltip, or null. */
function hovered(target) {
  if (!target) return null;
  const inControls = !!target.closest(CONTROLS);
  for (const { selector } of SOURCES) {
    if (inControls) continue;
    const row = target.closest(selector);
    if (row) return row;
  }
  return null;
}

/** Fill the box for a hovered element with the source it matches. */
const build = (element, row) => SOURCES.find(({ selector }) => row.matches(selector))?.build(element, row) ?? false;

/** Set up the tooltip once (the ready hook). */
export function registerItemTooltip() {
  if (registered) return;
  registered = true;

  tip = document.createElement("div");
  tip.className = "scarmark sm-item-tooltip";
  document.body.append(tip);

  let current = null;
  let timer = null;
  let pressed = false;
  let dragging = false;
  let x = 0;
  let y = 0;

  // Next to the pointer, inside the window of the hovered element along each axis where the box fits in it, else inside the screen.
  const place = (offset = 15) => {
    const frame = current?.closest(".application")?.getBoundingClientRect();
    const { left, top } = tipPosition({ x, y }, tip.getBoundingClientRect(), frame, { width: innerWidth, height: innerHeight }, offset);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };

  const hide = () => {
    clearTimeout(timer);
    timer = current = null;
    tip.style.display = "none";
  };

  const show = (row) => {
    if (pressed || dragging || !row.isConnected) return;
    if (build(tip, row) === false) return hide();
    // The Wound Level box is as wide as its longest wound: every wound on one line (css/base/tooltips.css).
    tip.classList.toggle("sm-tip-wide", row.matches("[data-sm-header-tip=\"wounds\"]"));
    tip.style.display = "block";
    place();
  };

  document.addEventListener("pointermove", (event) => {
    x = event.clientX;
    y = event.clientY;
    if (pressed || dragging || event.buttons || (event.pointerType && event.pointerType !== "mouse")) return hide();

    const target = event.target instanceof Element ? event.target : null;
    const row = hovered(target);
    if (!row) return hide();

    if (row !== current) {
      hide();
      current = row;
      timer = setTimeout(() => { timer = null; if (current === row) show(row); }, SHOW_DELAY_MS);
    } else if (tip.style.display === "block") {
      place();
    }
  }, true);

  const end = () => { dragging = pressed = false; hide(); };
  window.addEventListener("pointerdown", () => { pressed = true; hide(); }, true);
  for (const name of ["pointerup", "pointercancel"]) window.addEventListener(name, () => { pressed = false; }, true);
  window.addEventListener("dragstart", () => { dragging = true; hide(); }, true);
  for (const name of ["dragend", "drop"]) window.addEventListener(name, end, true);
  window.addEventListener("blur", end);
  document.addEventListener("scroll", hide, true);
  Hooks.on("renderApplicationV2", hide);
}
