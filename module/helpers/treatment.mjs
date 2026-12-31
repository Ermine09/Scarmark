/** Looking after a wound: switching its bleeding, stabilising the dying, the treatment and the leech. The rules are pure (rules/treatment.mjs); this file asks, rolls and writes. */

import { AIDS, INJURY_TYPES, INJURY_CAUSES, SPLINT_PARTS, SPLINT_NEEDED_FROM } from "../config/index.mjs";
import { isLeech, requiredAids, missingAids, countedAids, optionalAids, woundKind, mayHoldArrowhead, treatmentBonus, treatedDays, leechedDays, capTarget, isSuccess } from "../rules/index.mjs";
import { rollD100 } from "./dice/shared.mjs";
import { setItemQuantity } from "./inventory.mjs";
import { fieldValue, fieldNumber, fieldChecked } from "./form-fields.mjs";
import { speak, cardHtml, cardLine, testCard, outcomeLabel, actorName } from "./chat.mjs";
import { warn } from "./notify.mjs";
import { esc } from "./escape.mjs";
import { localizer } from "./i18n.mjs";

const T = localizer("SCARMARK.Treatment");
const label = (key) => game.i18n.localize(key);
const DialogV2 = () => foundry.applications.api.DialogV2;
/** The aids of a stabilisation. */
const STABILISE_AIDS = ["bandage", "healerKit", "surgeonKit"];

/** Switch the heavy bleeding of a wound on or off (the drop in the injury row). Switched off, the Wound Levels it added are gone (rules/healing.mjs woundEdit). */
export const toggleBleeding = (patient, injury) => injury.update({ "system.heavyBleeding": !injury.system.heavyBleeding });

/** The words that tell what kind a wound is: the wound and aspect names in the user's language and in English, and the names of the patient's locations and of the location types. */
function woundWords(patient) {
  const wounds = [], aspects = [], parts = [];
  for (const [aspect, levels] of Object.entries(INJURY_TYPES)) {
    for (const [level, entry] of Object.entries(levels)) {
      wounds.push({ aspect, text: entry.name });
      const key = `SCARMARK.InjuryName.${aspect}.${level}`;
      if (game.i18n.has(key)) wounds.push({ aspect, text: label(key) });
    }
    aspects.push({ aspect, text: label(INJURY_CAUSES[aspect]) });
  }
  for (const location of patient.items.filter(item => item.type === "armorLocation")) parts.push({ part: location.system.locationType, text: location.name });
  for (const part of SPLINT_PARTS) parts.push({ part, text: label(`SCARMARK.ArmorLocation.type.${part}`) });
  return { wounds, aspects, parts };
}

/** The fields of what the wound does not tell by itself: its aspect, and the body part where a splint depends on it. */
function unknownFields(kind, level) {
  let html = "";
  if (!kind.aspect) {
    const options = Object.entries(INJURY_CAUSES).map(([key, name]) => `<option value="${key}">${esc(label(name))}</option>`).join("");
    html += `<div class="form-group"><label>${T("kind")}</label><select name="aspect">${options}</select></div>`;
  }
  if (!kind.bodyPart && level >= SPLINT_NEEDED_FROM && (!kind.aspect || kind.aspect === "blunt")) {
    const options = ["", ...SPLINT_PARTS.filter(part => !part.startsWith("creature"))]
      .map(part => `<option value="${part}">${esc(part ? label(`SCARMARK.ArmorLocation.type.${part}`) : T("otherPart"))}</option>`).join("");
    html += `<div class="form-group"><label>${T("part")}</label><select name="bodyPart">${options}</select></div>`;
  }
  return html;
}

/**
 * The first window: the healer's Physician skill and the helpers; for a treatment also what the wound does not tell, and the arrowhead where the wound may hold one. Null when it is closed or no skill is filled in.
 */
async function askCare(title, { kind = null, injury = null } = {}) {
  const level = injury?.system.woundLevel ?? 0;
  const arrowhead = kind && (injury.system.arrowhead || !kind.aspect || mayHoldArrowhead(kind.aspect, level));
  const answer = await DialogV2().prompt({
    window: { title },
    content: `<div class="form-group"><label>${T("skill")}</label><input type="number" name="skill" min="0" step="1" autofocus /></div>
      <div class="form-group"><label>${T("helpers")}</label><input type="number" name="helpers" value="0" min="0" step="1" /></div>`
      + (kind ? unknownFields(kind, level) : "")
      + (arrowhead ? `<label class="checkbox-label"><input type="checkbox" name="arrowhead" ${injury.system.arrowhead ? "checked" : ""} /> ${esc(label("SCARMARK.Injury.arrowhead"))}</label>` : ""),
    ok: {
      label: T("next"),
      callback: (event, button) => ({
        skill: fieldValue(button.form, "skill", ""), helpers: fieldNumber(button.form, "helpers", 0),
        aspect: fieldValue(button.form, "aspect", ""), bodyPart: fieldValue(button.form, "bodyPart", ""), arrowhead: fieldChecked(button.form, "arrowhead")
      })
    },
    rejectClose: false
  });
  if (!answer) return null;
  if (String(answer.skill).trim() === "") {
    warn("SCARMARK.Treatment.noSkillValue");
    return null;
  }
  return { ...answer, skill: Number(answer.skill) || 0 };
}

/** One checkbox of the aid window, with what the aid is to this wound behind its name. */
function aidBox(key, note) {
  const aid = AIDS[key];
  const notes = [note, aid.minSkill ? T("minSkill", { n: aid.minSkill }) : ""].filter(Boolean).join(", ");
  return `<label class="checkbox-label"><input type="checkbox" name="aid-${key}" /> ${esc(label(aid.label))} (+${aid.bonus})${notes ? ` - ${esc(notes)}` : ""}</label>`;
}

/** The second window: the aids to tick (whoever owns them) and a Modifier. Null when it is closed. */
async function askAids(title, keys, boxes) {
  return DialogV2().prompt({
    window: { title },
    content: boxes + `<div class="form-group"><label>${T("modifier")}</label><input type="number" name="modifier" value="0" step="1" /></div>`,
    ok: {
      label: T("roll"),
      callback: (event, button) => ({ aids: keys.filter(key => fieldChecked(button.form, `aid-${key}`)), modifier: fieldNumber(button.form, "modifier", 0) })
    },
    rejectClose: false
  });
}

/** The Physician roll of a treatment or stabilisation: the healer's skill with the aids, the helpers and the modifier. */
async function rollCare({ skill, helpers }, aids, modifier) {
  const target = capTarget(skill + treatmentBonus(aids, { helpers, skillLevel: skill }) + modifier);
  const { roll, level, note } = await rollD100(target);
  return { roll, level, note, target };
}

/** Stabilise a dying character: a shared Physician roll, no aid needed. A success ends the dying; the victim stays unconscious. */
export async function stabiliseWound(patient, injury) {
  if (injury.system.vital !== "dying") return warn("SCARMARK.Treatment.notDying");
  const care = await askCare(T("stabiliseTitle"));
  if (!care) return;
  const answer = await askAids(T("stabiliseTitle"), STABILISE_AIDS, STABILISE_AIDS.map(key => aidBox(key, "")).join(""));
  if (!answer) return;
  const { roll, level, note, target } = await rollCare(care, answer.aids, answer.modifier);
  const success = isSuccess(level);
  // A bandage stops the bleeding, whatever the roll says.
  const update = { ...(answer.aids.includes("bandage") ? { "system.heavyBleeding": false } : {}), ...(success ? { "system.vital": "out" } : {}) };
  if (Object.keys(update).length) await injury.update(update);
  await speak(patient, testCard({
    title: `${T("stabiliseTitle")}: ${actorName(patient.name)}`, target, roll: roll.total, note, level,
    label: `${outcomeLabel(level)} &middot; ${success ? T("stabilised") : T("stillDying")}`
  }), { rolls: [roll] });
}

/** Treat a wound (once): without its required aids there is no roll; the outcome shortens or prolongs the healing. */
export async function treatWound(patient, injury) {
  if (injury.system.treated) return warn("SCARMARK.Treatment.alreadyTreated");
  const known = woundKind(injury, woundWords(patient));
  const title = `${T("treatTitle")}: ${injury.name}`;
  const care = await askCare(title, { kind: known, injury });
  if (!care) return;
  const wound = {
    aspect: known.aspect || care.aspect, bodyPart: known.bodyPart || care.bodyPart, severed: known.severed,
    arrowhead: care.arrowhead, woundLevel: injury.system.woundLevel
  };
  const keys = Object.keys(AIDS);
  const needed = requiredAids(wound), helpful = optionalAids(wound);
  // Every aid there is: the player ticks what is at hand, whoever carries it.
  const boxes = keys.map(key => aidBox(key, needed.includes(key) ? T("required") : helpful.includes(key) ? "" : T("noEffect"))).join("");
  const answer = await askAids(title, keys, boxes);
  if (!answer) return;
  const missing = missingAids(wound, answer.aids);
  if (missing.length) return warn("SCARMARK.Treatment.missing", { aids: missing.map(key => label(AIDS[key].label)).join(", ") });
  const { roll, level, note, target } = await rollCare(care, countedAids(wound, answer.aids), answer.modifier);

  const before = injury.system.daysLeft;
  const days = treatedDays(before, level);
  await injury.update({
    ...(days === before ? {} : { "system.healDays": days }),
    "system.treated": true, "system.heavyBleeding": false, "system.arrowhead": false,
    "system.aspect": wound.aspect, "system.bodyPart": wound.bodyPart, "system.severed": wound.severed
  });
  const result = level === "cf" ? T("worse", { days: days - before }) : days < before ? T("shorter", { days: before - days, left: days }) : T("treatedOnly", { left: days });
  await speak(patient, testCard({ title: `${T("treatTitle")}: ${actorName(patient.name)} - ${esc(injury.name)}`, target, roll: roll.total, note, level, label: `${outcomeLabel(level)} &middot; ${result}` }), { rolls: [roll] });
}

/** Put a leech on a wound: a day less of healing, once for each wound; the leech is used up. */
export async function leechWound(patient, injury) {
  if (injury.system.leeched) return warn("SCARMARK.Treatment.alreadyLeeched");
  const leech = [patient, game.user.character].filter(Boolean).flatMap(actor => actor.items.filter(item => item.type === "gear" && (item.system.quantity ?? 0) > 0 && isLeech(item)))[0];
  if (!leech) return warn("SCARMARK.Treatment.noLeech");
  await setItemQuantity(leech, Number(leech.system.quantity) - 1);
  const before = injury.system.daysLeft;
  const days = leechedDays(before);
  await injury.update({ "system.leeched": true, ...(days === before ? {} : { "system.healDays": days }) });
  await speak(patient, cardHtml({ title: leech.name, body: cardLine(T("leeched", { patient: String(actorName(patient.name)), wound: esc(injury.name), days: before - days, left: days })) }));
}
