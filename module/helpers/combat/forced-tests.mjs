/** Tests forced by wounds: Stun Test, Fumble and Stumble (the rolls, their cards and the statuses they apply). */

import { outcomeLabel, testCard, cardLine, cardSep, speak } from "../chat.mjs";
import { capTarget, isFailure, actorRollBonus, attributeRoll, stunHeadBonus, attributeStateMod, isFemale } from "../../rules/index.mjs";
import { L, signed } from "./util.mjs";
import { coveringArmor } from "./armor.mjs";
import { promptModifier } from "../modifier-prompt.mjs";
import { rollD100 } from "../dice/shared.mjs";
import { FUMBLE_STUMBLE_MULTIPLIER, STUN_TARGET, STUNNED_DURATION, NO_STUMBLE_STATUS } from "../../config/index.mjs";
import { statusName } from "../statuses.mjs";

/**
 * Apply a status effect with a duration (the status itself carries none). If the
 * status is already active it is left as it is.
 * @param {Actor}  actor
 * @param {string} statusId
 * @param {object} duration  ActiveEffect duration, e.g. STUNNED_DURATION from config/wounds.mjs.
 */
async function applyTimedStatus(actor, statusId, duration) {
  const had = actor.effects.some(e => (e.statuses.size === 1) && e.statuses.has(statusId));
  const effect = await actor.toggleStatusEffect(statusId, { active: true });
  if (!had && effect?.update) await effect.update({ duration });
}

/** Ask for the Stun Test's situational modifier; null when the dialog was closed. */
const askStunModifier = (victim) => promptModifier({
  title: `${victim.name} - ${L("stunTest")}`,
  okLabel: game.i18n.localize("SCARMARK.Roll"),
  step: 5
});

/**
 * Apply what a Stun Test result does: a failure stuns for one round, a critical failure knocks the victim out.
 * @returns {Promise<string>} the card line saying what was applied (HTML; "" when the result applies nothing)
 */
async function applyStunResult(victim, level) {
  try {
    if (level === "mf") {
      await applyTimedStatus(victim, "stun", STUNNED_DURATION);
      return game.i18n.format("SCARMARK.CombatAuto.stun.applied", { status: game.i18n.localize("SCARMARK.Status.stunned") });
    }
    if (level === "cf") {
      await victim.toggleStatusEffect("unconscious", { active: true });
      return game.i18n.format("SCARMARK.CombatAuto.stun.applied", { status: game.i18n.localize("SCARMARK.CombatAuto.stun.unconscious") });
    }
  }
  catch (err) {
    console.warn("Scarmark | could not apply the Stun Test status", err);
    return `<i>${game.i18n.localize("SCARMARK.CombatAuto.stun.notApplied")}</i>`;
  }
  return "";
}

/** The Stun Test card: cause, target with its parts, roll, outcome and what was applied. */
function stunCard({ victim, cause, target, bonus, modifier, roll, level, note, applied }) {
  const sum = [`${STUN_TARGET}`];
  if (bonus) sum.push(`+ ${bonus} ${game.i18n.localize("SCARMARK.CombatAuto.stun.protection")}`);
  if (modifier) sum.push(signed(modifier, " "));
  const causeLabel = game.i18n.localize(cause === "electric" ? "SCARMARK.CombatAuto.stun.electric" : "SCARMARK.CombatAuto.stun.blow");
  return testCard({
    title: `${victim.name} - ${L("stunTest")}`,
    target: `${target}${sum.length > 1 ? ` (${sum.join(" ")})` : ""}`,
    roll: roll.total,
    level,
    note,
    before: cardLine(causeLabel),
    after: `${cardSep}${cardLine(game.i18n.localize(`SCARMARK.CombatAuto.stun.${level}${isFemale(victim) && (level === "ms" || level === "mf") ? "F" : ""}`))}${applied ? cardLine(applied) : ""}`
  });
}

/**
 * Stun Test. Offered on the card of a Heavy or Severe wound to the Head
 * and rolled by the victim's owner, or from the Stun Test macro (also for an electric
 * shock). d100 against 50 plus the head protection (only for a blow to the head:
 * stunHeadBonus of the worn armor covering the Head, a rigid helm +20, other armor +10) plus a
 * situational modifier (asked in a dialog when not given).
 *   CS  you saw stars: next round you act first (by hand)
 *   S   you withstood it
 *   F   Stunned for one round (defense -30; you lose the action, by hand)
 *   CF  Unconscious
 * @param {Actor}  victim
 * @param {object} [o]
 * @param {"blow"|"electric"} [o.cause="blow"]
 * @param {number} [o.modifier]  Situational modifier; asked in a dialog when omitted.
 */
export async function rollStunTest(victim, { cause = "blow", modifier } = {}) {
  if (!victim) return;
  if (modifier === undefined) {
    modifier = await askStunModifier(victim);
    if (modifier === null) return;
  }

  const bonus = (cause === "blow") ? stunHeadBonus(coveringArmor(victim, "head")) : 0;
  const target = capTarget(Math.max(0, STUN_TARGET + bonus + modifier + actorRollBonus(victim, ["stun"])));
  const { roll, level, note } = await rollD100(target, victim, ["stun"]);
  const applied = await applyStunResult(victim, level);

  await speak(victim, stunCard({ victim, cause, target, bonus, modifier, roll, level, note, applied }), { rolls: [roll] });
  return true;
}

/**
 * Forced Fumble / Stumble test, auto-offered by a triggering wound (see
 * postStrike) and rolled by the victim's owner from the strike card:
 *  - Fumble  = DEX x5. On F/CF the weapon may be dropped (left to player + GM,
 *              per the rules, so no status is applied automatically).
 *  - Stumble = AGL x5. On F/CF the victim is knocked down -> Prone status. A victim that is Prone already makes no test.
 */
export async function rollFumbleStumble(victim, kind) {
  if (!victim) return;
  if (kind === "stumble" && victim.statuses?.has(NO_STUMBLE_STATUS)) {
    ui.notifications.info(game.i18n.format("SCARMARK.CombatAuto.noStumble", { actor: victim.name, status: statusName(NO_STUMBLE_STATUS) }));
    return;
  }
  const attrKey = kind === "fumble" ? "dex" : "agl";
  const scopes = [kind, ...attributeRoll(attrKey)];
  const target = capTarget((victim.system.attributes?.[attrKey]?.effective ?? 0) * FUMBLE_STUMBLE_MULTIPLIER + actorRollBonus(victim, scopes) + attributeStateMod(victim.statuses, attrKey));
  const { roll, level, note } = await rollD100(target, victim, scopes);
  const failed = isFailure(level);

  const resultKey = kind === "fumble"
    ? (failed ? "fumbleDropped" : "fumbleHeld")
    : (failed ? "stumbleFell" : "stumbleStayed");

  await speak(victim, testCard({
    title: `${victim.name} - ${L(kind === "fumble" ? "fumbleTest" : "stumbleTest")}`,
    target,
    roll: roll.total,
    level,
    label: `${outcomeLabel(level)} &middot; ${L(resultKey)}`,
    note
  }), { rolls: [roll] });

  // Stumble knock-down: apply Prone (the clicker owns the victim, so this is
  // permitted; unlinked token actors resolve through their own synthetic actor).
  if (kind === "stumble" && failed) {
    try { await victim.toggleStatusEffect("prone", { active: true }); }
    catch (err) { console.warn("Scarmark | could not apply Prone after Stumble", err); }
  }
  return true;
}
