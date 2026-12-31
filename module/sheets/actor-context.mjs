/** The template context of the actor sheets, in one builder per area (the header, the skills, the inventory, the weight, the Combat and Armor tabs, the Esoterics tab), built from the actor and its items. The lists themselves are view models in view/actor-view.mjs. */
import { SCARMARK } from "../config.mjs";
import { findEsotericSkill } from "../helpers/dice.mjs";
import { coveringArmor } from "../helpers/combat.mjs";
import { isWornArmor } from "../helpers/combat/armor.mjs";
import { armorDoll, armorList } from "../view/armor-view.mjs";
import { coverageLabel } from "../view/armor-coverage.mjs";
import { protectionSum, invocationTarget, locationSide, effectiveStat, magicMissileShots, isNaturalWeapon, isNaturalArmor, canBeConcealed, activeBleedWl, vitalStateKey, isFemale } from "../rules/index.mjs";
import { weaponAsl, weaponDsl, missileAsl, isReadyWeapon } from "../helpers/combat/lookup.mjs";
import { skillsOf } from "../helpers/skills.mjs";
import { esotericsStatistics } from "../view/esoterics-stats.mjs";
import { attributeRows, conditionBarPct, skillGroups, languageSplit, headerSkill, esotericSplit, inventoryLists, armorDurability, containerBlocks } from "../view/actor-view.mjs";
import { containerRows, chestGroups } from "../view/inventory-view.mjs";
import { formulaRows } from "../helpers/crafting.mjs";
import { formsContextOf } from "../helpers/forms.mjs";
import { weightUnitsPerKg } from "../foundry/settings.mjs";
import { ASPECT_LETTERS, DAMAGE_ASPECTS, INJURY_CAUSES } from "../config/index.mjs";
import { bodyWeightKg, tokenAreaOf } from "../rules/index.mjs";

/**
 * Build the Esoterics tab context: invocations and psionics (no tab lists spells: free magic, Arcane 2.0).
 *
 * @param {object} context the template context being built
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 */
export function prepareEsoterics(context, actor, items) {
  // Same skill resolution as the rolls (rollSpell / rollInvocation): name match,
  // else the actor's only skill of that category ("All" invocations).
  const findSkill = (kind, name) => findEsotericSkill(actor, kind, name).skill;

  context.invocations = items.filter(i => i.type === "invocation").map(inv => {
    const skill = findSkill("religion", inv.system.religion);
    return {
      id: inv.id, name: inv.name,
      religion: skill?.name ?? (inv.system.religion || "—"),
      circle: inv.system.circle,
      esl: skill ? invocationTarget(skill.system.esl, inv.system.circle) : 0,
      notes: inv.system.notes
    };
  });

  context.esotericsStats = esotericsStatistics(actor, skillsOf(actor));

  context.psionics = items.filter(i => i.type === "psionic").map(p => ({
    id: p.id, name: p.name,
    fatigue: p.system.fatigue,
    sb: p.system.sb,
    level: p.system.level,
    esl: p.system.esl,
    notes: p.system.notes
  }));
}

/**
 * The header and Profile context: the forms, the attribute rows, the condition and nerve bars, the subtitle field.
 *
 * @param {object} context the template context being built
 * @param {ScarmarkActorSheetBase} sheet
 */
export function prepareHeader(context, sheet) {
  const actor = sheet.document;
  const system = actor.system;
  // Editable inputs must show the STORED (_source) value, never the prepared one: Active Effects add onto fields like attribute base / Fatigue / Move, and the form submits every input on any change (submitOnChange). Showing the effect-boosted value would write it back as the new base and stack the effect again on every edit of any field. Derived totals stay on display.
  const src = actor._source.system ?? {};
  context.forms = formsContextOf(actor);
  context.showBirthInfo = sheet.showBirthInfo;
  context.showSpecialAbilities = sheet.showSpecialAbilities;
  context.attributeRows = attributeRows(sheet.attributeKeys, system, src);
  context.conditionBarPct = conditionBarPct(system.condition?.pct);
  // Nerve: the stress field shows the stored value and only the GM types it; the header bar has its width.
  context.nerve = { stressSource: src.resources?.stress ?? 0, barPct: conditionBarPct(system.nerve?.pct) };
  const sf = sheet.subtitleField;
  if (sf) context.subtitleField = { name: `system.${sf.path}`, label: sf.label, value: system[sf.path] };
}

/**
 * The Skills, Combat skills and Esoterics skill blocks, the traits and the Vitality of the header.
 *
 * @param {object} context the template context being built
 * @param {ScarmarkActorSheetBase} sheet
 * @param {Item[]} items the actor's items in display order
 */
export function prepareSkills(context, sheet, items) {
  const actor = sheet.document;
  context.physicalTraits = items.filter(i => i.type === "trait" && i.system.category === "physical");
  context.psycheTraits = items.filter(i => i.type === "trait" && i.system.category === "psyche");
  const skillBlocks = skillGroups(sheet.skillCategories, skillsOf(actor), skill => sheet.showSkill(skill));
  context.skillCategories = languageSplit(skillBlocks.filter(group => !group.tab));
  context.vitality = headerSkill(skillsOf(actor));
  context.combatSkills = skillBlocks.find(group => group.tab === "combat") ?? null;
  const { sorcery, faith } = esotericSplit(skillBlocks.find(group => group.tab === "esoterics"));
  context.sorcery = sorcery;
  // A sheet without religion skills (a creature) has no Faith block.
  context.faith = sheet.showSkill({ system: { category: "esoterics", esotericKind: "religion" } }) ? faith : null;
}

/**
 * The Gear, Containers and chest context: the item lists, the formulas, the armor durability, the container blocks.
 *
 * @param {object} context the template context being built
 * @param {ScarmarkActorSheetBase} sheet
 * @param {Item[]} items the actor's items in display order
 */
export function prepareInventory(context, sheet, items) {
  const actor = sheet.document;
  Object.assign(context, inventoryLists(items));
  context.formulaInfo = formulaRows(context.formulaItems);
  // A sheet with an Armor tab lists the worn armor and the ready weapons on the Gear tab too, marked as in use (`inUse`: item id -> true). Natural weapons and armor (a body part, a hide) are on the Combat and Armor tabs only. A chest or a pile has no such tabs and marks nothing.
  context.canWearArmor = Boolean(sheet.constructor.PARTS?.armor);
  context.inUse = {};
  if (context.canWearArmor) {
    context.armorItems = context.armorItems.filter(item => !isNaturalArmor(item.system));
    context.weaponItems = context.weaponItems.filter(item => !isNaturalWeapon(item));
    for (const item of [...context.armorItems.filter(item => isWornArmor(actor, item)), ...context.weaponItems.filter(item => isReadyWeapon(actor, item)), ...context.missileItems.filter(item => isReadyWeapon(actor, item))]) context.inUse[item.id] = true;
  }
  context.armorDur = armorDurability(context.armorItems, game.i18n.localize("SCARMARK.Gear.durHint"));
  context.aspectLetters = Object.values(ASPECT_LETTERS);
  // The buttons under the Armor tab figure: all (the layers), then one per damage aspect.
  context.armorAspects = Object.entries(DAMAGE_ASPECTS).map(([key, label]) => ({ key, label }));
  context.isChest = actor.type === "container";
  context.containerRows = context.isChest ? [] : containerRows(items);
  context.chest = context.isChest ? chestGroups(items) : { groups: [] };
  context.containers = containerBlocks(items);
}

/**
 * The weight context: the gear summary, what the passengers on the token weigh (it joins the gear weight in a column of the table and the capacity line) and the default body weight.
 *
 * @param {object} context the template context being built
 * @param {Actor} actor
 */
export function prepareWeight(context, actor) {
  const system = actor.system;
  context.gearSummary = system.gearSummary;
  const passengers = system.load?.passengers ?? [];
  const livingKg = passengers.reduce((sum, passenger) => sum + passenger.kg, 0);
  context.livingLoad = passengers.length ? { kg: livingKg, names: passengers.map(passenger => passenger.name).join(", ") } : null;
  context.gearTotal = (system.gearSummary?.total ?? 0) + livingKg * weightUnitsPerKg();
  context.bodyWeightDefault = bodyWeightKg(tokenAreaOf(actor.token ?? actor.prototypeToken), null);
}

/** A weapon aspect number for a table: -1 means the weapon lacks this aspect. */
const aspectCell = (value) => (value < 0 ? "—" : value);

/**
 * The rows of the Melee table: the equipped melee weapons (the rest is on the Gear tab).
 *
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 * @returns {object[]}
 */
export function meleeRows(actor, items) {
  return items.filter(i => i.type === "weapon" && isReadyWeapon(actor, i)).map(w => ({
    id: w.id, name: w.name, img: w.img,
    natural: isNaturalWeapon(w),
    concealed: w.system.concealed,
    canConceal: canBeConcealed(w),
    qty: w.system.quantity, wq: w.system.quality,
    a: effectiveStat(w.system, "attack"), d: effectiveStat(w.system, "defense"), spec: effectiveStat(w.system, "specialization"),
    b: aspectCell(effectiveStat(w.system, "impact.blunt")), e: aspectCell(effectiveStat(w.system, "impact.edged")),
    p: aspectCell(effectiveStat(w.system, "impact.piercing")), f: aspectCell(effectiveStat(w.system, "impact.fire")),
    asl: weaponAsl(actor, w),
    dsl: weaponDsl(actor, w),
    notes: w.system.notes
  }));
}

/**
 * The rows of the Missile table: the equipped missile weapons.
 *
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 * @returns {object[]}
 */
export function missileRows(actor, items) {
  return items.filter(i => i.type === "missile" && isReadyWeapon(actor, i)).map(m => ({
    id: m.id, name: m.name, img: m.img,
    qty: m.system.magic ? magicMissileShots(actor.system.resources?.spiritCapacity, m.system) : m.system.quantity,
    skillName: game.i18n.localize(SCARMARK.combatSkills[m.system.associatedSkill] ?? ""),
    short: `${m.system.range.short}/${m.system.impact.short}`,
    medium: `${m.system.range.medium}/${m.system.impact.medium}`,
    long: `${m.system.range.long}/${m.system.impact.long}`,
    extreme: `${m.system.range.extreme}/${m.system.impact.extreme}`,
    spec: m.system.specialization ?? 0,
    asl: missileAsl(actor, m),
    notes: m.system.notes
  }));
}

/**
 * The Armor Locations with protection summed from the WORN armor pieces covering them (not packed in a container). A DESTROYED piece (AQ 0) is excluded: it no longer protects, so it matches what combat resolution (armorProtection) subtracts. Each row also names its type and side, for the figure of the Armor tab.
 *
 * @param {Actor} actor
 * @param {Item[]} locationItems the actor's armorLocation items
 * @returns {object[]}
 */
export function armorLocationRows(actor, locationItems) {
  return locationItems.map(loc => {
    const type = loc.system.locationType;
    const side = locationSide(loc);
    const covering = coveringArmor(actor, type, side);
    const sum = (aspect) => protectionSum(covering, aspect);
    return {
      id: loc.id,
      name: loc.name,
      type, side,
      layers: covering.length,
      b: sum("blunt"), e: sum("edged"), p: sum("piercing"), f: sum("fire"),
      notes: loc.system.notes
    };
  });
}

/**
 * The Armor tab: the figure and the list of what is worn (the rest is on the Gear tab).
 *
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 * @param {object[]} locationRows the rows of armorLocationRows
 * @returns {{armorDoll: object, armorList: object}}
 */
function armorTab(actor, items, locationRows) {
  const worn = items.filter(i => i.type === "armor" && isWornArmor(actor, i));
  const i18n = { localize: (key) => game.i18n.localize(key), format: (key, data) => game.i18n.format(key, data) };
  return {
    armorDoll: armorDoll(locationRows, worn),
    armorList: armorList(worn, entry => coverageLabel(entry, i18n))
  };
}

/**
 * The rows of the injuries table: the wound level, the days left, the bleeding, and the icons of the row (a fatal wound with the state it leaves, in the form for the wounded one, and an arrowhead in the wound).
 *
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 * @returns {object[]}
 */
export function injuryRows(actor, items) {
  return items.filter(i => i.type === "injury").map(inj => ({
    id: inj.id,
    name: inj.name,
    cause: INJURY_CAUSES[inj.system.aspect] ? game.i18n.localize(INJURY_CAUSES[inj.system.aspect]) : "",
    woundLevel: inj.system.woundLevel,
    daysLeft: inj.system.daysLeft,
    healMode: inj.system.healMode,
    healText: inj.system.healMode === "special" ? inj.system.healCondition : inj.system.healMode === "effect" ? game.i18n.localize("SCARMARK.Injury.healByEffect") : "",
    dying: inj.system.vital === "dying",
    treatable: !inj.system.treated,
    leechable: !inj.system.leeched,
    bleedWl: activeBleedWl(inj.system.heavyBleeding, inj.system.bleedWl),
    heavy: inj.system.heavyBleeding,
    notes: inj.system.notes,
    fatal: inj.system.vital ? game.i18n.localize(vitalStateKey(inj.system.vital, isFemale(actor))) : "",
    arrowhead: inj.system.arrowhead
  }));
}

/**
 * Build the Combat and Armor tab context: the stored Fatigue (typed in the header), melee/missile tables, the armor figure and list, the injuries.
 *
 * @param {object} context the template context being built
 * @param {Actor} actor
 * @param {Item[]} items the actor's items in display order
 */
export function prepareCombat(context, actor, items) {
  const system = actor.system;
  if (!system.resources) return; // stat-less actors (e.g. Container) have no combat block
  context.combat = {
    fatigue: system.resources.fatigue,
    fatigueSource: actor._source.system?.resources?.fatigue ?? system.resources.fatigue
  };
  context.meleeWeapons = meleeRows(actor, items);
  context.missileWeapons = missileRows(actor, items);
  const locationItems = items.filter(i => i.type === "armorLocation");
  Object.assign(context, armorTab(actor, items, armorLocationRows(actor, locationItems)));
  context.injuries = injuryRows(actor, items);
}
