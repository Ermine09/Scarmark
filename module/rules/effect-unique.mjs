/** "Unique" effects: an effect with the unique box ticked cannot exist twice on the same item or actor. Pure. */
import { FLAGS } from "../constants.mjs";
import { EFFECT_TAG_GRADES } from "../config/effect-tags.mjs";
import { effectFlags, effectTags } from "./effect-flags.mjs";
import { isToxicityEffect } from "./toxicity.mjs";
import { nameKey } from "./names.mjs";

/** Whether the effect has its unique box ticked. */
export const isUniqueEffect = (effect) => effectFlags(effect)[FLAGS.unique] === true;

/**
 * What makes two effects "the same effect": the compendium entry they were copied from (an alteration, a library effect, or any compendium drop), else their name.
 *
 * @param {{name?: string, flags?: object, _stats?: {compendiumSource?: string}}} effect an effect as plain data
 * @returns {string}
 */
export function effectIdentity(effect) {
  const scope = effectFlags(effect);
  return scope[FLAGS.improvedBy] || scope[FLAGS.librarySource] || effect?._stats?.compendiumSource || `name:${nameKey(effect?.name)}`;
}

/**
 * The effect that blocks adding `candidate`, or null: one that is the same effect while either of them has the unique box ticked. The toxicity effect of an item (named like the item, like its other effect) never conflicts and is never in the way: two drinks add two toxicities.
 *
 * @param {Array<object>} existing the effects the document already has
 * @param {object} candidate the effect about to be added
 * @returns {object|null}
 */
export function uniqueConflict(existing, candidate) {
  if (isToxicityEffect(candidate)) return null;
  const identity = effectIdentity(candidate);
  const candidateUnique = isUniqueEffect(candidate);
  return (existing ?? []).find(effect => !isToxicityEffect(effect) && (candidateUnique || isUniqueEffect(effect)) && effectIdentity(effect) === identity) ?? null;
}

/** The highest grade of a family that the effect has (an index into the grades), or -1. */
const gradeOf = (effect, grades) => Math.max(-1, ...effectTags(effect).map(tag => grades.indexOf(tag)));

/**
 * The effect of the same family with a higher grade than `candidate`, or null: the candidate does not take hold, only the strongest of a family counts (a Makové mléko after an Opium, a mild poison on someone with a strong one). An equal grade is no stronger one.
 *
 * @param {Array<object>} existing the effects the document already has
 * @param {object} candidate the effect about to be added
 * @returns {object|null}
 */
export function outrankingEffect(existing, candidate) {
  for (const grades of Object.values(EFFECT_TAG_GRADES)) {
    const rank = gradeOf(candidate, grades);
    if (rank < 0) continue;
    const stronger = (existing ?? []).find(effect => gradeOf(effect, grades) > rank);
    if (stronger) return stronger;
  }
  return null;
}

/**
 * The effects that `candidate` replaces: those of the same family (poison) with a lower grade than the candidate's. A weaker or equal effect never removes a stronger one.
 *
 * @param {Array<object>} existing the effects the document already has
 * @param {object} candidate the effect about to be added
 * @returns {Array<object>}
 */
export function supersededEffects(existing, candidate) {
  const result = [];
  for (const grades of Object.values(EFFECT_TAG_GRADES)) {
    const rank = gradeOf(candidate, grades);
    if (rank < 0) continue;
    for (const effect of existing ?? []) {
      const other = gradeOf(effect, grades);
      if (other >= 0 && other < rank && !result.includes(effect)) result.push(effect);
    }
  }
  return result;
}
