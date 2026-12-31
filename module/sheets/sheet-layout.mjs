/**
 * Tabs and parts of the actor sheets, built from tab ids so the sheet classes do not repeat the same lists.
 * A tab id names its part and, by default, its template: templates/actor/parts/<id>.hbs.
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { TAB_ICONS } from "../config/index.mjs";
import { ACTIONS_PANEL_TEMPLATES } from "./actions/action-panel.mjs";

const PARTS_DIR = `${TEMPLATE_DIR}actor/parts/`;

const PARTIALS_DIR = `${TEMPLATE_DIR}actor/partials/`;

/**
 * The partials (templates/actor/partials/<name>.hbs) each part uses. Foundry loads them before the part renders (the `templates` key of a part) and registers each under its path, which is how the templates call them: {{> "systems/scarmark/templates/actor/partials/<name>.hbs"}}.
 */
const PART_PARTIALS = {
  header: ["header-identity", "header-vitals", "nature-selects"],
  profile: ["trait-column", "nature-selects", "specialization-box"],
  skills: ["attribute-rows", "skill-category"],
  combat: ["combat-section", "skill-category", "list", "row-edit-delete"],
  armor: ["armor-box", "armor-figure", "combat-section", "list"],
  esoterics: ["esoteric-section", "skill-category", "list", "row-edit-delete"],
  gear: ["gear-section", "formula-section", "container-section", "chest-section", "chest-row", "row-edit-delete"]
};

/** The three roll-downs of a region behavior (When, Who, How often), shared by the region sheet and the trap form: a part that uses it lists it in its `templates`. */
export const BEHAVIOR_SELECTS_TEMPLATE = `${TEMPLATE_DIR}common/behavior-selects.hbs`;

/** The partials of templates/common/<name>.hbs a part uses. */
const PART_COMMON_PARTIALS = {
  effects: ["effect-header-links"]
};

/**
 * The tabs (a record by id) or the parts (a list of ids) of a sheet that this user may see: the ids a sheet keeps for the GM are left out for anybody else.
 *
 * @param {Object<string, *>|string[]} entries tab configs by id, or part ids
 * @param {string[]} gmOnly the ids only the GM sees
 * @param {boolean} isGM whether the user is the GM
 */
export function visibleTo(entries, gmOnly, isGM) {
  if (isGM) return entries;
  if (Array.isArray(entries)) return entries.filter(id => !gmOnly.includes(id));
  return Object.fromEntries(Object.entries(entries).filter(([id]) => !gmOnly.includes(id)));
}

/**
 * What the current user sees of the tabs or parts of a sheet: `visibleTo` for the current user, and the `hidden` ids left out for everybody (the Trap tab of an item that is no trap). The one mechanism of the sheets that keep a tab for the GM (_prepareTabs and _configureRenderOptions).
 *
 * @param {Object<string, *>|string[]} entries tab configs by id, or part ids
 * @param {string[]} gmOnly the ids only the GM sees
 * @param {string[]} [hidden] ids nobody sees now
 */
export function visibleFor(entries, gmOnly, hidden = []) {
  return visibleTo(visibleTo(entries, gmOnly, game.user?.isGM === true), hidden, false);
}

/** The play tabs every stat-bearing sheet (Character, NPC, Creature, Animal) shows, in order. */
export const PLAY_TABS = ["profile", "skills", "esoterics", "combat", "armor", "gear", "containers", "effects"];

/**
 * The static TABS of a sheet: one tab group ("primary") with a tab per id, each with its icon (config/ui.mjs TAB_ICONS) when it has one.
 *
 * @param {string[]} ids tab ids in display order
 * @param {{initial?: string, labels?: Object<string, string>}} [options] the first tab shown, and lang keys for tabs whose label is not SCARMARK.Tabs.<id>
 */
export function tabsConfig(ids, { initial = "skills", labels = {} } = {}) {
  return {
    primary: {
      // The icon shows only while the names do not fit (css/base/sheet.css, sheets/adaptive-view.mjs); the icon of a relabelled tab is the one of its label (the Contents of a container).
      tabs: ids.map(id => {
        const label = labels[id] ?? `SCARMARK.Tabs.${id}`;
        const icon = TAB_ICONS[label.split(".").pop()] ?? TAB_ICONS[id];
        return icon ? { id, label, icon } : { id, label };
      }),
      initial
    }
  };
}

/**
 * The static PARTS of a sheet: the header, Foundry's tab navigation and one part per tab id.
 *
 * @param {string[]} ids tab ids in display order
 * @param {{header?: string, templates?: Object<string, string>}} [options] header template name, and template names for parts that do not use <id>.hbs
 */
export function partsConfig(ids, { header = "header", templates = {} } = {}) {
  const parts = {
    header: { template: `${PARTS_DIR}${header}.hbs` },
    tabs: { template: "templates/generic/tab-navigation.hbs" }
  };
  for (const id of ids) parts[id] = { template: `${PARTS_DIR}${templates[id] ?? id}.hbs` };
  for (const [id, names] of Object.entries(PART_PARTIALS)) {
    if (parts[id]) parts[id].templates = names.map(name => `${PARTIALS_DIR}${name}.hbs`);
  }
  for (const [id, names] of Object.entries(PART_COMMON_PARTIALS)) {
    if (parts[id]) parts[id].templates = [...(parts[id].templates ?? []), ...names.map(name => `${TEMPLATE_DIR}common/${name}.hbs`)];
  }
  if (parts.actions) parts.actions.templates = ACTIONS_PANEL_TEMPLATES;
  return parts;
}
