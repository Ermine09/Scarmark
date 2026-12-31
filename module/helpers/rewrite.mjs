/** Immediate effects at work: rewrite the stored values of a character or an item once (rules/rewrite.mjs says what), instead of putting an effect in Effects. */
import { changeOf, changesOf as changeListOf, itemModsOf, rewriteTarget, rewrittenValues, rewrittenItem } from "../rules/index.mjs";
import { EFFECT_TYPE_OF_ITEM, PICK_REF } from "../config/index.mjs";
import { warn } from "./notify.mjs";
import { findSkillByName } from "./skills.mjs";
import { skillLabel, updateSkill } from "./skills.mjs";

/** The stored level of a skill (never the prepared one): a skill of the list in the actor's source, an old skill item in its own. */
const storedLevel = (actor, skill) => (skill.listed ? actor._source.system.skills?.[skill.key]?.level : skill._source.system.level) ?? 0;

/** The changes of effect data that the rules understand (add and set with a number). */
const changesOf = (data) => changeListOf(data).map(changeOf).filter(Boolean);

/** Rewrite the stored attributes, fatigue and skill levels of a character. A key that is not a stored value is reported and skipped. Returns how many values were written. */
async function rewriteActor(actor, changes) {
  const actorValues = {};
  const skillValues = new Map();
  for (const change of changes) {
    const target = rewriteTarget(change.key);
    // A placeholder nobody picked ("a skill of your choice" put on by something other than an action) names nothing to rewrite.
    if (!target || change.key.includes(PICK_REF)) {
      warn("SCARMARK.Effect.cannotRewrite", { key: change.key });
    } else if (target.kind === "actor") {
      actorValues[change.key] = foundry.utils.getProperty(actor._source, change.key) ?? 0;
    } else {
      const skill = findSkillByName(actor, target.name);
      if (skill) skillValues.set(change.key, skill);
      else warn("SCARMARK.Action.noSkill", { actor: actor.name, skill: skillLabel(target.name) });
    }
  }
  const update = rewrittenValues(actorValues, changes);
  if (Object.keys(update).length) await actor.update(update);
  const levels = rewrittenValues(Object.fromEntries([...skillValues].map(([key, skill]) => [key, storedLevel(actor, skill)])), changes);
  for (const [key, skill] of skillValues) await updateSkill(actor, skill, { level: levels[key] });
  return Object.keys(update).length + skillValues.size;
}

/**
 * Apply an immediate effect to a document: rewrite its stored values. A character is rewritten for attributes, fatigue and skill levels; an item that takes effects of its own (config/actions.mjs EFFECT_TYPE_OF_ITEM: gear, missile, container, weapon, armor, injury) for the stats of its modifiers. Returns how many values were written (0 when the effect had nothing it could rewrite there).
 *
 * @param {Actor|Item} document the character or the item
 * @param {object} data the effect data (its changes: set, add, multiply)
 */
export async function rewriteDocument(document, data) {
  const changes = changesOf(data);
  if (document.documentName === "Actor") return rewriteActor(document, changes);
  if (!EFFECT_TYPE_OF_ITEM[document.type]) return 0;
  const update = rewrittenItem(document.type, document._source.system, itemModsOf([{ system: { changes } }]));
  if (Object.keys(update).length) await document.update(update);
  return Object.keys(update).length;
}
