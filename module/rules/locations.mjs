/** Location type keys: old keys map to the type they became, and a set of covered locations is checked with the old keys it may still hold. Pure: values come from module/config/. */
import { LEGACY_LOCATION_MAP, LOCATION_SIDES, SIDED_TYPES, LEGACY_SIDED_KEYS, ARMOR_LOCATIONS } from "../config/index.mjs";

const LEGACY_OF = {};
for (const [old, current] of Object.entries(LEGACY_LOCATION_MAP)) (LEGACY_OF[current] ??= []).push(old);

/** Current key of a location type (an old key maps to the type it became). */
export const locationKey = (type) => LEGACY_LOCATION_MAP[type] ?? type;

/** Does a set of covered location types cover `type` (a current key), counting old keys it may still hold? */
export const covers = (locations, type) => !!locations && (locations.has(type) || (LEGACY_OF[type] ?? []).some(k => locations.has(k)));

const SIDE_WORD = /\b(left|right)\b/i;

/** The side of a hit location item ("left", "right" or ""): its `side` field, else the word Left or Right in its name (hit locations made before the field existed). */
export function locationSide(item) {
  const side = item?.system?.side;
  if (LOCATION_SIDES.includes(side)) return side;
  const word = SIDE_WORD.exec(item?.name ?? "");
  return word ? word[1].toLowerCase() : "";
}

/**
 * The new name of a wound whose place was changed, or null to leave the name alone: only a name that is empty, is the default name of a new wound (`fresh`) or is the old place itself (the name that was made from it) is replaced; a name somebody wrote stays.
 */
export function placeRename(name, previous, next, fresh = []) {
  if (!next || next === previous) return null;
  const current = String(name ?? "").trim();
  return current === "" || current === previous || fresh.includes(current) ? next : null;
}

/** Does a location type exist on both sides? */
export const hasSides = (type) => SIDED_TYPES.includes(locationKey(type));

/**
 * Does armor with this coverage cover a struck location (its type and side)? A coverage entry is { type, side }: it covers the locations of its type, on its side only, or on both sides when its side is "". A struck location with no known side is covered by an entry with no side, and, for a type that has sides, by entries that together cover both sides (armor split into a left and a right entry covers what a both-sides entry did).
 *
 * @param {{type: string, side?: string}[]|undefined} coverage the armor's coverage entries
 * @param {string} type the struck location's type
 * @param {string} [side] "left", "right" or ""
 */
export function coversLocation(coverage, type, side = "") {
  const wanted = locationKey(type);
  if (!coverage) return false;
  const matching = coverage.filter(entry => locationKey(entry.type) === wanted);
  if (side || !hasSides(wanted)) return matching.some(entry => !entry.side || entry.side === side);
  return matching.some(entry => !entry.side) || LOCATION_SIDES.every(s => matching.some(entry => entry.side === s));
}

/** The entries without duplicates (same type and side), in first-seen order. */
const uniqueEntries = (entries) => [...new Map(entries.map(entry => [`${entry.type}:${entry.side}`, entry])).values()];

/**
 * Split the both-sides entries of a type that has sides into a left and a right entry (a side the armor already covers keeps its own entry). Entries of types without sides, and entries that already have a side, stay as they are; old type keys become their current type. Returns a new array.
 *
 * @param {{type: string, side?: string}[]|undefined} coverage
 * @returns {{type: string, side: string}[]}
 */
export function splitBothSides(coverage) {
  const existing = new Set((coverage ?? []).filter(e => e.side).map(e => `${locationKey(e.type)}:${e.side}`));
  return uniqueEntries((coverage ?? []).flatMap(entry => {
    const type = locationKey(entry.type);
    if (entry.side || !hasSides(type)) return [{ ...entry, type, side: entry.side ?? "" }];
    return LOCATION_SIDES.filter(side => !existing.has(`${type}:${side}`)).map(side => ({ ...entry, type, side }));
  }));
}

/**
 * The coverage with one location added (no wear yet) or, when the armor already covers it, taken off (the mannequin of the armor sheet). A both-sides entry that covers it is split first, so the other side keeps its entry and its wear. Returns a new array.
 *
 * @param {{type: string, side?: string, wear?: number}[]|undefined} coverage
 * @param {string} type
 * @param {string} [side] "left", "right" or ""
 */
export function toggleCoverage(coverage, type, side = "") {
  const key = locationKey(type);
  if (!coversLocation(coverage, key, side)) return [...(coverage ?? []), { type: key, side, wear: 0 }];
  return splitBothSides(coverage).filter(entry => entry.type !== key || entry.side !== side);
}

/**
 * The coverage entries of armor that stored its locations the old way: a set of keys (a type such as "arm" for both sides, or a key such as "leftArm" for one). Old type keys become their current type, duplicates are dropped.
 *
 * @param {Iterable<string>|undefined} keys
 * @returns {{type: string, side: string}[]}
 */
export function legacyCoverage(keys) {
  return uniqueEntries([...(keys ?? [])].map(key => {
    const sided = LEGACY_SIDED_KEYS[key];
    return sided ? { type: sided.type, side: sided.side } : { type: locationKey(key), side: "" };
  }));
}

/**
 * The value of a picker option for a coverage entry ("arm:left", "head:").
 *
 * @param {{type: string, side?: string}} entry
 * @returns {string}
 */
export const entryValue = (entry) => `${entry.type}:${entry.side ?? ""}`;

/**
 * The coverage entry for a picker option value (the reverse of entryValue).
 *
 * @param {string} value
 * @returns {{type: string, side: string}|null} null when the type is not a canonical location or the side is not left, right or empty
 */
export function entryFromValue(value) {
  const [type, side = ""] = String(value ?? "").split(":");
  if (!type || !Object.hasOwn(ARMOR_LOCATIONS, type) || (side && !LOCATION_SIDES.includes(side))) return null;
  return { type, side };
}

/**
 * The coverage entries the armor picker may offer for a wearer, in the order of the canonical locations (left before right). Without hit location items (armor not on an actor, or an actor with none) every location is offered, a type with sides as its left and its right entry; otherwise only the locations the wearer has, and only the sides it has (both when the side of a location is not known).
 *
 * @param {object[]|null} locationItems the wearer's armorLocation items ({name, system: {locationType, side}})
 * @returns {{type: string, side: string}[]}
 */
export function pickerEntries(locationItems) {
  const wanted = new Map(); // "type:side" -> entry
  const add = (type, side) => wanted.set(`${type}:${side}`, { type, side });
  const items = locationItems?.length ? locationItems : null;
  for (const type of Object.keys(ARMOR_LOCATIONS)) {
    if (!SIDED_TYPES.includes(type)) { if (!items || items.some(i => locationKey(i.system?.locationType) === type)) add(type, ""); continue; }
    if (!items) { LOCATION_SIDES.forEach(side => add(type, side)); continue; }
    for (const item of items.filter(i => locationKey(i.system?.locationType) === type)) {
      const side = locationSide(item);
      if (side) add(type, side);
      else LOCATION_SIDES.forEach(s => add(type, s));
    }
  }
  const order = Object.keys(ARMOR_LOCATIONS);
  return [...wanted.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || LOCATION_SIDES.indexOf(a.side) - LOCATION_SIDES.indexOf(b.side));
}

/**
 * The locations an actor does not have yet (the Add roll-down of the Armor tab): every canonical location in the order of pickerEntries, a type with sides as its left and its right entry; a location of the actor whose side is not known counts for both sides.
 *
 * @param {object[]} locationItems the actor's armorLocation items ({name, system: {locationType, side}})
 * @returns {{type: string, side: string}[]}
 */
export function missingLocations(locationItems) {
  const has = (entry) => (locationItems ?? []).some(item => locationKey(item.system?.locationType) === entry.type && [entry.side, ""].includes(locationSide(item)));
  return pickerEntries(null).filter(entry => !has(entry));
}

/** The lang key of the name of a location type. */
export const armorLocationLabel = (type) => ARMOR_LOCATIONS[locationKey(type)]?.label ?? `SCARMARK.ArmorLocation.type.${type}`;

/**
 * The lang key of the full name of a place on the body, with its side where it has one ("Pravá paže": SCARMARK.LocationName.right-arm); the keys are those of the default hit locations (helpers/actor-setup.mjs).
 *
 * @param {string} type a location type (a legacy key is mapped)
 * @param {string} [side] "left", "right" or ""
 */
export function placeNameKey(type, side = "") {
  const key = locationKey(type);
  const base = key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
  if (!side || !hasSides(key)) return `SCARMARK.LocationName.${base}`;
  return base.startsWith("creature-") ? `SCARMARK.LocationName.creature-${side}-${base.slice("creature-".length)}` : `SCARMARK.LocationName.${side}-${base}`;
}

/** The value of a place in a roll-down ("arm:right", "head:"): the current type and its side, the side left out for a type without sides; "" for no location. */
export const placeValue = (type, side = "") => {
  const key = locationKey(type ?? "");
  return key ? `${key}:${hasSides(key) ? side ?? "" : ""}` : "";
};

/** Every place a wound can be on, each side of a sided type on its own, in body order: [{ value: "arm:right", type, side }]. */
export const woundPlaces = () => pickerEntries(null).map(({ type, side }) => ({ value: placeValue(type, side), type, side }));

/** Split the value of a place ("arm:right", "head:") into the type and the side; a side that is not one is "". */
export function splitPlace(value) {
  const [type = "", side = ""] = String(value ?? "").split(":");
  return { type, side: LOCATION_SIDES.includes(side) ? side : "" };
}
