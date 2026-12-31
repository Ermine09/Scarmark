/** The "roll test" actions: a d100 against a skill or an attribute of the character, rolled with the Foundry dice and put in the card of the item. */
import { skillLabel } from "../skills.mjs";
import { ATTRIBUTES, ATTRIBUTE_TEST_MULTIPLIER } from "../../config/index.mjs";
import { parseActionTest, attributeRoll, skillRoll, itemNames } from "../../rules/index.mjs";
import { warn } from "../notify.mjs";
import { rollD100, rollD100Test, testTitle, skillTestTitle, attributeTarget, skillTarget } from "../dice/shared.mjs";
import { findSkillByName } from "../skills.mjs";
import { testBlock } from "../chat.mjs";
import { addBlock, DONE, REFUSED } from "./shared.mjs";

/**
 * The test an action asks of a character: a d100 against the ESL of the test's skill of the character (found by name), or against its effective attribute times the test multiplier, with `modifier` added (a trap's modifier); `multiplier` is what the attribute (by default x5) or the skill's ESL (by default x1) is multiplied by, and `floor` the lowest target (a trap sets both, rules/trap-actors.mjs tierRoll). `value` is a roll-down value ("skill:<name>" or "attribute:<key>").
 *
 * @returns {{title: string, target: number, scopes: string[]}|null} the title of the roll (HTML-safe), its target and its scopes (rules/roll-mods.mjs), or null when the character cannot take the test (reported to the user)
 */
function testTarget(actor, value, modifier = 0, multiplier, floor) {
  const atLeast = (target) => (floor === undefined ? target : Math.max(floor, target));
  const test = parseActionTest(value);
  if (!test) return null;
  if (test.type === "attribute") {
    const attribute = actor.system.attributes?.[test.name];
    if (!attribute) {
      warn("SCARMARK.Action.noAttribute", { actor: actor.name, attribute: test.name });
      return null;
    }
    return { title: testTitle(game.i18n.localize(ATTRIBUTES[test.name]?.label ?? test.name)), target: atLeast(attributeTarget(actor, test.name, multiplier ?? ATTRIBUTE_TEST_MULTIPLIER, modifier)), scopes: attributeRoll(test.name) };
  }
  const skill = findSkillByName(actor, test.name);
  if (!skill) {
    warn("SCARMARK.Action.noSkill", { actor: actor.name, skill: skillLabel(test.name) });
    return null;
  }
  return { title: skillTestTitle(skill.name), target: atLeast(skillTarget(actor, skill, modifier + Math.round(skill.system.esl * ((multiplier ?? 1) - 1)))), scopes: skillRoll(...itemNames(skill)) };
}

/** Roll a test for the actor now, with a bonus or penalty to its target, and post its own roll card (the poison on a blade, a trap: the test that avoids it and the disarm attempt). Returns { roll, level }, or null when the actor cannot take the test. */
export async function rollActionTest(actor, value, modifier = 0, multiplier, floor) {
  const test = testTarget(actor, value, modifier, multiplier, floor);
  return test ? rollD100Test(actor, test.title, test.target, test.scopes) : null;
}

/** Roll a test for `actor` into the run: its dice, and its block (the target, the roll, the outcome) in the card. Returns the outcome level. */
async function rollInto(run, test, actor) {
  const { roll, level, note } = await rollD100(test.target, actor, test.scopes);
  run.rolls.push(roll);
  addBlock(run, testBlock({ title: test.title, target: test.target, roll: roll.total, level, note }));
  return level;
}

/** One test action: a d100 for the character with the Foundry dice. The roll goes into the run: its block (the target, the roll, the outcome), its dice and its outcome level, which the actions that wait for it pick up (helpers/actions/pipeline.mjs). A character without the skill gets a warning and no roll. */
export async function testAction({ run }, action, actor) {
  const test = testTarget(actor, action.test);
  if (!test) return REFUSED;   // testTarget has told the user why
  run.levels.set(action, await rollInto(run, test, actor));
  return DONE;
}

/** Roll a test into a run that is not the actions of an item (a trap's notice and avoid tests): its block and dice go into the card of the run, and an entry of the trace gives the tooltip its row. Returns the outcome level, or null when the character cannot take the test (reported to the user). */
export async function rollTestInto(run, value, modifier = 0, multiplier, floor) {
  const test = testTarget(run.actor, value, modifier, multiplier, floor);
  if (!test) return null;
  const level = await rollInto(run, test, run.actor);
  run.trace.push({ type: "action", name: test.title, kind: "test", status: DONE, level, depth: run.depth });
  return level;
}
