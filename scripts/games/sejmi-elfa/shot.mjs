/**
 * Sejmi elfa: one shot. Rolls the skill and works out where the shot lands and what it hit (`takeShot`); the shots of a player are posted to the chat in one card (`postShots`). Used by the game played alone (game.mjs) and by the challenge game (scripts/games/sejmi-elfa.js, which runs it on the challenger's client so no player can report a roll of their own).
 *
 * Needs Foundry (not tested outside it); the calculations are in rules.mjs and the numbers in config.mjs.
 */
import { IMAGE, SKILLS, FUMBLE_TEXTS, TEXTS } from "./config.mjs";
import { shotRing, focus, landingPoint, partHit, shotPoints } from "./rules.mjs";
import { sampleMasks } from "./pictures.mjs";
import { rollD100, skillTarget } from "../../../module/helpers/dice/shared.mjs";
import { testBlock, cardBlock, cardHtml, cardLine, cardSep, speak } from "../../../module/helpers/chat.mjs";
import { skillName, findSkillByName } from "../../../module/helpers/skills.mjs";
import { skillRoll, itemNames } from "../../../module/rules/index.mjs";
import { esc } from "../../../module/helpers/escape.mjs";

/** Replace the {names} of a text with values. */
export const fill = (text, data) => text.replace(/\{(\w+)\}/g, (_, key) => data[key]);

/** The skills of the game the actor has: [{ key, name }]. */
export const skillsOf = (actor) => SKILLS.filter(key => findSkillByName(actor, key)).map(key => ({ key, name: skillName(key) }));

/**
 * Take a shot: roll the skill against the aim point and work out where it lands.
 * @param {{actor: Actor, key: string, aim: {x: number, y: number}}} shot the skill (a key of SKILLS) and where the player aims, in pixels of the image
 * @returns {Promise<{key: string, target: number, roll: Roll, level: string, note: string, landing: {x: number, y: number}, ring: {inner: number, outer: number}, points: number, label: string, text: string, result: string}|null>} the roll and where it landed and what it was worth: `text` for the player's window, `result` the line of the chat card; null when the actor has no such skill
 */
export async function takeShot({ actor, key, aim }) {
  const skill = findSkillByName(actor, key);
  if (!skill) return null;
  const target = skillTarget(actor, skill, 0);
  const { roll, level, note } = await rollD100(target, actor, skillRoll(...itemNames(skill)));
  const ring = shotRing(level, target);
  const landing = landingPoint(aim, ring, level === "cf" ? 1 : focus(target), CONFIG.Dice.randomUniform(), CONFIG.Dice.randomUniform(), IMAGE);
  const part = partHit(await sampleMasks(landing));
  const points = shotPoints(level, part);
  const fumbles = FUMBLE_TEXTS[key];
  const text = level === "cf" ? fumbles[Math.floor(CONFIG.Dice.randomUniform() * fumbles.length)]
    : part.key === "miss" ? TEXTS.miss : fill(TEXTS.hit, { part: part.label, points });
  const distance = Math.round(Math.hypot(landing.x - aim.x, landing.y - aim.y));
  const result = level === "cf" ? text : fill(TEXTS.chatResult, { part: part.label, points, distance });
  return { key, target, roll, level, note, landing, ring, points, label: level === "cf" ? "" : part.label, text, result };
}

/**
 * Post the shots of a player in one chat card: a block for each (the skill, the target and the roll, what it hit), or a line for a shot that was not taken. The dice are shown with the card.
 * @param {{actor: Actor|null, who: string}} shooter the character (nobody speaks without one: `who` is then the name on the card)
 * @param {{number: number, shot: object|null}[]} shots `shot` as takeShot returns it, or null for a shot that was not taken
 */
export function postShots({ actor, who }, shots) {
  const blocks = shots.map(({ number, shot }) => shot
    ? testBlock({ title: fill(TEXTS.chatShot, { n: number, skill: skillName(shot.key) }), target: shot.target, roll: shot.roll.total, level: shot.level, note: shot.note, after: cardLine(esc(shot.result)) })
    : cardBlock(fill(TEXTS.chatSkippedTitle, { n: number }), cardLine(esc(fill(TEXTS.chatSkipped, { n: number })))));
  const content = cardHtml({ cls: "test-card", title: esc(`${TEXTS.chatTitle}: ${who}`), body: blocks.join(cardSep) });
  return speak(actor, content, { rolls: shots.flatMap(({ shot }) => shot ? [shot.roll] : []), alias: who });
}
