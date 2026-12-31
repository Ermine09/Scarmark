/**
 * What every actor type with attributes shares: the attribute and resource schema builders, the modifier accumulators (buildMods), the derived-stats chain (applyDerivedCombat) and the base data model class the character, creature, npc and animal models extend.
 *
 * This file only reads the actor and writes its derived fields. Every calculation lives in rules/ (derived.mjs, inventory.mjs, combat.mjs); the numbers in config/.
 */
import { weightUnitsPerKg } from "../foundry/settings.mjs";
import { outnumberedPenaltyFor, attributeSkillShift, nerveOf, enduranceOf, loadState, conditionState, conditionPctOf, conditionResourceOf, moveOf, moveResourceOf, skillPenaltyOf, skillOverridesOf, sunsignBonusOf, skillCategoryMod, fatiguePenaltyOf, loadKgOf, woundLevelOf, worstVital, conditionOf, effectiveAttribute, skillEslOf, gearSummary, gearIsCarried, buildRollMods, refersTo, skillRecords, statChangesOf, derivedStatOf, applyItemMods, effectiveStat, bodyState, bodyStateSkillMod, activeBleedWl } from "../rules/index.mjs";
import { ATTRIBUTES, SKILL_CATEGORIES, LEGACY_SKILL_CATEGORIES, ENDURANCE_ATTRIBUTES, LOAD_CAPACITY_ATTRIBUTES, CONDITION_INITIAL, CONDITION_MAX_FLOOR, ATTRIBUTE_BASE_INITIAL, SKILL_MOD_KEY_PREFIX, NERVE_ATTRIBUTE } from "../config/index.mjs";
import { migrateLegacyAttributes } from "./migrations.mjs";
import { actorSkillsField } from "./shared-fields.mjs";
import { passengersOf } from "../helpers/carrying.mjs";
import { skillName } from "../helpers/skills.mjs";

const fields = foundry.data.fields;

/**
 * Build the {base} SchemaField for a given list of attribute keys.
 * Character and NPC use all 9; Creature and Animal omit Presence.
 */
const buildAttributeFields = (keys) => Object.fromEntries(keys.map(key => [key, new fields.SchemaField({
  base: new fields.NumberField({ required: true, integer: true, initial: ATTRIBUTE_BASE_INITIAL, min: 0 })
})]));

/**
 * Shared resource block. Fatigue is the only manual penalty input. Spirit and Will
 * Capacity are plain stored pools. Condition and Move are DERIVED (applyDerivedCombat
 * overwrites them on every preparation); the fields stay in the schema so token bars
 * can show them.
 */
function buildResourceField() {
  return new fields.SchemaField({
    fatigue: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
    // Stress points the GM gives (since 1.5.6): Nerve = stored WIL - stress (rules/derived.mjs nerveOf).
    stress: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
    condition: new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: CONDITION_INITIAL, min: 0 }),
      max: new fields.NumberField({ required: true, integer: true, initial: CONDITION_INITIAL, min: CONDITION_MAX_FLOOR })
    }),
    // Move in whole metres (grid squares) = effective AGL.
    move: new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      max: new fields.NumberField({ required: true, integer: true, initial: 0 })
    }),
    // Arcane casting capacity, set by Spirit: a plain stored pool (Esoterics tab),
    // spent by Artifact/Rune Use and restored by Recharge. willCapacity was the same for Will; nothing reads it since 1.2.2.
    spiritCapacity: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
    willCapacity: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
  });
}

/**
 * Base of the character, creature, npc and animal data models. A subclass sets
 * `attributeKeys` (its attribute list) and builds its own schema; migration, the
 * modifier accumulators and the derived chain are shared here.
 */
export class ScarmarkActorData extends foundry.abstract.TypeDataModel {

  /** The attribute keys of this actor type (SCARMARK.characterAttributeKeys or creatureAttributeKeys). */
  static attributeKeys = [];

  /** The start of every actor schema: the attributes of this type, the resources, then the skills it has (config/skills.mjs). */
  static baseSchema() {
    return { attributes: new fields.SchemaField(buildAttributeFields(this.attributeKeys)), resources: buildResourceField(), skills: actorSkillsField(),
      // Body weight in kg that replaces the default of the token size (null = the default, rules/carrying.mjs bodyWeightKg).
      weightOverride: new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 }) };
  }

  /** @override - fold the pre-1.0.36 attributes (EYE/HRG/SML, VOI/COM, AUR) into PER/PRE/SPI (no PRE when the type has none). */
  static migrateData(source) {
    migrateLegacyAttributes(source.attributes, this.attributeKeys);
    return super.migrateData(source);
  }

  /** @override - init the effect modifier accumulators before Active Effects apply, and build the skills. */
  prepareBaseData() {
    this.mods = buildMods();
    // The roll modifiers (bonuses to the target of a roll, not to a stat): effects add into them, the rolls read them (rules/roll-mods.mjs).
    this.rollMods = buildRollMods();
    // The skills of the list the actor has. Built here, before Active Effects apply, so the Skill Base comes from the stored attribute bases (as it did when skills were items, prepared before the effects); applyDerivedCombat finishes their ESL.
    this.skillList = skillRecords(this.skills, this.attributes, skillName);
    // The stored attribute values, before the effects apply: Endurance, the capacity, Vitality and Nerve come from them, and a skill feels only the difference to them (rules/derived.mjs attributeSkillShift).
    for (const attr of Object.values(this.attributes ?? {})) if (attr && typeof attr === "object") attr.stored = attr.base;
  }

  /** @override */
  prepareDerivedData() {
    applyDerivedCombat(this, this.parent);
  }
}

/**
 * Carried weight by category of an actor's items (see rules/inventory.mjs gearSummary and gearIsCarried).
 * Used by the derived chain and by the container actor.
 */
export function computeGearSummary(actor) {
  return gearSummary(actor.items, gearIsCarried(id => actor.items.get(id)));
}

/**
 * Zeroed modifier accumulators, initialised in each Actor model's
 * prepareBaseData (which runs BEFORE Active Effects apply). Effects ADD into
 * these `system.mods.*` paths; applyDerivedCombat + the combat rolls then READ
 * them. This is what lets an Active Effect touch a DERIVED stat (skill ESL, UP,
 * PP, ASL/DSL, ...) even though those are computed after effects are applied.
 *
 *  - meleeAttack/meleeDefense/missileAttack : flat mods to weapon ASL / DSL / missile ASL
 *  - incomingMelee/incomingMissile          : flat mod added to an ATTACKER's ASL when
 *                                             THIS actor is the target (Prone/Pinned Down);
 *                                             read at attack-declaration time, not here
 *  - endurance                              : flat mod to Endurance (and so Condition)
 *  - injury                                 : simulated Wound Levels from an effect (lowers
 *                                             Condition like a real wound, but expires with
 *                                             the effect; e.g. a self-clearing
 *                                             poison; negative = pain relief)
 *  - outnumbered                            : number of attackers (GM-set); defense-only
 *                                             penalty, see OUTNUMBERED_STEPS in config/combat.mjs
 *  - defense                                : flat mod to EVERY defense roll (Block, Dodge,
 *                                             Riposte, Counterattack; melee + missile), e.g. Stunned
 *  - impact                                 : flat mod to the Impact of Close / Unarmed strikes
 *  - skills.{category|psionic}              : flat mod to every skill's ESL in that category
 *  - skill[<Skill Name>]                    : flat mod to one named skill's ESL
 *  - move                                   : flat mod to Move (metres), never below 0 (rules/derived.mjs moveOf)
 * Endurance, Move and a skill's ESL also take a multiply, at least, at most or set of their key, and two keys have no accumulator of their own (Foundry makes it when an effect adds to it): condition (Condition after the wounds, never below 0 or above Endurance) and burden (the load steps, 0 to the actor's base AGL). The derived chain applies those itself (rules/derived.mjs derivedStatOf).
 * (Fatigue and Attributes are modified on their BASE fields directly, so they
 *  need no accumulator here.)
 */
function buildMods() {
  return {
    meleeAttack: 0,
    meleeDefense: 0,
    missileAttack: 0,
    incomingMelee: 0,
    incomingMissile: 0,
    injury: 0,
    endurance: 0,
    outnumbered: 0,
    defense: 0,
    impact: 0,
    move: 0,
    // The current categories plus the pre-1.0.51 keys, still honoured so old Active Effects keep working.
    skills: Object.fromEntries([...SKILL_CATEGORIES, "psionic", ...Object.keys(LEGACY_SKILL_CATEGORIES)].map(key => [key, 0])),
    skill: {}
  };
}

/** Defense-only Outnumbered penalty of an actor (positive size; callers subtract it): reads mods.outnumbered, the rule is rules/combat.mjs outnumberedPenaltyFor. */
export function outnumberedPenalty(actor) {
  return outnumberedPenaltyFor(actor?.system?.mods?.outnumbered ?? 0);
}

/**
 * The full derived chain, shared by every actor type with attributes. Runs in the
 * Actor's prepareDerivedData, after the items are prepared (weights final) and the
 * Active Effects applied, so each `system.attributes[k].base` already holds the
 * stored value plus effects. The numbers are in config/penalties.mjs; the
 * calculations in rules/derived.mjs.
 *
 *  1. Fatigue  -> -1 to every attribute per FATIGUE_STEP points.
 *  2. Endurance = round(average of the STORED ENDURANCE_ATTRIBUTES) + mods.endurance:
 *     no effect on an attribute and no fatigue changes it (the owner's decision of 2026-12-02).
 *  3. Load: capacity in kg = the sum of the STORED LOAD_CAPACITY_ATTRIBUTES, then
 *     mods.capacity; -1 AGL per started LOAD_STEP above it. The number of those
 *     steps is shown as "Burden" in the sheet header.
 *  4. Condition = Endurance - WL (all injury items: wounds, diseases, poisons,
 *     plus mods.injury); a vital wound (VITAL_WOUNDS) forces it to 0. Its band
 *     takes the WOUND_ATTRIBUTES points (CONDITION_BANDS).
 *  5. Effective attributes = base - the penalties above (min 0); Move = AGL.
 *     Nerve = stored WIL - the stress points (system.nerve).
 *  6. Skills: ESL = SL + Zodiac Sign bonus + category mod + skill mod + the shift of
 *     its attribute: (effective - stored) x ATTRIBUTE_SKILL_STEP (rules/derived.mjs
 *     attributeSkillShift), so an effect, fatigue, a wound or the load on its attribute
 *     moves it and a manual change of the stored attribute does not (since 1.5.6).
 *     Vitality (computed from the stored STA) takes no shift; a psionic talent takes the
 *     fixed penalty (fatigue steps + wound band points) x SKILL_PENALTY_PER_POINT
 *     (rules/derived.mjs skillPenaltyOf) instead. A skill is also changed by an effect on
 *     its own key (system.mods.skill.<Name>) or on its category. An Override effect on
 *     the skill replaces the whole result. A body state (Grappled,
 *     Entangled, Prone) takes its penalty off every skill but Vitality, and sets Move.
 *
 * Several derived values are read by macros and templates (persisted contract in
 * docs/AGENTS.md), so they stay even where the code itself does not read them:
 * heavyBleed, condition.penalty, load.max, sunsignBonus.
 *
 * @param {object} system  The Actor system data model (this).
 * @param {Actor}  actor   The owning Actor (this.parent).
 */
export function applyDerivedCombat(system, actor) {
  const mods = system.mods ?? buildMods();
  const attributes = system.attributes ?? {};
  // The changes of the effects per key: the derived stats apply their multiplies and sets themselves.
  const changes = statChangesOf(actor.appliedEffects ?? []);
  const ctx = {
    system, actor, mods, attributes, changes,
    // Rounded: an effect that multiplies an attribute base can leave a fraction.
    base: (k) => Math.round(attributes[k]?.base ?? 0),
    // The stored value (before the effects, rules above); an attribute prepared without it counts as unchanged by effects.
    stored: (k) => Math.round(attributes[k]?.stored ?? attributes[k]?.base ?? 0),
    derived: (key, value) => Math.round(derivedStatOf(value, mods[key.slice("system.mods.".length)] ?? 0, changes[key]))
  };
  // 1. Fatigue (stored value + effects: hangover, disease, stimulants ...).
  const fatiguePenalty = fatiguePenaltyOf(system.resources?.fatigue);
  // 2. to 5.
  const endurance = deriveEndurance(ctx);
  const load = deriveLoad(ctx);
  const condition = deriveCondition(ctx, endurance);
  writeDerived(ctx, { fatiguePenalty, endurance, load, condition });
  // 6.
  applySkillEsl(ctx, { fatiguePenalty, woundPenalty: condition.woundPenalty });
}

/** Step 2: Endurance, from the stored attributes: no effect on an attribute and no fatigue changes it, an effect on Endurance does (the owner's decision of 2026-12-02). */
function deriveEndurance({ stored, derived }) {
  return Math.max(0, derived("system.mods.endurance", enduranceOf(ENDURANCE_ATTRIBUTES.map(stored))));
}

/** Step 3: the load. The kg carried, the capacity (stored attributes; an effect changes it through system.mods.capacity), the overload steps and the gear summary. Stored weights are kg (legacy 0.5 kg ounces before the metric switch). */
function deriveLoad({ actor, base, stored, derived }) {
  const gear = computeGearSummary(actor);
  const unitsPerKg = weightUnitsPerKg();
  const passengers = passengersOf(actor, unitsPerKg);
  const loadKg = Math.round((loadKgOf(gear.total, unitsPerKg) + passengers.reduce((sum, p) => sum + p.kg, 0)) * 1000) / 1000;
  const capacityKg = Math.max(0, derived("system.mods.capacity", LOAD_CAPACITY_ATTRIBUTES.reduce((sum, k) => sum + stored(k), 0)));
  const state = loadState(loadKg, capacityKg, base("agl"));
  const steps = Math.min(base("agl"), Math.max(0, derived("system.mods.burden", state.steps)));
  return { gear, unitsPerKg, passengers, loadKg, capacityKg, state, steps };
}

/** Step 4: the Wound Level, the Condition and its band. An effect on Condition never lifts it above Endurance (a negative Wound Level, pain relief, still can, as before). */
function deriveCondition({ actor, mods, derived }, endurance) {
  const injuries = actor.items.filter(i => i.type === "injury");
  // The Wound Level and Heavy Bleeding of an injury with the effects on that injury (rules/item-mods.mjs injuryEffective).
  const wl = woundLevelOf(injuries.map(i => effectiveStat(i.system, "woundLevel") + activeBleedWl(effectiveStat(i.system, "heavyBleeding"), i.system.bleedWl)), mods.injury);
  const vital = worstVital(injuries.map(i => i.system.vital));
  const woundedCondition = conditionOf(endurance, wl, vital);
  const value = vital ? 0 : Math.max(0, Math.min(Math.max(endurance, woundedCondition), derived("system.mods.condition", woundedCondition)));
  const { share, band, penalty: woundPenalty } = conditionState(value, endurance, vital);
  const heavyBleed = injuries.filter(i => effectiveStat(i.system, "heavyBleeding")).length;
  return { value, wl, vital, share, band, woundPenalty, heavyBleed };
}

/** Step 5: the effective attributes (only the configured keys: an old effect on a vanished attribute may have left a stray entry), Move, and every derived value written onto the system data. Grappled, Entangled and Prone set Move here, the skills in applySkillEsl. */
function writeDerived({ system, actor, attributes, base, stored, derived }, { fatiguePenalty, endurance, load, condition }) {
  for (const k of Object.keys(ATTRIBUTES).filter(key => attributes[key])) attributes[k].effective = effectiveAttribute(k, base(k), { fatiguePenalty, loadSteps: load.steps, woundPenalty: condition.woundPenalty });
  const move = Math.max(0, Math.round(derived("system.mods.move", moveOf(attributes.agl?.effective)) * bodyState(actor.statuses).move));

  system.fatiguePenalty = fatiguePenalty;
  system.endurance = endurance;
  system.wl = condition.wl;
  system.heavyBleed = condition.heavyBleed;
  system.condition = { value: condition.value, max: endurance, pct: conditionPctOf(condition.share), band: condition.band, vital: condition.vital, penalty: condition.woundPenalty };
  system.load = {
    kg: load.loadKg,
    capacity: load.capacityKg,
    max: load.state.max,
    pct: load.state.pct,
    steps: load.steps,
    ...(load.passengers.length ? { passengers: load.passengers } : {}),
    overMax: load.state.overMax
  };
  // The sheet header keeps its "Burden" label for the overload steps (1 = -1 AGL).
  system.burden = load.steps;
  system.move = move;
  // Nerve: the stored WIL minus the stress the GM gives (shown in the header and on the Skills tab).
  if (attributes[NERVE_ATTRIBUTE]) system.nerve = nerveOf(stored(NERVE_ATTRIBUTE), system.resources?.stress);
  // Token bars read the resource fields: keep them in step with the derived values.
  if (system.resources?.condition) Object.assign(system.resources.condition, conditionResourceOf(condition.value, endurance));
  if (system.resources?.move) Object.assign(system.resources.move, moveResourceOf(move));
  // Shown capacity, in the stored weight unit.
  system.gearSummary = { ...load.gear, capacity: load.capacityKg * load.unitsPerKg, endurance };
}

/**
 * The skill mod of one skill or psionic item: its own changes (system.mods.skill.<reference>, a reference naming it by key or name, rules/names.mjs refersTo) summed. The accumulator is the add while the key has only adds and sets; a multiply, at least or at most changes it too (`scaling`), so then the adds are summed from the changes and those apply to the ESL (a set is the override).
 * @param {object} item  The skill or psionic item (or a skill list entry).
 * @param {object} mods  The mods of the actor (mods.skill is a reference to value map).
 * @param {Array<[string, object[]]>} skillChanges  The changes of the effects per skill reference.
 * @returns {{skillMod: number, scaling: object[]}}
 */
export function skillModOf(item, mods, skillChanges) {
  const own = skillChanges.filter(([reference]) => refersTo(item, reference)).flatMap(([, list]) => list);
  const scaling = own.filter(change => change.type !== "add" && change.type !== "override");
  const skillMod = scaling.length
    ? own.filter(change => change.type === "add").reduce((sum, change) => sum + change.value, 0)
    : Object.entries(mods.skill).reduce((sum, [reference, value]) => sum + (refersTo(item, reference) && Number.isFinite(value) ? value : 0), 0);
  return { skillMod, scaling };
}

/**
 * Step 6 for one item: its ESL = SL + Zodiac Sign bonus + category mod + skill mod - penalty, an Override effect replacing the whole result, scaling changes applied on top. A skill feels effects, fatigue, wounds and the load through its attribute (attributeSkillShift); a computed one (Vitality) through none of them; the psionic talents keep the fixed penalty of fatigue and wounds.
 * @param {object} item  The skill or psionic item.
 * @param {object} p  `sunsignBonus`, `skillMod`, `scaling`, `override` (undefined without one), `penalty` (the item's own), `bodyPenalty` (the body state's), `categoryMod`.
 * @returns {number}
 */
export function eslOf(item, { sunsignBonus, skillMod, scaling, override, penalty, categoryMod }) {
  const esl = skillEslOf({ level: item.system.level, sunsignBonus, categoryMod, skillMod, penalty, override });
  return override === undefined && scaling.length ? Math.max(0, Math.round(applyItemMods(esl, scaling))) : esl;
}

/** Step 6: the ESL of every skill of the list, the old skill items the list does not know and the psionic talents (items). */
function applySkillEsl({ system, actor, mods, attributes, changes }, { fatiguePenalty, woundPenalty }) {
  const state = bodyState(actor.statuses);
  const skillPenalty = skillPenaltyOf({ fatiguePenalty, woundPenalty });
  system.skillPenalty = skillPenalty;
  const skillOverrides = skillOverridesOf(actor.appliedEffects ?? []);
  const skillChanges = Object.entries(changes).filter(([key]) => key.startsWith(SKILL_MOD_KEY_PREFIX)).map(([key, list]) => [key.slice(SKILL_MOD_KEY_PREFIX.length), list]);
  const items = actor.items.filter(item => (item.type === "skill") || (item.type === "psionic"));
  for (const item of [...(system.skillList ?? []), ...items]) {
    const sunsignBonus = sunsignBonusOf(item.system.sunsignBonuses, system.sunsign);
    item.system.sunsignBonus = sunsignBonus;
    const { skillMod, scaling } = skillModOf(item, mods, skillChanges);
    const override = Object.entries(skillOverrides).find(([reference]) => refersTo(item, reference))?.[1];
    const ownPenalty = item.type === "psionic" ? skillPenalty
      : item.derived ? 0
        : -attributeSkillShift(attributes, [item.system.attribute1, item.system.attribute2, item.system.attribute3].filter(Boolean));
    item.system.esl = eslOf(item, { sunsignBonus, skillMod, scaling, override, penalty: ownPenalty - bodyStateSkillMod(state, item), categoryMod: skillCategoryMod(item.type, item.system.category, mods.skills) });
  }
}
