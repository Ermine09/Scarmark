/** The view model of the Esoterics Statistics block of the Esoterics tab. Pure. */
import { isReligionSkill } from "../rules/index.mjs";

/**
 * Context for the "Esoterics Statistics" block of the Esoterics tab.
 *
 *  - Spirit Capacity: a PLAIN number field (`system.resources.spiritCapacity`).
 *    Arcane casting capacity is set by Spirit (Spirit 13 = 13 points); the pool is stored independently of it. Artifact/Rune Use spends it; Recharge
 *    restores it to effective Spirit.
 *    The effective Spirit is shown beside it as a reminder.
 *  - Faith Points: NOT a copy. Each Religion skill's own `faithPoints` is shown and
 *    edited right here, so overwriting the field overwrites the skill, and a roll of
 *    an Invocation (which takes Faith Points off the skill) changes it at once. An actor
 *    with several Religion skills gets one field per skill.
 *
 * @param {{system?: object, sourceSystem?: object, _source?: {system?: object}}} actor plain data: `system` (prepared) and `sourceSystem` (stored: the input writes the source, so the stored value is shown, not the prepared one). An actor is accepted too, its `_source.system` is the stored one.
 * @param {Iterable<object>} skills  The actor's skills (helpers/skills.mjs skillsOf: the skills of the list and old skill items).
 * @returns {{spiritCapacity: number, spirit: (number|null), religions: {id: string, name: string, fp: number}[], manyReligions: boolean}}
 */
export function esotericsStatistics(actor, skills) {
  const system = actor.system ?? {};
  const stored = actor.sourceSystem ?? actor._source?.system;
  const religions = [...skills]
    .filter(isReligionSkill)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(s => ({ id: s.id, name: s.name, fp: s.system.faithPoints ?? 0 }));
  return {
    spiritCapacity: stored?.resources?.spiritCapacity ?? system.resources?.spiritCapacity ?? 0,
    spirit: system.attributes?.spi?.effective ?? null,
    religions,
    manyReligions: religions.length > 1
  };
}
