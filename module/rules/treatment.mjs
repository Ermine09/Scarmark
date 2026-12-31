/**
 * Treatment of a wound: the aids it needs and may have, the bonus they give and the days after the Physician roll.
 *
 * Pure: no Foundry globals; values come from module/config/ (treatment.mjs).
 */
import {
  AIDS, LEECH_NAMES, LEECH_DAYS, HELPER_BONUS, SUTURE_NEEDED_FROM, SUTURE_HELPS_FROM, SUTURE_ASPECTS, SPIRIT_ASPECTS, SPLINT_NEEDED_FROM, SPLINT_PARTS, ARROWHEAD_FROM, TREATMENT_SHARE
} from "../config/index.mjs";
import { itemNames, slug } from "./names.mjs";
import { locationKey } from "./locations.mjs";

const isOneOf = (item, names) => itemNames(item).some(name => names.includes(slug(name)));

/** Whether an item is a leech. */
export const isLeech = (item) => isOneOf(item, LEECH_NAMES);

/**
 * The aids a treatment cannot be rolled without. Every wound needs a bandage; a severed limb needs a suture set and takes no splint.
 *
 * @param {{woundLevel: number, aspect: string, bodyPart: string, severed: boolean, arrowhead: boolean}} wound
 * @returns {string[]} keys of AIDS
 */
export function requiredAids({ woundLevel, aspect, bodyPart, severed, arrowhead }) {
  const needed = ["bandage"];
  if (severed || (SUTURE_ASPECTS.includes(aspect) && woundLevel >= SUTURE_NEEDED_FROM)) needed.push("suture");
  if (!severed && aspect === "blunt" && woundLevel >= SPLINT_NEEDED_FROM && SPLINT_PARTS.includes(bodyPart)) needed.push("splint");
  if (arrowhead) needed.push("tongs");
  return needed;
}

/** The aids that may be added to a treatment of this wound, beside the required ones. */
export function optionalAids(wound) {
  const needed = requiredAids(wound);
  const helps = {
    suture: SUTURE_ASPECTS.includes(wound.aspect) && wound.woundLevel >= SUTURE_HELPS_FROM,
    spirit: SPIRIT_ASPECTS.includes(wound.aspect),
    healerKit: true,
    surgeonKit: true
  };
  return Object.keys(AIDS).filter(key => helps[key] && !needed.includes(key));
}

/**
 * The bonus of the aids that are used and of the helpers. Each aid counts once; of a group only the best; an aid the roller is not skilled enough for does not count.
 *
 * @param {string[]} aids keys of AIDS
 * @param {{helpers?: number, skillLevel?: number}} [options] skillLevel: the roller's level without bonuses and penalties
 * @returns {number}
 */
export function treatmentBonus(aids, { helpers = 0, skillLevel = 0 } = {}) {
  const best = new Map();
  for (const key of new Set(aids)) {
    const aid = AIDS[key];
    if (!aid || (aid.minSkill && skillLevel < aid.minSkill)) continue;
    const group = aid.group ?? key;
    best.set(group, Math.max(best.get(group) ?? 0, aid.bonus));
  }
  return [...best.values()].reduce((sum, bonus) => sum + bonus, 0) + HELPER_BONUS * Math.max(0, Math.trunc(helpers) || 0);
}

/** The aids a treatment needs that were not ticked. */
export const missingAids = (wound, ticked) => requiredAids(wound).filter(key => !ticked.includes(key));

/** The aids that count for a treatment: the ticked ones that do something for this wound. */
export function countedAids(wound, ticked) {
  const useful = [...requiredAids(wound), ...optionalAids(wound)];
  return ticked.filter(key => useful.includes(key));
}

/** The longest of the entries whose text the haystack holds (case ignored), or undefined. */
function longestIn(haystack, entries) {
  const where = String(haystack ?? "").toLowerCase();
  return entries.filter(entry => entry.text && where.includes(String(entry.text).toLowerCase())).sort((a, b) => b.text.length - a.text.length)[0];
}

/**
 * What kind of wound it is: what is stored on it, else what its name and note say. "" where nothing tells.
 *
 * @param {{name: string, system: {aspect?: string, bodyPart?: string, severed?: boolean, notes?: string}}} injury
 * @param {{wounds: {text: string, aspect: string}[], aspects: {text: string, aspect: string}[], parts: {text: string, part: string}[]}} words
 *   wounds: the wound names of the catalog (looked for in the name); aspects: the aspect names (looked for in the note); parts: the names of the locations of the character and of the location types (looked for in the name)
 * @returns {{aspect: string, bodyPart: string, severed: boolean}}
 */
export function woundKind({ name, system }, { wounds, aspects, parts }) {
  const aspect = system.aspect || longestIn(name, wounds)?.aspect || longestIn(system.notes, aspects)?.aspect || "";
  const bodyPart = locationKey(system.bodyPart || longestIn(name, parts)?.part || "");
  return { aspect, bodyPart, severed: Boolean(system.severed) || /zmrzačení|severed/i.test(name) };
}

/** The days left after a treatment with this outcome: shortened or prolonged by a share of the days left, whole days only. */
export function treatedDays(days, outcome) {
  const share = TREATMENT_SHARE[outcome] ?? 0;
  const change = Math.floor(days * Math.abs(share) + 1e-9);
  return share > 0 ? days - change : days + change;
}

/** The days left after a leech: LEECH_DAYS fewer, one day always remains. */
export const leechedDays = (days) => Math.max(Math.min(days, 1), days - LEECH_DAYS);

/** Whether a missile may have left its head in the wound it makes. */
export const mayHoldArrowhead = (aspect, woundLevel) => SUTURE_ASPECTS.includes(aspect) && woundLevel >= ARROWHEAD_FROM;
