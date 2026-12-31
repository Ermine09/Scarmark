/** Pieces the dice modules share: the d100 roll, the d100 test card, the targets of skill, attribute and Shock tests, the acting actor and Fatigue. */
import { testCard, speak, cardLine, cardText, actorName } from "../chat.mjs";
import { NERVE_ATTRIBUTE } from "../../config/index.mjs";
import { outcomeLevel, forcedOutcome, forceLevel, capTarget, actorRollBonus, attributeRoll, skillRoll, shockTarget, itemNames, attributeStateMod } from "../../rules/index.mjs";

/**
 * Roll a d100 against a finished target. An effect of the actor that forces the outcome of a roll of these scopes (rules/roll-mods.mjs forcedOutcome) turns the level, and the note says so: the dice, who succeeds or fails, and the effects that made it so. A roll the effect did not turn has no note.
 * @param {number} target the (capped) target number
 * @param {Actor|null} [actor] who rolls (whose effects can force the outcome)
 * @param {string[]} [scopes] what the roll is, the scopes of its roll modifiers (rules/roll-mods.mjs)
 * @returns {Promise<{roll: Roll, level: "cs"|"ms"|"mf"|"cf", note: string}>} the evaluated roll, its success level and the line for its test block (HTML, "" when nothing was forced)
 */
export async function rollD100(target, actor = null, scopes = []) {
  const roll = await new Roll("1d100").evaluate();
  const rolled = outcomeLevel(roll.total, target);
  const forced = forcedOutcome(actor?.appliedEffects, scopes);
  const level = forceLevel(rolled, forced.outcome);
  const note = level === rolled ? "" : cardLine(cardText(`SCARMARK.ForcedOutcome.${forced.outcome}`, { roll: roll.total, actor: actorName(actor.name), reasons: forced.by.join(", ") }), "forced-outcome");
  return { roll, level, note };
}

/**
 * Roll a plain d100 test against a finished target (`scopes`: what the roll is, see rollD100) and post the result card: the shared tail of the attribute and skill tests (each builds its own target first). Returns { roll, level } so a caller can act on the outcome.
 */
export async function rollD100Test(actor, title, target, scopes = []) {
  const { roll, level, note } = await rollD100(target, actor, scopes);
  await speak(actor, testCard({ title, target, roll: roll.total, level, note }), { rolls: [roll] });
  return { roll, level };
}

/** The title of a test card, from SCARMARK.TestTitle with the name of the skill or attribute: "Agility Test" in English, "Prokaž Hbitost" in Czech (a language puts the words in its own order). */
export const testTitle = (name) => game.i18n.format("SCARMARK.TestTitle", { name });

/** The title of the test card of a skill (not an attribute): "<name> Test" in English, "<name> - obstojíš?" in Czech. */
export const skillTestTitle = (name) => game.i18n.format("SCARMARK.TestTitleSkill", { name });

/** The capped target of a test of an attribute: its effective value x multiplier + modifier + the roll modifiers of effects + the penalty of a body state (rules/body-states.mjs). */
export const attributeTarget = (actor, key, multiplier, modifier = 0) =>
  capTarget((actor.system.attributes[key].effective * multiplier) + modifier + actorRollBonus(actor, attributeRoll(key)) + attributeStateMod(actor.statuses, key));

/** The capped target of a test of nerve (Nerve x multiplier + modifier, rules/derived.mjs nerveOf): the roll modifiers of effects on WIL tests count for it too, a body state does not. */
export const nerveTarget = (actor, multiplier, modifier = 0) =>
  capTarget(((actor.system.nerve?.value ?? 0) * multiplier) + modifier + actorRollBonus(actor, attributeRoll(NERVE_ATTRIBUTE)));

/** The capped target of a test of a skill (helpers/skills.mjs): its ESL + modifier + the roll modifiers of effects. */
export const skillTarget = (actor, skill, modifier = 0) =>
  capTarget(skill.system.esl + modifier + actorRollBonus(actor, skillRoll(...itemNames(skill))));

/** The capped target of a Shock Roll at Condition `pct` %, with the roll modifiers of effects: the Shock button rolls it and a new wound's request card tells it, so both use this. */
export const shockRollTarget = (actor, pct) => capTarget(shockTarget(pct) + actorRollBonus(actor, ["shock"]));

/** The actor a macro acts for: the first controlled token's actor, else the user's assigned character (undefined when there is neither). */
export const controlledActor = () => canvas.tokens?.controlled?.[0]?.actor ?? game.user.character;

/**
 * Add Fatigue to an actor's STORED value. Never add onto the prepared
 * `system.resources.fatigue`: Active Effects (hangover, disease, poison, a
 * stimulant's override 0) already sit in it, and writing it back would bake the
 * effect into the base permanently. Works for unlinked token actors too.
 */
export function addFatigue(actor, amount) {
  if (!actor || !amount) return;
  const base = actor._source?.system?.resources?.fatigue ?? 0;
  return actor.update({ "system.resources.fatigue": Math.max(0, base + amount) });
}
