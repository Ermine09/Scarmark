/** Dialog building blocks: option lists, aim filter, aspect rewiring and the defense dialog. */

import { fieldValue } from "../form-fields.mjs";
import { ALL_ASPECTS, availableAspects, bestAspectKey, isShield, readyItems, readyWeapons } from "./lookup.mjs";
import { DAMAGE_ASPECTS, AIM, CHAIN_ATTACK, ATTACK_TRICKS, RAPID_FIRE } from "../../config/index.mjs";
import { modifierField, readModifier } from "../modifier-prompt.mjs";
import { L, DialogV2, locationName, warnCombat } from "./util.mjs";
import { esc } from "../escape.mjs";
import { statusName } from "../statuses.mjs";
import { aimKey, aimPartKeys, aimPartKey, aimPenalty, matchesAimPart, locationSide, rangedBlockShields, keyOf, slug, refusingStatus, refusingStance } from "../../rules/index.mjs";

/** The label of an aim or part option: its name and its penalty (AIM's, so the dialog and the config cannot disagree). */
const aimLabel = (name, penalty) => game.i18n.format(penalty ? "SCARMARK.CombatAuto.aimOption" : "SCARMARK.CombatAuto.aimOptionNone", { name, penalty });

/** The element of a dialog's form that matches `selector` (the dialog or its element), if any. */
const dialogField = (dialog, selector) => (dialog?.element ?? dialog)?.querySelector?.(selector);

/** <option>s of items by id: `selected(item, index)` marks the chosen one, `label(item)` is its text (HTML-safe). */
const itemOptions = (items, selected = () => false, label = (item) => esc(item.name)) => items
  .map((item, index) => `<option value="${item.id}"${selected(item, index) ? " selected" : ""}>${label(item)}</option>`)
  .join("");

/** <option> list of the actor's equipped melee weapons (broken ones excluded). */
export const weaponOptions = (actor, selectedId) => itemOptions(readyWeapons(actor), w => w.id === selectedId);

/** Aspect <option>s. If a weapon is given, only its available aspects (>= 0). */
export function aspectOptions(selected, weapon) {
  const keys = weapon ? availableAspects(weapon) : ALL_ASPECTS;
  return keys
    .map(k => `<option value="${k}"${k === selected ? " selected" : ""}>${game.i18n.localize(DAMAGE_ASPECTS[k])}</option>`)
    .join("");
}

/** In an attack/counterattack dialog, rebuild the aspect dropdown when the
 *  chosen weapon changes, so -1 (absent) aspects are never offered. */
export function rewireAspect(dialog, actor) {
  const weaponSel = dialogField(dialog, 'select[name="weapon"]');
  const aspectSel = dialogField(dialog, 'select[name="aspect"]');
  if (!weaponSel || !aspectSel) return;
  weaponSel.addEventListener("change", () => {
    const w = actor.items.get(weaponSel.value);
    if (w) aspectSel.innerHTML = aspectOptions(bestAspectKey(w), w);
  });
}

/** <option> list of the actor's body locations (a blank one first): the places a block without a weapon can turn a blow onto. */
const armorLocationOptions = (actor) => `<option value=""></option>`
  + itemOptions(actor.items.filter(i => i.type === "armorLocation"), undefined, l => esc(locationName(l, l.system.locationType)));

/** In a block dialog, choosing a body location blanks the weapon and choosing a weapon blanks the body location: a block uses one or the other. */
function rewireBlockChoice(dialog) {
  const weaponSel = dialogField(dialog, 'select[name="weapon"]');
  const armorSel = dialogField(dialog, 'select[name="armor"]');
  if (!weaponSel || !armorSel) return;
  weaponSel.addEventListener("change", () => { if (weaponSel.value) armorSel.value = ""; });
  armorSel.addEventListener("change", () => { if (armorSel.value) weaponSel.value = ""; });
}

/** The aims one can choose (mid, high, low): only those the target has something to aim at. */
const offeredAims = (locations = null) => Object.keys(AIM).filter(k => !AIM[k].legacy && aimPartKeys(k, locations).length);

/**
 * <option> list of the aims one can choose (mid, high, low), only those the target has something to aim at.
 * @param {{type: string, side: string}[]|null} [locations]  the target's hit locations (null = no restriction)
 * @returns {string} HTML; "" when the target offers no aim
 */
export function aimOptions(locations = null) {
  return offeredAims(locations).map(k => `<option value="${k}">${aimLabel(L("aim_" + k), AIM[k].penalty)}</option>`).join("");
}

/** The hit locations a target has, as the aim rules read them ([{ type, side }]). */
export const targetLocations = (actor) => actor.items
  .filter(i => i.type === "armorLocation")
  .map(i => ({ type: i.system.locationType, side: locationSide(i) }));

/** <option> list of the parts one can aim at in a zone ("General" and the called parts of config AIM), each with its total penalty. */
export function aimPartOptions(aim, selected = null, locations = null) {
  const chosen = aimPartKey(aim, selected, locations);
  return aimPartKeys(aim, locations)
    .map(k => `<option value="${k}"${k === chosen ? " selected" : ""}>${aimLabel(L("part_" + k), aimPenalty(aim, k))}</option>`)
    .join("");
}

/** The aim part of an attack dialog: the target and part selects, and the read-only field that shows the aim's penalty (the manual "modifier" field stays separate). Offers only what the target has. */
export function aimPartFields(targetActor) {
  const locations = targetLocations(targetActor);
  const aim = aimKey(offeredAims(locations)[0]);
  return `
      <div class="form-group"><label>${L("aim")}</label><select name="aim">${aimOptions(locations)}</select></div>
      <div class="form-group"><label>${L("aimPart")}</label><select name="part">${aimPartOptions(aim, null, locations)}</select></div>
      <div class="form-group"><label>${L("modifier")}</label>
        <div class="form-fields">
          <input type="number" name="aimModifier" value="${aimPenalty(aim, aimPartKey(aim, null, locations))}" readonly tabindex="-1" title="${L("aimModifierHint")}" />
          <input type="number" name="modifier" value="0" step="1" title="${L("modifierHint")}" />
        </div></div>`;
}

/** Read the aim and part a dialog returned: an unknown aim is mid, an unknown part the first part offered. */
export function readAim(form, targetActor) {
  const aim = aimKey(fieldValue(form, "aim"));
  return { aim, part: aimPartKey(aim, fieldValue(form, "part"), targetLocations(targetActor)) };
}

/** In an attack dialog, offer the parts of the chosen aim the target has and show the penalty of the chosen part. */
export function rewireAim(dialog, targetActor) {
  const aimSel = dialogField(dialog, 'select[name="aim"]');
  const partSel = dialogField(dialog, 'select[name="part"]');
  const shown = dialogField(dialog, 'input[name="aimModifier"]');
  if (!aimSel || !partSel) return;
  const locations = targetLocations(targetActor);
  const showPenalty = () => { if (shown) shown.value = String(aimPenalty(aimKey(aimSel.value), partSel.value)); };
  aimSel.addEventListener("change", () => { partSel.innerHTML = aimPartOptions(aimKey(aimSel.value), null, locations); showPenalty(); });
  partSel.addEventListener("change", showPenalty);
  showPenalty();
}

/** Narrow the struck location to the part the attacker called ("general" and a part the target has no location for leave the zone roll alone). */
export function aimFilter(aim, part) {
  const chosen = aimPartKey(aim, part); // Disarm with no part named (an old card) takes its first hand
  return chosen === "general" || !chosen ? null : (l => matchesAimPart(aim, chosen, l.system.locationType, locationSide(l)));
}

/** The tricks and the chain attack of the melee dialog. */
export function meleeOptionFields() {
  const tricks = Object.entries(ATTACK_TRICKS).map(([key, trick]) => `<option value="${key}">${aimLabel(L("trick_" + key), trick.penalty)}</option>`).join("");
  return `
      <div class="form-group"><label>${L("trick")}</label><select name="trick"><option value="">${L("noTrick")}</option>${tricks}</select></div>
      <div class="form-group"><label title="${esc(game.i18n.format("SCARMARK.CombatAuto.chainHint", { max: CHAIN_ATTACK.max, fatigue: CHAIN_ATTACK.fatigue }))}">${aimLabel(L("chain"), CHAIN_ATTACK.penalty)}</label><input type="checkbox" name="chain" /></div>`;
}

/** The Rapid fire box of the range dialog. */
export const rapidFireField = () => `
      <div class="form-group"><label>${aimLabel(L("rapidFire"), RAPID_FIRE.penalty)}</label><input type="checkbox" name="rapidFire" /></div>`;

/** In a melee dialog, a chain attack and a trick exclude each other: choosing one locks the other. */
export function rewireMeleeOptions(dialog) {
  const trickSel = dialogField(dialog, 'select[name="trick"]');
  const chainBox = dialogField(dialog, 'input[name="chain"]');
  if (!trickSel || !chainBox) return;
  trickSel.addEventListener("change", () => { chainBox.disabled = Boolean(trickSel.value); });
  chainBox.addEventListener("change", () => { trickSel.disabled = chainBox.checked; });
}

/** <option> list of the actor's equipped missiles. */
export const missileOptions = (actor, selectedId) => itemOptions(readyItems(actor, "missile"), m => m.id === selectedId);

/** The name of the status or stance that takes this defense away from the actor, or "". */
export function refusalReason(defense, actor) {
  const status = refusingStatus(defense, actor.statuses ?? []);
  if (status) return statusName(status);
  return refusingStance(defense, actor.appliedEffects)?.name ?? "";
}

/** The weapons a defense can be made with: a Block of a missile only with the shields that can stop it, a Riposte with any weapon but a shield, else any ready weapon. Null (with the notice why) when there is none to offer. */
function defenseWeapons(defense, actor, data) {
  const weapons = readyWeapons(actor);
  let offered = weapons;
  if (defense === "block" && data?.mode === "range") {
    // Missiles can only be blocked with specific shields (by key).
    const allowed = new Set(rangedBlockShields(data.velocity).map(slug));
    offered = weapons.filter(item => allowed.has(keyOf(item)));
  } else if (defense === "riposte") {
    // A Riposte parries and answers with a weapon, a natural one (claws, a bite) too: only a shield is left out.
    offered = weapons.filter(item => !isShield(item));
  }
  if (!offered.length && offered !== weapons) {
    warnCombat(defense === "riposte" ? "noRiposteWeapon" : "noShield");
    return null;
  }
  return offered;
}

/**
 * Ask how the target defends: weapon (Block, Riposte, Counterattack), body location (Block without a weapon, melee only: the weapon is then blank), aspect (Riposte, Counterattack) and a modifier.
 *
 * @param {string} defense  ignore | block | dodge | riposte | counterstrike
 * @param {Actor}  targetActor  the defender
 * @param {object|null} data  the declared attack (a range card restricts Block to the shields that can stop missiles); null for a defense roll outside an attack
 * @returns {Promise<{weaponId: string, armorLocationId: string, aspect: string, modifier: number}|{}|null>} the answer ("" for a field the defense does not ask); `{}` for Ignore (no dialog); `null` when there is no weapon to offer (a notification says why) or the dialog was closed
 */
export async function promptDefense(defense, targetActor, data) {
  if (defense === "ignore") return {};
  // A status or a defensive stance can take the defense away (Grappled: no Dodge, no Riposte; Pinned down: no defense at all).
  const reason = refusalReason(defense, targetActor);
  if (reason) {
    ui.notifications.warn(game.i18n.format("SCARMARK.Combat.defenseRefused", { actor: targetActor.name, defense: L(defense), status: reason }));
    return null;
  }

  const modRow = modifierField({ label: L("modifier") });
  // Counterattack and Riposte answer with a strike, so they also pick an aspect.
  const strikesBack = defense === "counterstrike" || defense === "riposte";
  // A melee block can be made with a weapon or with a body location (the blow is turned onto it); a missile can only be blocked with a shield.
  const blockWithArmor = defense === "block" && data?.mode !== "range";
  let content = "";
  if (defense === "block" || strikesBack) {
    const offered = defenseWeapons(defense, targetActor, data);
    if (!offered) return null;
    // With a body location on offer the weapon box has a blank option too, and still starts on the first weapon.
    const options = (blockWithArmor ? `<option value=""></option>` : "")
      + itemOptions(offered, (w, i) => blockWithArmor && i === 0);
    content += `<div class="form-group"><label>${L("weapon")}</label><select name="weapon">${options}</select></div>`;
    if (blockWithArmor) content += `<div class="form-group"><label>${L("armor")}</label><select name="armor">${armorLocationOptions(targetActor)}</select></div>`;
    if (strikesBack) {
      // Aspects of the weapon the dropdown shows first (not merely the actor's first weapon,
      // which may be broken or, for a Riposte, a shield that is not offered).
      const first = offered[0];
      content += `<div class="form-group"><label>${L("aspect")}</label><select name="aspect">${aspectOptions(first ? bestAspectKey(first) : "edged", first)}</select></div>`;
    }
  }
  content += modRow;

  const answer = await DialogV2.prompt({
    window: { title: `${L(defense)}` },
    content,
    render: (event, dialog) => {
      if (strikesBack) rewireAspect(dialog, targetActor);
      if (blockWithArmor) rewireBlockChoice(dialog);
    },
    ok: {
      label: L(defense),
      callback: (e, b) => ({
        weaponId: fieldValue(b.form, "weapon", ""),
        armorLocationId: fieldValue(b.form, "armor", ""),
        aspect: fieldValue(b.form, "aspect", ""),
        modifier: readModifier(b.form)
      })
    },
    rejectClose: false
  });
  // A melee block needs a weapon or a body location.
  if (answer && blockWithArmor && !answer.weaponId && !answer.armorLocationId) {
    warnCombat("chooseBlock");
    return null;
  }
  return answer;
}
