/** Strike to wound: the hit location roll, armor, Wound Level and the strike card, plus the Injury Roll for damage that does not come from combat. */

import { fieldNumber, fieldValue } from "../form-fields.mjs";
import { addFatigue } from "../dice/shared.mjs";
import { FLAGS } from "../../constants.mjs";
import { coveringArmor, armorProtection } from "./armor.mjs";
import { L, DialogV2, locationName, warnCombat, signed } from "./util.mjs";
import { updateCombatItem } from "./gm-update.mjs";
import { cardButton } from "./card-buttons.mjs";
import { speak, cardHtml, cardLine, actorName } from "../chat.mjs";
import { onHitButtons } from "./poison.mjs";
import { runActions } from "../item-actions.mjs";
import { aimFilter, aspectOptions } from "./dialogs.mjs";
import { causedByNote } from "./wounds.mjs";
import { esc } from "../escape.mjs";
import { woundLine as woundLineOf } from "../../view/action-card.mjs";
import { aimKey, injuryLevelFor, armorAfterPiercing, durabilityAt, wornAt, wearTargets, catchPlan, locationSide, locationKey, injuryFor, vitalWoundFor, strikeLocationIndex, fumbleStumbleKind, impactBonusFor, mayHoldArrowhead, vitalStateKey, isFemale } from "../../rules/index.mjs";
import {
  ACTION_TRIGGER_HIT, AIM, AMPUTATION_WOUND_LEVEL, BEHEADING_LOCATIONS, ARMOR_CATCH_FATIGUE, ARMOR_CATCH_WOUND, DEFAULT_AIM_ZONE, DAMAGE_ASPECTS, STUN_WOUND_LEVELS
} from "../../config/index.mjs";

/**
 * Pick a struck Armor Location, weighted by its aim value in the given zone
 * ("high"/"medium"/"low"; combat strikes use "medium", the Injury roll lets the
 * GM pick High/Mid/Low). `filter` narrows the candidate set (e.g. the arm chain).
 * The weighting is rules/strike-helpers.mjs; only the random number is drawn here.
 */
function rollStrikeLocation(target, filter = null, zone = DEFAULT_AIM_ZONE) {
  let locs = target.items.filter(i => i.type === "armorLocation");
  if (filter) {
    const narrowed = locs.filter(filter);
    if (narrowed.length) locs = narrowed; // keep the full set if nothing matches
  }
  if (!locs.length) return null;
  return locs[strikeLocationIndex(locs.map(l => ({ type: l.system.locationType, aim: l.system.aim })), zone, Math.random)];
}

/**
 * Armor wear (Scarmark DUR). **Every strike** to a covered location wears the
 * armor there: the outermost covering piece with durability >= 1 at that location
 * loses 1 THERE (0 = destroyed there, it stops protecting that location and no
 * other); an outer piece takes the armor under it along (rules/armor-layers.mjs
 * wearTargets). Permanent and destroyed pieces never wear. Returns a card line per
 * worn piece joined, or "" when nothing is at risk / the wear couldn't be applied.
 * Another side's armor is worn via the GM.
 */
async function wearArmor(victim, locType, side = "", locName = "", aspect = "") {
  if (!victim) return "";
  const targets = wearTargets(coveringArmor(victim, locType, side), locType, side, aspect);
  if (!targets.length) return "";                        // bare / permanent / all destroyed here
  const lines = [];
  for (const piece of targets) {
    const before = durabilityAt(piece.system, locType, side);
    const after = before - 1;
    if (!(await updateCombatItem(piece, { "system.coverage": wornAt(piece.system.coverage, locType, side) }))) continue;
    const key = after <= 0 ? "armorDestroyed" : "armorWorn";
    lines.push(game.i18n.format(`SCARMARK.CombatAuto.${key}`, { name: esc(piece.name), location: esc(locName), from: before, to: after }));
  }
  return lines.join("<br>");
}

/** Whether the victim may take this blow on their armor: not in a grapple or prone, and only once between two of their turns. */
const canCatch = (victim) => !victim.statuses?.has("grappled") && !victim.statuses?.has("prone") && !victim.getFlag(FLAGS.scope, FLAGS.armorCatch);

/** The button that takes the wound on the armor ("" when it cannot be caught); it carries what the armor had before this blow, so that the usual wear does not add to the catch. */
function catchButton(victim, location, woundData) {
  if (!woundData || !canCatch(victim)) return "";
  const locType = location.system.locationType;
  const side = locationSide(location);
  const plan = catchPlan(coveringArmor(victim, locType, side), locType, side, woundData.woundLevel);
  if (!plan) return "";
  return cardButton("catchBlow", { victim: victim.uuid, location: location.id, pieces: plan.map(({ piece, after }) => ({ id: piece.id, after })) }, L("catchBlow"));
}

/**
 * The defender takes a wound on the armor instead (the button of a strike card): the armor of the location is left as the catch plan says, the defender gains Fatigue, and the new card offers the light wound that is left of the blow.
 *
 * @param {{victim: string, location: string, pieces: {id: string, after: number}[]}} data
 * @param {Actor} victim
 * @returns {Promise<boolean>} whether the blow was caught
 */
export async function catchBlow(data, victim) {
  const location = victim.items.get(data.location);
  if (!location || !canCatch(victim)) {
    warnCombat("cannotCatch");
    return false;
  }
  const locType = location.system.locationType;
  const side = locationSide(location);
  const locName = locationName(location, locType);
  const lines = [];
  for (const { id, after } of data.pieces) {
    const piece = victim.items.get(id);
    if (!piece) continue;
    let coverage = piece.system.coverage;
    for (let left = durabilityAt(piece.system, locType, side); left > after; left--) coverage = wornAt(coverage, locType, side);
    if (!(await updateCombatItem(piece, { "system.coverage": coverage }))) continue;
    lines.push(game.i18n.format(`SCARMARK.CombatAuto.${after <= 0 ? "armorDestroyed" : "catchLeft"}`, { name: esc(piece.name), location: esc(locName), to: after, from: after }));
  }
  await addFatigue(victim, ARMOR_CATCH_FATIGUE);
  if (game.combat?.started) await victim.setFlag(FLAGS.scope, FLAGS.armorCatch, true);

  const { aspect, level } = ARMOR_CATCH_WOUND;
  const woundData = woundDataOf({
    victim, locType, side, aspect, woundLevel: level, heavyBleeding: false, vital: "", severed: false, notes: "",
    name: woundNameOf(aspect, level, locName, injuryFor(aspect, level).name)
  });
  const body = cardLine(`<b>${esc(woundData.name)}</b> &middot; ${game.i18n.localize("SCARMARK.Combat.wl")} ${level}`)
    + lines.map(line => cardLine(line, "armor-wear")).join("")
    + cardLine(`<i>${L("catchReplaces")}</i>`);
  await speak(victim, cardHtml({ cls: "strike-card", title: `${L("catchBlow")}: ${actorName(victim.name)}`, body, buttons: strikeButtons({ victim, locType, woundData, finalWL: level }) }));
  return true;
}

/** The payload of the Add Wound button of a strike card (what addWound makes an Injury item of): who, the name, level, place (`bodyPart` and `side`) and kind of the wound. */
const woundDataOf = ({ victim, locType, side, aspect, name, woundLevel, heavyBleeding, vital, notes, severed }) => ({
  target: victim.uuid, name, woundLevel, heavyBleeding, vital, notes, aspect, bodyPart: locationKey(locType), side, severed
});

/** A text of a new wound in the language of who strikes (it is stored on the injury); the English `fallback` when there is no such text. */
const woundText = (key, fallback, data) => (game.i18n.has?.(key) ? game.i18n.format(key, data) : fallback);

/** The name of a new wound: its place and the injury of its aspect and level ("Levé rameno Sečná rána"); `fallback` is the English injury name of the catalog. The one naming of a strike's wound and of a wound caught on armor. */
function woundNameOf(aspect, level, locName, fallback) {
  const wound = woundText(`SCARMARK.InjuryName.${aspect}.${level}`, fallback);
  return woundText("SCARMARK.InjuryNote.name", `${locName} ${wound}`, { location: locName, wound });
}

/**
 * What a strike does to the victim at the struck location: the wound to add (null when armor stopped it), its card line and its final Wound Level.
 * An amputation (a location with the amputate risk, an amputating wound type) becomes "Severed <location>" (SCARMARK.InjuryNote.severed) at AMPUTATION_WOUND_LEVEL, a severed neck kills at once; a Dire or Devastating wound to a vital location sets out / dying at once.
 *
 * @returns {{woundData: object|null, woundLine: string, finalWL: number}} woundData is the payload of the Add Wound button
 */
function describeWound({ victim, aspect, effImpact, location, missile = false, by = "" }) {
  const locType = location.system.locationType;
  const woundLevel = injuryLevelFor(location.system.injury, effImpact);
  if (woundLevel <= 0) return { woundData: null, woundLine: `<i>${L("armorStopped")}</i>`, finalWL: 0 };

  // Use the struck item's own name (e.g. "Left Shoulder") so sides show up.
  const locName = locationName(location, locType);
  const entry = injuryFor(aspect, woundLevel) ?? { name: "", heavyBleeding: false, amputation: false };
  const amputates = entry.amputation && location.system.risk?.amputate;
  const injName = amputates
    ? woundText("SCARMARK.InjuryNote.severed", `Severed ${locName}`, { location: locName })
    : woundNameOf(aspect, woundLevel, locName, entry.name);
  const finalWL = amputates ? AMPUTATION_WOUND_LEVEL : woundLevel;
  const vital = amputates && BEHEADING_LOCATIONS.includes(locationKey(locType)) ? "dead" : vitalWoundFor(locType, finalWL);
  const woundData = woundDataOf({
    victim, locType, side: locationSide(location), aspect, name: injName, woundLevel: finalWL, vital,
    heavyBleeding: entry.heavyBleeding || amputates,
    notes: [causedByNote(by), amputates ? woundText("SCARMARK.InjuryNote.amputation", "Amputation") : ""].filter(Boolean).join(" - "),
    severed: Boolean(amputates)
  });
  // A missile may leave its head in the wound: the note says to check, the GM ticks the box of the wound.
  if (missile && mayHoldArrowhead(aspect, finalWL)) woundData.notes = [woundData.notes, woundText("SCARMARK.InjuryNote.arrowhead", "Check whether the arrowhead stayed in the wound.")].filter(Boolean).join(" - ");
  // The name of an edged, piercing or fire wound says its severity; a blunt wound and a severed limb do not.
  let line = woundLineOf(woundData, key => game.i18n.localize(key), { severityInName: !amputates && aspect !== "blunt", esc });
  if (vital) line += cardLine(`<b>${game.i18n.localize(vitalStateKey(vital, isFemale(victim)))}</b>`, "broken");
  return { woundData, woundLine: line, finalWL };
}

/** The buttons of a strike card: Add Wound, and the forced Fumble/Stumble or Stun test the wound calls for ("" when there are none). */
function strikeButtons({ victim, locType, woundData, finalWL }) {
  let buttons = "";
  if (woundData) buttons += cardButton("addWound", woundData, L("addWound"));
  // A WOUND (not an armour-stopped hit) to the weapon hand / arm or to a leg forces the
  // victim to test: Fumble (Hand, any wound; Arm, from Moderate) or Stumble (Thigh, Shin).
  const testKind = finalWL > 0 ? fumbleStumbleKind(locType, finalWL) : null;
  if (testKind) {
    const testData = { victim: victim.uuid, kind: testKind };
    buttons += cardButton("fumbleStumble", testData, L(testKind === "fumble" ? "fumbleTest" : "stumbleTest"));
  }
  // A Moderate or Severe wound to the Head (STUN_WOUND_LEVELS) calls for a Stun Test (Dire and
  // Devastating already knock the victim out).
  if ((locationKey(locType) === "head") && STUN_WOUND_LEVELS.includes(finalWL)) {
    buttons += cardButton("stun", { victim: victim.uuid }, L("stunTest"));
  }
  return buttons;
}

/**
 * Turn an already-computed effective impact at a struck location into a wound
 * plus the strike card (Add Wound, and any forced Fumble/Stumble test). Shared
 * by postStrike (weapon/missile) and rollInjury (traps / additional damage).
 *
 * @param {object} o
 * @param {Actor}  o.speaker    Actor the card is spoken by.
 * @param {Actor}  o.victim     Actor that takes the wound (Add Wound / test target).
 * @param {string} o.title      Card title line.
 * @param {string} o.aspect     Damage aspect key.
 * @param {number} o.effImpact  Final impact after armor (>= 0).
 * @param {Item}   o.location   The struck armorLocation item.
 * @param {Item|null} [o.weapon] The weapon or missile that struck; its on-hit effects (a poisoned blade) add their buttons when the wound got through the armor.
 * @param {string} o.detail     Pre-formatted "math" line.
 * @param {Roll[]} [o.rolls]    Rolls to attach to the message.
 */
async function resolveWound({ speaker, victim, title, aspect, effImpact, location, detail, rolls = [], weapon = null, missile = false, critical = false }) {
  const locType = location.system.locationType;
  const { woundData, woundLine, finalWL } = describeWound({ victim, aspect, effImpact, location, missile, by: speaker?.name ?? "" });

  // Asked before the wear: the catch works from what the armor had when the blow came. Not against a shot, nor a critical success of the attacker.
  const catching = missile || critical ? "" : catchButton(victim, location, woundData);
  // Armor wear: a strike that lands on a covered location wears the armor there, whether or not it wounded.
  const wearLine = await wearArmor(victim, locType, locationSide(location), locationName(location, locType), aspect);

  let buttons = strikeButtons({ victim, locType, woundData, finalWL }) + catching;
  // Only a wound that got through the armor lets the weapon's poison in.
  if (woundData && weapon) {
    buttons += await onHitButtons(weapon, victim);
  }
  const body = cardLine(detail) + cardLine(woundLine) + (wearLine ? cardLine(wearLine, "armor-wear") : "");
  await speak(speaker, cardHtml({ cls: "strike-card", title, body, buttons }), { rolls });
  // After the strike card: what the hit sets off posts cards of its own.
  if (woundData && weapon) await runActions(weapon, ACTION_TRIGGER_HIT, { hit: victim });
}

/** Chat card for a victim that has no armor location items to strike. */
const postNoLocations = (actor) => speak(actor, cardHtml({ body: cardLine(`<i>${L("noLocations")}</i>`) }));

/**
 * A successful hit: roll the location (narrowed by the aim or the called part), the strike dice, subtract the worn armor and resolve the wound (strike card with Add Wound and any forced test).
 *
 * @param {Actor}  attacker
 * @param {Actor}  target
 * @param {string} aspect       Damage aspect key.
 * @param {number} impact       The weapon's or missile's Impact in that aspect.
 * @param {number} strikeDice   d6 to roll (rules/strike.mjs strikeDice).
 * @param {object} [o]
 * @param {Function|null} [o.locationFilter]  Narrows the candidate locations (the clash uses it for the arm chain); overrides the aim filter.
 * @param {boolean} [o.armorPiercing]         Halves Point armor on a piercing strike.
 * @param {string|null} [o.skill]             Combat skill key; Close and Unarmed take the attacker's Impact modifier.
 * @param {string} [o.aim]                    "mid" | "high" | "low" | "disarm".
 * @param {string} [o.part]                   Called part of the aim zone ("general" = none).
 * @param {Item|null} [o.weapon]              The weapon or missile that struck (its on-hit effects fire on a wound).
 * @param {boolean} [o.missile]               A shot or a throw: the wound may hold its head, and it cannot be caught on the armor.
 * @param {boolean} [o.critical]              A critical success of the one who strikes: the wound cannot be caught on the armor.
 */
export async function postStrike(attacker, target, aspect, impact, strikeDice, { locationFilter = null, armorPiercing = false, skill = null, aim = "mid", part = "general", weapon = null, missile = false, critical = false } = {}) {
  const aimDef = AIM[aimKey(aim)];
  const location = rollStrikeLocation(target, locationFilter ?? aimFilter(aim, part), aimDef.zone);
  if (!location) return postNoLocations(target);

  const roll = await new Roll(`${strikeDice}d6`).evaluate();
  const locType = location.system.locationType;
  // Armor Piercing (Bodkin): halve the Point armor on a piercing strike.
  const ap = armorPiercing && aspect === "piercing";
  const side = locationSide(location);
  let armorProt = armorProtection(target, locType, aspect, side);
  if (ap) armorProt = armorAfterPiercing(armorProt);

  // Attacker's Impact modifier (Active Effects: race traits, potions, invocations, magic); Close / Unarmed only (rules/strike-helpers.mjs).
  const impactBonus = impactBonusFor(skill, attacker?.system?.mods?.impact ?? 0);
  const effImpact = Math.max(0, impact + impactBonus + roll.total - armorProt);
  const locName = locationName(location, locType);

  const impStr = impactBonus ? `${impact}${signed(impactBonus)}` : `${impact}`;
  const apNote = ap ? ` (${L("apTag")})` : "";
  const detail = `${game.i18n.localize(DAMAGE_ASPECTS[aspect])} ${impStr} + ${roll.total} (${strikeDice}d6) &minus; ${armorProt}${apNote} = <b>${effImpact}</b> @ ${esc(locName)}`;

  await resolveWound({
    speaker: attacker,
    victim: target,
    title: `${actorName(attacker.name)} &rarr; ${actorName(target.name)}`,
    aspect,
    effImpact,
    location,
    detail,
    rolls: [roll],
    weapon,
    missile,
    critical
  });
}

/**
 * Injury Roll: resolve damage from a NON-combat source (a trap, a fall, extra
 * damage a GM rules) straight into a wound. Ask for Aspect + Total Damage + aim
 * zone (High / Mid / Low), roll a location in that zone, subtract that location's
 * armor for the aspect, then resolve the wound exactly like a strike (Add Wound
 * button, plus any forced Fumble/Stumble). Fired from the Combat tab's Injury.
 */
export async function rollInjury(actor) {
  if (!actor) return;

  const opts = await DialogV2.prompt({
    window: { title: L("injuryTitle") },
    content: `
      <div class="form-group"><label>${L("aspect")}</label><select name="aspect">${aspectOptions("blunt")}</select></div>
      <div class="form-group"><label>${L("injuryTotalDmg")}</label><input type="number" name="total" value="0" min="0" step="1" autofocus /></div>
      <div class="form-group"><label>${L("injuryZone")}</label>
        <select name="zone">
          <option value="high">${L("zoneHigh")}</option>
          <option value="medium" selected>${L("zoneMid")}</option>
          <option value="low">${L("zoneLow")}</option>
        </select></div>`,
    ok: {
      label: L("injuryTitle"),
      callback: (e, b) => ({
        aspect: fieldValue(b.form, "aspect"),
        total: fieldNumber(b.form, "total", 0),
        zone: fieldValue(b.form, "zone")
      })
    },
    rejectClose: false
  });
  if (!opts) return;
  await injuryRoll(actor, opts);
}

/**
 * The Injury roll itself, with what the Injury button asked (rollInjury): a location rolled in the zone, that location's armor for the aspect taken off the damage, and the wound resolved like a strike (the card with Add Wound).
 *
 * @param {Actor} actor who is hurt
 * @param {{aspect: string, total: number, zone: string}} o the damage aspect, the damage before the armor and the zone (high, medium, low)
 */
async function injuryRoll(actor, { aspect, total, zone }) {
  const location = rollStrikeLocation(actor, null, zone);
  if (!location) return postNoLocations(actor);

  const locType = location.system.locationType;
  const armorProt = armorProtection(actor, locType, aspect, locationSide(location));
  const effImpact = Math.max(0, total - armorProt);
  const locName = locationName(location, locType);
  const detail = `${game.i18n.localize(DAMAGE_ASPECTS[aspect])} ${total} &minus; ${armorProt} = <b>${effImpact}</b> @ ${esc(locName)}`;

  await resolveWound({
    speaker: actor,
    victim: actor,
    title: `${L("injuryTitle")} &rarr; ${actorName(actor.name)}`,
    aspect,
    effImpact,
    location,
    detail
  });
}
