// The tabs (with their icons, config/ui.mjs TAB_ICONS) and parts of each actor sheet, as they were written out by hand before module/sheets/sheet-layout.mjs built them.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import ScarmarkCharacterSheet from "../module/sheets/actor-character-sheet.mjs";
import ScarmarkNpcSheet from "../module/sheets/actor-npc-sheet.mjs";
import ScarmarkCreatureSheet from "../module/sheets/actor-creature-sheet.mjs";
import ScarmarkAnimalSheet from "../module/sheets/actor-animal-sheet.mjs";
import ScarmarkContainerActorSheet from "../module/sheets/actor-container-sheet.mjs";
import { visibleTo, visibleFor } from "../module/sheets/sheet-layout.mjs";
import { TRAP_FORM_TEMPLATES } from "../module/sheets/trap-form.mjs";
import { TAB_ICONS } from "../module/config/index.mjs";

const DIR = "systems/scarmark/templates/actor/parts/";
const NAV = "templates/generic/tab-navigation.hbs";
const tab = (id) => ({ id, label: `SCARMARK.Tabs.${id}`, icon: TAB_ICONS[id] });
const PLAY = ["profile", "skills", "esoterics", "combat", "armor", "gear", "containers", "effects"];
const PLAY_WITH_PATROL = [...PLAY, "patrol"];

const PARTIAL = (name) => `systems/scarmark/templates/actor/partials/${name}.hbs`;
const PART_PARTIALS = { header: ["header-identity", "header-vitals", "nature-selects"], profile: ["trait-column", "nature-selects", "specialization-box"], skills: ["attribute-rows", "skill-category"], combat: ["combat-section", "skill-category", "list", "row-edit-delete"], armor: ["armor-box", "armor-figure", "combat-section", "list"], esoterics: ["esoteric-section", "skill-category", "list", "row-edit-delete"], gear: ["gear-section", "formula-section", "container-section", "chest-section", "chest-row", "row-edit-delete"] };
const COMMON = { effects: ["effect-header-links"] };
const common = (name) => `systems/scarmark/templates/common/${name}.hbs`;
const parts = (header, entries) => ({ header: { template: DIR + header, templates: PART_PARTIALS.header.map(PARTIAL) }, tabs: { template: NAV }, ...Object.fromEntries(entries.map(([id, file]) => [id, { template: DIR + file, ...((PART_PARTIALS[id] || COMMON[id]) && { templates: [...(PART_PARTIALS[id] ?? []).map(PARTIAL), ...(COMMON[id] ?? []).map(common)] }) }])) });
const play = (profile) => PLAY.map(id => [id, id === "profile" ? profile : `${id}.hbs`]);

test("Character sheet: Journal first, then the play tabs", () => {
  assert.deepStrictEqual(ScarmarkCharacterSheet.TABS, { primary: { tabs: ["journal", ...PLAY].map(tab), initial: "skills" } });
  assert.deepStrictEqual(ScarmarkCharacterSheet.PARTS, parts("header.hbs", [["journal", "journal.hbs"], ...play("profile.hbs")]));
});

test("every tab of an actor sheet has an icon, for the narrow form that shows the icons instead of the names", () => {
  for (const id of ["journal", ...PLAY_WITH_PATROL, "contents", "trap", "goods", "sells", "buys", "keeper", "services"]) assert.match(TAB_ICONS[id] ?? "", /^fa-solid fa-[a-z-]+$/, id);
});

test("NPC sheet: the play tabs with patrol", () => {
  assert.deepStrictEqual(ScarmarkNpcSheet.TABS, { primary: { tabs: PLAY_WITH_PATROL.map(tab), initial: "skills" } });
  assert.deepStrictEqual(ScarmarkNpcSheet.PARTS, parts("header.hbs", [...play("profile.hbs"), ["patrol", "patrol.hbs"]]));
});

test("Creature and Animal sheets: the play tabs with patrol", () => {
  assert.deepStrictEqual(ScarmarkCreatureSheet.TABS, { primary: { tabs: PLAY_WITH_PATROL.map(tab), initial: "skills" } });
  assert.deepStrictEqual(ScarmarkCreatureSheet.PARTS, parts("header.hbs", [...play("profile.hbs"), ["patrol", "patrol.hbs"]]));
  assert.strictEqual(ScarmarkAnimalSheet.PARTS, ScarmarkCreatureSheet.PARTS);
  assert.strictEqual(ScarmarkAnimalSheet.TABS, ScarmarkCreatureSheet.TABS);
});

test("Container sheet: a Contents tab that reuses the gear part, then Trap", () => {
  assert.deepStrictEqual(ScarmarkContainerActorSheet.TABS, { primary: { tabs: [{ id: "gear", label: "SCARMARK.Tabs.contents", icon: TAB_ICONS.contents }, tab("trap")], initial: "gear" } });
  assert.deepStrictEqual(ScarmarkContainerActorSheet.PARTS, {
    ...parts("container-header.hbs", [["gear", "gear.hbs"]]),
    trap: { template: "systems/scarmark/templates/trap/tab.hbs", templates: TRAP_FORM_TEMPLATES }
  });
});

test("visibleTo: the GM sees every tab and part, anybody else only those that are not the GM's", () => {
  const tabs = { gear: { id: "gear" }, actions: { id: "actions" } };
  assert.strictEqual(visibleTo(tabs, ["actions"], true), tabs);
  assert.deepStrictEqual(visibleTo(tabs, ["actions"], false), { gear: { id: "gear" } });
  assert.deepStrictEqual(visibleTo(["header", "tabs", "gear", "actions"], ["actions"], false), ["header", "tabs", "gear"]);
  assert.deepStrictEqual(visibleTo(["gear", "actions"], ["actions"], true), ["gear", "actions"]);
});

test("visibleFor: the GM sees the GM-only ids, nobody sees the hidden ones", () => {
  const tabs = { details: 1, actions: 2, trap: 3 };
  try {
    globalThis.game.user = { isGM: false };
    assert.deepStrictEqual(visibleFor(tabs, ["actions"], ["trap"]), { details: 1 });
    assert.deepStrictEqual(visibleFor(["details", "actions", "trap"], ["actions"]), ["details", "trap"]);
    globalThis.game.user = { isGM: true };
    assert.deepStrictEqual(visibleFor(tabs, ["actions"], ["trap"]), { details: 1, actions: 2 });
  } finally {
    globalThis.game.user = undefined;
  }
});
