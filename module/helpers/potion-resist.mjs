/** A potion poured into another creature (docs/POTIONS.md "Pouring a potion into another creature"): the player of that creature is asked whether to fight it; a fight is an opposed Unarmed Combat roll in which each side rolls on its own client with its own modifier dialog, judged by the rule of every attack, and a giver who loses spills the dose. Nobody is asked when the creature cannot resist (unconscious, asleep, dead). */
import { QUERIES } from "../constants.mjs";
import { POTION_RESIST_TEST } from "../config/index.mjs";
import { canResistPotion, resistWinner } from "../rules/index.mjs";
import { askYesNo } from "./confirm.mjs";
import { promptModifier } from "./modifier-prompt.mjs";
import { rollActionTest } from "./item-actions.mjs";
import { localize as t } from "./i18n.mjs";


/** How long the other player has to answer and roll: the dialog, then the modifier dialog (ms). */
const ANSWER_TIMEOUT = 180000;

/** The user who answers for a creature: an online player who owns it, else the active GM (null when nobody is there). */
function responderFor(creature) {
  const owner = game.users.find(user => user.active && !user.isGM && creature.testUserPermission(user, "OWNER"));
  return owner ?? game.users.activeGM ?? null;
}

/**
 * One side of the fight, on the client of the one who owns the creature: the modifier dialog, then the roll with its card.
 *
 * @returns {Promise<{cancelled: true}|{cancelled: false, roll: {level: string}|null}>} cancelled when the dialog was closed; `roll` null when the creature has no such skill
 */
async function fightRoll(creature) {
  const modifier = await promptModifier({ title: `${creature.name} - ${t("SCARMARK.Potion.resistRollTitle")}`, okLabel: t("SCARMARK.Roll"), step: 5 });
  if (modifier === null) return { cancelled: true };
  const result = await rollActionTest(creature, POTION_RESIST_TEST, modifier);
  return { cancelled: false, roll: result ? { level: result.level } : null };
}

/**
 * The handler of the query, on the client of the creature's player: the question, and when they fight it their own roll. Closing the modifier dialog counts as not fighting.
 *
 * @returns {Promise<{fights: boolean, roll?: {level: string}|null}>}
 */
async function handlePotionResist({ giver, victim } = {}) {
  if (!(await askYesNo({ title: t("SCARMARK.Potion.resistTitle"), text: t("SCARMARK.Potion.resistAsk", { giver }) }))) return { fights: false };
  const creature = await fromUuid(victim);
  if (creature?.documentName !== "Actor") return { fights: false };
  const fight = await fightRoll(creature);
  return fight.cancelled ? { fights: false } : { fights: true, roll: fight.roll };
}

/** Register the query (called by registerScarmarkQueries). */
export function registerPotionQueries() {
  CONFIG.queries[QUERIES.potionResist] = handlePotionResist;
}

/** Ask the one who answers for `holder`; the answer, or no fight when they do not answer. */
async function askAbout(responder, giver, holder) {
  const payload = { giver: giver.name, victim: holder.uuid };
  try {
    return await (responder.id === game.user.id ? handlePotionResist(payload) : responder.query(QUERIES.potionResist, payload, { timeout: ANSWER_TIMEOUT }));
  } catch (error) {
    console.warn("Scarmark | the answer about resisting a potion did not come", error);
    return { fights: false };
  }
}

/**
 * Whether the potion may be poured into `holder`.
 *   "pour"    nobody fights it (they cannot resist, nobody is there to ask, or they said no)
 *   "won"     they fought and the giver won: the potion goes in
 *   "spilled" they fought and the giver lost: the caller spends the dose and applies nothing
 *   "abort"   the giver closed their own roll dialog: nothing is spent
 *
 * @param {Actor} giver the one pouring
 * @param {Actor} holder the one it is poured into
 * @returns {Promise<"pour"|"won"|"spilled"|"abort">} the potion card (helpers/potion.mjs) says how the fight went
 */
export async function mayPourPotion(giver, holder) {
  if (!canResistPotion(holder.statuses)) return "pour";
  const responder = responderFor(holder);
  // Asked even when the same user plays both sides (a GM with an NPC, a player with two characters): askAbout then asks on this client.
  if (!responder) return "pour";
  const answer = await askAbout(responder, giver, holder);
  if (!answer?.fights) return "pour";
  const mine = await fightRoll(giver);
  if (mine.cancelled) return "abort";
  return resistWinner(mine.roll, answer.roll ?? null) === "giver" ? "won" : "spilled";
}
