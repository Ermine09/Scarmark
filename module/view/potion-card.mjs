/**
 * The one chat card of a potion use (helpers/potion.mjs): who used what on what, the fight over it, what took hold, the toxicity, the person note, then the tests of a swallowed poison. Pure: `format` is the localize call (game.i18n.format); the lines are plain text, the caller escapes them.
 */

/** The lead line of each target; a creature has its own for the user's own character. The keys are written out whole, so the lang check finds them. */
const LEADS = { self: "SCARMARK.Potion.card.self", creature: "SCARMARK.Potion.card.other", weapon: "SCARMARK.Potion.card.weapon", armor: "SCARMARK.Potion.card.armor", wound: "SCARMARK.Potion.card.wound" };

/**
 * The lines of the card, in order.
 *
 * @param {(key: string, data?: object) => string} format
 * @param {object} use
 * @param {string} use.actor the one who uses it
 * @param {string} use.item the potion
 * @param {string} use.target "creature", "weapon", "armor" or "wound"
 * @param {string|null} use.on the name of the creature or item it went on; null for the user's own character
 * @param {"won"|"lost"|null} [use.fight] the fight over a potion poured into another creature: the giver won or lost (spilled)
 * @param {boolean} [use.repeat] a repeat dose: only the toxicity took hold
 * @param {{name: string, changes?: string, text?: string, immediate?: boolean, length?: string, delay?: string}[]} [use.effects] the lines that took hold: what each changes (or, with no change, what its description says it does), and how long it lasts, or that it acted at once, or when it starts
 * @param {{value: number, on: string, skill: string}|null} [use.toxicity] the toxicity put on now (its value, who has it, the skill it weighs on)
 * @param {number} [use.coat] a blade poison: the toxicity it keeps for the one the blade wounds
 * @param {string} [use.note] the potion's note for a person
 * @returns {string[]}
 */
export function potionCardLines(format, { actor, item, target, on, fight = null, repeat = false, effects = [], toxicity = null, coat = 0, note = "" }) {
  const lead = on === null && target === "creature" ? LEADS.self : LEADS[target] ?? LEADS.creature;
  const lines = [format(lead, { actor, item, target: on ?? "" })];
  if (fight) lines.push(format(fight === "won" ? "SCARMARK.Potion.card.fightWon" : "SCARMARK.Potion.card.fightLost", { actor, target: on ?? "" }));
  if (fight === "lost") return lines;
  if (repeat) lines.push(format(toxicity ? "SCARMARK.Potion.card.repeat" : "SCARMARK.Potion.card.repeatNothing", { target: on ?? actor }));
  // A blade says what it carries now; the names of its lines ("nese jed: ...") say nothing more.
  if (target === "weapon" && !repeat) lines.push(format(coat > 0 ? "SCARMARK.Potion.card.coatToxic" : "SCARMARK.Potion.card.coat", { value: coat }));
  if (!repeat && target !== "weapon") lines.push(...effects.map(effect => effectLine(format, effect)));
  if (toxicity?.value > 0) lines.push(format("SCARMARK.Potion.card.toxicity", { target: toxicity.on, value: toxicity.value, skill: toxicity.skill }));
  if (note) lines.push(note);
  return lines;
}

/** One line that took hold: "Nesmrtelník: Injury -3; 30 min.", or for a line the GM plays out "Vetměkuk: Night vision (6 m); 1 h." */
function effectLine(format, { name, changes = "", text = "", immediate = false, length = "", delay = "" }) {
  const when = immediate ? format("SCARMARK.Potion.card.now") : delay ? format("SCARMARK.Potion.card.startsIn", { length: delay }) : length;
  const details = [changes || text, when].filter(Boolean).join("; ");
  return details ? format("SCARMARK.Potion.card.effect", { name, details }) : format("SCARMARK.Potion.card.effectPlain", { name });
}

/**
 * The question above the button of one test of a dose: who rolls what, against a poison or against the toxicity of a potion.
 *
 * @param {(key: string, data?: object) => string} format
 * @param {{target: string, test: string, name: string, potion?: boolean}} test `potion`: the test against the toxicity of a potion that is not a poison
 */
export function doseTestPrompt(format, { target, test, name, potion = false }) {
  return format(potion ? "SCARMARK.Potion.card.toxicityTest" : "SCARMARK.Potion.card.poisonTest", { target, test, poison: name });
}
