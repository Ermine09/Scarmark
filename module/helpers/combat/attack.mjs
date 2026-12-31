/** Attack declaration: the melee and range attack dialogs and the public attack card that offers the defenses. Resolution of the chosen defense is resolve.mjs. */

import { markAttack } from "./turn.mjs";
import { fieldValue, fieldChecked } from "../form-fields.mjs";
import { spendCapacity } from "../artifact-use.mjs";
import { readModifier } from "../modifier-prompt.mjs";
import { L, DialogV2, warnCombat, signed } from "./util.mjs";
import { speak, cardHtml, cardLine, cardPrompt, cardButtons, actorName } from "../chat.mjs";
import { weaponOptions, aspectOptions, aimPartFields, readAim, rewireAspect, rewireAim, missileOptions, meleeOptionFields, rapidFireField, rewireMeleeOptions, refusalReason } from "./dialogs.mjs";
import { bestAspectKey, weaponAsl, missileAsl, actorToken, readyItems, readyWeapons } from "./lookup.mjs";
import { isBow, capTarget, rangeBand, aimKey, aimPartKey, aimPenalty, actorRollBonus, isArmorPiercing, magicMissileCost, meleeAttackOptions, stanceEffect, bodyState } from "../../rules/index.mjs";
import { DAMAGE_ASPECTS, RANGE_PENALTY, RAPID_FIRE } from "../../config/index.mjs";
import { addFatigue } from "../dice/shared.mjs";
import { esc, escAttr } from "../escape.mjs";
import { setItemQuantity } from "../inventory.mjs";

/** Card text for an aimed attack: the aim and part labels and the ASL penalty ("" for the default mid aim at no part in particular). */
const aimNoteText = (aim, part) => {
  if (aim === "mid" && part === "general") return "";
  const where = part === "general" ? L("aim_" + aim) : `${L("aim_" + aim)}: ${L("part_" + part)}`;
  return ` &middot; ${where} ${aimPenalty(aim, part)}`;
};

/** Card text for the attacker bonus or penalty from the target's status ("" when there is none). */
const vsNoteText = (vs) => (vs ? ` &middot; ${L("vsStatus")} ${signed(vs)}` : "");

/** Card text for the chosen options of the attack (a chain attack, a trick, Rapid fire), each with its penalty; "" without any. */
const optionsNoteText = (names, penalty) => (names.length ? ` &middot; ${names.map(name => L(name)).join(", ")} ${penalty}` : "");

/** A measured distance for chat, in scene units: "4 m" (grid squares are whole metres). */
const fmtDistance = (d) => `${Math.round(d)}${canvas.scene?.grid?.units ? ` ${canvas.scene.grid.units}` : ""}`;

/** Run `declare` for the single controlled token's actor (the macros); warn when there is not exactly one. */
function fromControlledToken(declare) {
  const controlled = canvas.tokens?.controlled ?? [];
  if (controlled.length !== 1 || !controlled[0].actor) return warnCombat("selectOneToken");
  return declare(controlled[0].actor);
}

/**
 * The single targeted token of an attack. Warns and returns null when the user has not targeted exactly one token, or when the target is the attacker itself.
 * @param {Actor} actor the attacker
 * @returns {Token|null}
 */
function singleTarget(actor) {
  const targets = Array.from(game.user.targets);
  if (targets.length !== 1) { warnCombat("needOneTarget"); return null; }
  const targetActor = targets[0].actor;
  if (!targetActor || targetActor === actor) { warnCombat("noSelfTarget"); return null; }
  return targets[0];
}

/** The defense buttons of an attack card. */
const defenseButtons = (defenses) => cardButtons(defenses.map(defense => `<button data-defense="${defense}">${L(defense)}</button>`).join(""));

/**
 * Post the public attack card: who attacks whom, the one-line summary, and the defense buttons. The payload (`data`) rides on the card for resolve.mjs; melee cards also offer Riposte and Counterattack.
 * @param {object} o
 * @param {Actor}  o.actor        the attacker
 * @param {Actor}  o.targetActor
 * @param {object} o.data         the declared attack (data-combat payload)
 * @param {string} o.line         the summary line (HTML, already escaped)
 * @param {boolean} o.melee       also offer the strike-back defenses
 */
async function postAttackCard({ actor, targetActor, data, line, melee }) {
  await markAttack(actor);
  // A defense the defender's status or stance takes away is not offered (dialogs.mjs refusalReason; the dialog checks again when it is picked).
  const offered = (defenses) => defenses.filter(defense => !refusalReason(defense, targetActor));
  const content = cardHtml({
    cls: "attack-card",
    attrs: `data-combat='${escAttr(JSON.stringify(data))}'`,
    title: `${actorName(actor.name)} &rarr; ${actorName(targetActor.name)}`,
    body: cardLine(line) + cardPrompt(L("chooseDefense"))
      + defenseButtons(offered(["ignore", "block", "dodge"]))
      + (melee && offered(["riposte", "counterstrike"]).length ? defenseButtons(offered(["riposte", "counterstrike"])) : "")
  });
  await speak(actor, content);
}

/** Launch an attack from the currently controlled token (for the macro). */
export function initiateAttack() {
  return fromControlledToken(declareMeleeAttack);
}

/**
 * Melee attack: ask for weapon, aspect, aim, trick or chain attack and modifier, take the Fatigue the choice costs, then post the attack card.
 * @param {Actor} actor the attacker
 * @param {string|null} [weaponId] weapon the dialog offers first (default: the actor's first equipped unbroken weapon)
 */
export async function declareMeleeAttack(actor, weaponId = null) {
  const targetToken = singleTarget(actor);
  if (!targetToken) return;
  const targetActor = targetToken.actor;

  const weapons = readyWeapons(actor);
  if (!weapons.length) return warnCombat("noWeapons");
  const opts = await askMeleeAttack(actor, targetActor, weaponId ?? weapons[0].id, weapons[0]);
  if (!opts) return;
  const weapon = actor.items.get(opts.weaponId);
  if (!weapon) return;

  const aim = aimKey(opts.aim);
  const part = aimPartKey(aim, opts.part);

  const options = meleeAttackOptions(opts, { skill: weapon.system.associatedSkill, inStance: Boolean(stanceEffect(actor.appliedEffects)) });
  if (options.refused) return warnCombat(`refused_${options.refused}`);

  const vsMelee = incomingModifier(targetActor, "incomingMelee");
  const data = {
    mode: "melee",
    attacker: actor.uuid,
    target: targetActor.uuid,
    weapon: weapon.id,
    aspect: opts.aspect,
    armorPiercing: isArmorPiercing(weapon),
    aim,
    part,
    // Capped here (source) so the declaration card, the serialized payload and
    // the resolution card all share the effective target: ESL >= 100 still fails ~5%.
    asl: capTarget(weaponAsl(actor, weapon) + opts.modifier + vsMelee + aimPenalty(aim, part) + options.penalty + actorRollBonus(actor, ["attack"])),
    ...(options.trick === "feint" ? { feint: true } : {}),
    ...(options.impact ? { impactBonus: options.impact } : {})
  };
  const names = [options.trick && `trick_${options.trick}`, options.chain && "chain"].filter(Boolean);
  const line = `${esc(weapon.name)} &middot; ${game.i18n.localize(DAMAGE_ASPECTS[opts.aspect])} &middot; ASL <b>${data.asl}</b>${vsNoteText(vsMelee)}${aimNoteText(data.aim, data.part)}${optionsNoteText(names, options.penalty)}`;
  // Paid after the ASL is worked out, so the attack it buys is not weakened by it.
  if (options.fatigue) await addFatigue(actor, options.fatigue);
  await postAttackCard({ actor, targetActor, data, line, melee: true });
}

/**
 * Melee attack dialog. Resolves to the chosen weapon, aspect, aim, trick, chain and modifier, or null when closed.
 * @param {Actor} actor the attacker
 * @param {Actor} targetActor
 * @param {string} preselect weapon id offered first
 * @param {Item} fallbackWeapon weapon whose aspects are shown when preselect is not owned
 */
function askMeleeAttack(actor, targetActor, preselect, fallbackWeapon) {
  const preWeapon = actor.items.get(preselect) ?? fallbackWeapon;
  return DialogV2.prompt({
    window: { title: L("attack") },
    content: `
      <div class="form-group"><label>${L("weapon")}</label><select name="weapon">${weaponOptions(actor, preselect)}</select></div>
      <div class="form-group"><label>${L("aspect")}</label><select name="aspect">${aspectOptions(bestAspectKey(preWeapon), preWeapon)}</select></div>
      ${aimPartFields(targetActor)}${meleeOptionFields()}`,
    render: (event, dialog) => { rewireAspect(dialog, actor); rewireAim(dialog, targetActor); rewireMeleeOptions(dialog); },
    ok: {
      label: L("attackButton"),
      callback: (e, b) => ({
        weaponId: fieldValue(b.form, "weapon"),
        aspect: fieldValue(b.form, "aspect"),
        ...readAim(b.form, targetActor),
        trick: fieldValue(b.form, "trick", ""),
        chain: fieldChecked(b.form, "chain"),
        modifier: readModifier(b.form)
      })
    },
    rejectClose: false
  });
}

/**
 * Target modifier against an incoming attack: its effect mod plus body states and Pinned Down; folds into the attacker's ASL.
 * @param {Actor} targetActor
 * @param {"incomingMelee"|"incomingMissile"} modKey
 */
function incomingModifier(targetActor, modKey) {
  return (targetActor.system.mods?.[modKey] ?? 0) + bodyState(targetActor.statuses).incoming;
}

/** Launch a range attack from the controlled token (for the macro). */
export function initiateRangeAttack() {
  return fromControlledToken(declareRangeAttack);
}

/**
 * Range attack: ask for missile, aim and modifier, check ammo and range, spend the ammo (or the Magic Missile's Spirit Capacity) and post the attack card.
 * @param {Actor} actor the attacker
 * @param {string|null} [missileId] missile the dialog offers first (default: the actor's first equipped missile)
 */
export async function declareRangeAttack(actor, missileId = null) {
  const targetToken = singleTarget(actor);
  if (!targetToken) return;
  const targetActor = targetToken.actor;

  const attackerToken = actorToken(actor);
  if (!attackerToken) return warnCombat("needTokens");

  const missiles = readyItems(actor, "missile");
  if (!missiles.length) return warnCombat("noMissiles");

  const opts = await askRangeAttack(actor, targetActor, missileId ?? missiles[0].id);
  if (!opts) return;
  const missile = actor.items.get(opts.missileId);
  if (!missile) return;
  if (opts.rapidFire && !isBow(missile)) return warnCombat("refused_rapidFireBow");

  const magic = !!missile.system.magic;
  if (!magic && (missile.system.quantity ?? 0) <= 0) return warnCombat("outOfAmmo");

  const distance = canvas.grid.measurePath([attackerToken.center, targetToken.center]).distance;
  const band = rangeBand(missile.system.range, distance);
  if (!band) return ui.notifications.warn(`${L("outOfRange")} (${fmtDistance(distance)})`);

  if (!(await payForShot(actor, missile))) return;

  const aim = aimKey(opts.aim);
  const part = aimPartKey(aim, opts.part);
  const vsMissile = incomingModifier(targetActor, "incomingMissile");
  const rapid = opts.rapidFire ? RAPID_FIRE.penalty : 0;
  const asl = capTarget(missileAsl(actor, missile) + RANGE_PENALTY[band] + opts.modifier + vsMissile + aimPenalty(aim, part) + rapid + actorRollBonus(actor, ["attack"]));

  const data = {
    mode: "range",
    attacker: actor.uuid,
    target: targetActor.uuid,
    aspect: missile.system.aspect,
    impact: missile.system.impact[band] ?? 0,
    skill: missile.system.associatedSkill,
    velocity: missile.system.velocity,
    armorPiercing: isArmorPiercing(missile),
    aim,
    part,
    asl
  };
  const bandLabel = game.i18n.localize(`SCARMARK.Missile.${band}`);
  const line = `${esc(missile.name)} &middot; ${bandLabel} (${fmtDistance(distance)}) &middot; ${game.i18n.localize(DAMAGE_ASPECTS[missile.system.aspect])} ${data.impact} &middot; ASL <b>${asl}</b>${vsNoteText(vsMissile)}${aimNoteText(aim, part)}${optionsNoteText(rapid ? ["rapidFire"] : [], rapid)}`;
  await postAttackCard({ actor, targetActor, data, line, melee: false });
}

/**
 * Range attack dialog. Resolves to the chosen missile, aim, rapid fire and modifier, or null when closed.
 * @param {Actor} actor the attacker
 * @param {Actor} targetActor
 * @param {string} preselect missile id offered first
 */
function askRangeAttack(actor, targetActor, preselect) {
  return DialogV2.prompt({
    window: { title: L("rangeAttack") },
    content: `
      <div class="form-group"><label>${L("missile")}</label><select name="missile">${missileOptions(actor, preselect)}</select></div>
      ${aimPartFields(targetActor)}${rapidFireField()}`,
    render: (event, dialog) => rewireAim(dialog, targetActor),
    ok: { label: L("rangeAttackButton"), callback: (e, b) => ({ missileId: fieldValue(b.form, "missile"), ...readAim(b.form, targetActor), rapidFire: fieldChecked(b.form, "rapidFire"), modifier: readModifier(b.form) }) },
    rejectClose: false
  });
}

/**
 * Fire one shot: spend one unit of ammo, or (Magic Missile) the spell's Class from Spirit Capacity, with a chat line.
 * @returns {Promise<boolean>} false when the Spirit Capacity could not pay
 */
async function payForShot(actor, missile) {
  if (!missile.system.magic) {
    await setItemQuantity(missile, Math.max(0, (missile.system.quantity ?? 1) - 1));
    return true;
  }
  const cost = magicMissileCost(missile.system);
  const paid = await spendCapacity(actor, "spirit", cost);
  if (!paid.ok) return false;
  await speak(actor, cardHtml({ body: cardLine(`${esc(missile.name)}: ${paid.label} &minus;${cost} (${paid.before} &rarr; ${paid.after})`) }));
  return true;
}
