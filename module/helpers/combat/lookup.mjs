/** Skill and weapon lookups: ESL, attack/defense skill levels, aspects, body parts and shields. */

import { COMBAT_SKILLS, COMBAT_SKILL_NAMES, ARMOR_BLOCK_SKILL, DAMAGE_ASPECTS, DODGE_SKILL } from "../../config/index.mjs";
import { rangedBlockShields, effectiveStat, keyOf, slug, weaponIsReady, bodyState, halvedDodge, dodgeVsMissile } from "../../rules/index.mjs";
import { outnumberedPenalty } from "../../data/base-actor-schema.mjs";
import { findSkillByName } from "../skills.mjs";

/** Every damage aspect key, in damageAspects order (blunt, edged, piercing, fire). */
export const ALL_ASPECTS = Object.keys(DAMAGE_ASPECTS);

/** The actor's combat skill item for a key of COMBAT_SKILLS: by its English name, else by the label in the user's language. */
export function combatSkillItem(actor, key) {
  const label = COMBAT_SKILLS[key];
  if (!label) return undefined;
  return findSkillByName(actor, COMBAT_SKILL_NAMES[key]) ?? findSkillByName(actor, game.i18n.localize(label));
}

const combatSkillEsl = (actor, key) => combatSkillItem(actor, key)?.system.esl ?? 0;

/** The ESL of the actor's Dodge skill (0 without one). */
const dodgeEsl = (actor) => findSkillByName(actor, DODGE_SKILL)?.system.esl ?? 0;

/**
 * The base of a Dodge against an attack. A body state that halves Dodge halves it once in melee and twice against any missile; without one, only a High-Velocity Missile halves it.
 *
 * @param {Actor} actor the defender
 * @param {{missile?: boolean, velocity?: "low"|"high"}} [attack]
 */
export function dodgeAgainst(actor, { missile = false, velocity } = {}) {
  const dodge = dodgeEsl(actor);
  if (bodyState(actor.statuses).dodgeHalved) return halvedDodge(dodge, missile);
  return missile ? dodgeVsMissile(dodge, velocity) : dodge;
}

/** A weapon's Attack Skill Level: the combat skill's ESL + the weapon's attack and specialization + the actor's melee attack modifier. */
export const weaponAsl = (actor, w) => combatSkillEsl(actor, w.system.associatedSkill) + effectiveStat(w.system, "attack") + effectiveStat(w.system, "specialization") + (actor.system.mods?.meleeAttack ?? 0);

/** A weapon's Defense Skill Level: the combat skill's ESL + the weapon's defense and specialization + the actor's melee defense modifier. */
export const weaponDsl = (actor, w) => combatSkillEsl(actor, w.system.associatedSkill) + effectiveStat(w.system, "defense") + effectiveStat(w.system, "specialization") + (actor.system.mods?.meleeDefense ?? 0);

/** The Defense Skill Level of blocking with a body location, no weapon: the combat skill's ESL + the actor's melee defense modifier. */
export const armorBlockDsl = (actor) => combatSkillEsl(actor, ARMOR_BLOCK_SKILL) + (actor.system.mods?.meleeDefense ?? 0);

/** A missile's ASL before range, aim, the dialog modifier and the target's status. Shown on the sheet and rolled in attack.mjs. */
export const missileAsl = (actor, m) => combatSkillEsl(actor, m.system.associatedSkill) + (m.system.specialization ?? 0) + (actor.system.mods?.missileAttack ?? 0);

/** Situational mod on EVERY defense roll of this actor: the generic defense mod
 *  (e.g. Stunned -30) minus the fixed Outnumbered penalty (2 = -20, 3+ = -30). */
export const defenseSituational = (actor) => (actor.system.mods?.defense ?? 0) - outnumberedPenalty(actor);

/** Aspects the weapon actually has (impact >= 0; -1 means "no such aspect"). */
export const availableAspects = (weapon) => ALL_ASPECTS.filter(a => (weapon.system.impact[a] ?? 0) >= 0);

/** The weapon's strongest available aspect. */
export function bestAspectKey(weapon) {
  const avail = availableAspects(weapon);
  if (!avail.length) return "blunt";
  return avail.reduce((best, a) => (effectiveStat(weapon.system, `impact.${a}`) > effectiveStat(weapon.system, `impact.${best}`) ? a : best), avail[0]);
}

/** WQ 0 (or less) is the "not breakable" sentinel: natural weapons / body parts. */
export const isBodyPart = (weapon) => !!weapon && (weapon.system?.natural === true || (weapon.system?.quality ?? 0) <= 0);

/** Is the actor's weapon or missile equipped (rules/weapon-ready.mjs)? Only those fight. */
export const isReadyWeapon = (actor, item) => weaponIsReady(item, Boolean(item.system.container && actor.items.get(item.system.container)));

/** The actor's equipped items of a type ("weapon" or "missile"). */
export const readyItems = (actor, type) => actor.items.filter(i => i.type === type && isReadyWeapon(actor, i));

/** The actor's equipped weapons that are not broken (what a fight offers to fight with). */
export const readyWeapons = (actor) => readyItems(actor, "weapon").filter(item => !item.system.broken);

/** A shield: by the isShield flag, or (fallback) the key of a known shield. */
export function isShield(weapon) {
  if (!weapon) return false;
  if (weapon.system.isShield) return true;
  return rangedBlockShields("low").map(slug).includes(keyOf(weapon));
}

/** A placed token for this actor (prefer a controlled one). */
export function actorToken(actor) {
  return canvas.tokens?.controlled?.find(t => t.actor === actor)
    ?? canvas.tokens?.placeables?.find(t => t.actor === actor)
    ?? null;
}
