/** The injury an apply-injury action makes: its data, and where on the body it goes. Pure: random numbers are parameters. */
import { ARMOR_LOCATIONS, INJURY_CAUSES, INJURY_PLACE_RANDOM, INJURY_PLACE_TORSO, INJURY_PLACE_ZONE, INJURY_SIDE_BOTH, INJURY_SIDE_RANDOM, INJURY_SIDE_SAME, INJURY_ZONES, LOCATION_SIDES, MIN_WOUND_LEVEL, PLACELESS_CAUSES, VITAL_STATES } from "../config/index.mjs";
import { strikeLocationIndex } from "./strike-helpers.mjs";
import { clampWoundLevel } from "./wounds.mjs";
import { locationKey, locationSide, hasSides, woundPlaces } from "./locations.mjs";

/**
 * The injury an apply-injury action makes, as the Injury item's data: the name, a whole Wound Level kept between MIN_WOUND_LEVEL and MAX_WOUND_LEVEL, Heavy Bleeding, a vital state ("out" or "dying", else none), the kind of injury (`aspect`, a key of INJURY_CAUSES, else none: potions and treatment read it) and the notes.
 *
 * @param {object} action the stored action
 * @returns {{name: string, woundLevel: number, heavyBleeding: boolean, vital: string, aspect: string, notes: string, bodyPart: string, side: string}} `bodyPart` and `side` are the place of the action (splitActionPlace): the side may still be "random" or "same", resolveInjurySide settles it when the injury is made
 */
export function injuryDataOf(action) {
  const level = Math.round(Number(action.woundLevel));
  const aspect = Object.hasOwn(INJURY_CAUSES, action.injuryCause) ? action.injuryCause : "";
  const placeless = PLACELESS_CAUSES.includes(aspect);
  const { bodyPart, side } = placeless ? { bodyPart: "", side: "" } : splitActionPlace(action.injuryPlace);
  // "effect" would wait for an effect an injury made by an action does not have.
  const healMode = action.healMode === "special" ? "special" : "";
  const days = String(action.healDays ?? "").trim();
  const text = (value) => String(value ?? "").trim();
  // Only what is filled in and fits the kind: a field hidden by a later change of kind is not carried over.
  const extra = Object.fromEntries(Object.entries({
    healMode,
    healDays: !healMode && Number(days) > 0 && Number.isInteger(Number(days)) ? Number(days) : "",
    healCondition: healMode === "special" ? text(action.healCondition) : "",
    arrowhead: aspect === "piercing" && action.arrowhead === true,
    symptoms: aspect === "disease" ? text(action.symptoms) : "",
    contagion: aspect === "disease" ? text(action.contagion) : ""
  }).filter(([, value]) => value !== "" && value !== false));
  return {
    name: text(action.injuryName),
    woundLevel: placeless && level === 0 ? 0 : Number.isFinite(level) ? clampWoundLevel(level) : MIN_WOUND_LEVEL,
    heavyBleeding: action.heavyBleeding === true,
    vital: Object.hasOwn(VITAL_STATES, action.vital) ? action.vital : "",
    aspect,
    notes: text(action.injuryNotes),
    bodyPart,
    side,
    ...extra
  };
}

/**
 * The location and side an apply-injury action names ("random" alone is any place of the body, INJURY_PLACE_RANDOM, which randomPlace draws): its `injuryPlace` ("shin:right", "arm:random", "head:") as the type of a place a wound can be on and the side asked for ("left", "right", INJURY_SIDE_RANDOM, INJURY_SIDE_SAME or ""). A place that is not one is dropped, and so is a side on a type that has none.
 *
 * @param {string} value the stored `injuryPlace`
 * @returns {{bodyPart: string, side: string}}
 */
export function splitActionPlace(value) {
  if (String(value ?? "").trim() === INJURY_PLACE_RANDOM) return { bodyPart: INJURY_PLACE_RANDOM, side: "" };
  const [type = "", side = ""] = String(value ?? "").split(":");
  if (type === INJURY_PLACE_ZONE) return INJURY_ZONES.includes(side) ? { bodyPart: `${type}:${side}`, side: "" } : { bodyPart: "", side: "" };
  if (type === INJURY_PLACE_TORSO) return { bodyPart: type, side: "" };
  const key = locationKey(type);
  if (!woundPlaces().some((place) => place.type === key)) return { bodyPart: "", side: "" };
  const asked = [...LOCATION_SIDES, INJURY_SIDE_RANDOM, INJURY_SIDE_SAME, INJURY_SIDE_BOTH].includes(side);
  return { bodyPart: key, side: hasSides(key) && asked ? side : "" };
}

/**
 * The side an injury is made on: a real side stays; "same" is the side the last injury of this run put on this character (`previous`); "random" and a "same" with nothing before it are drawn from `random` (a number from 0 up to 1, passed in so this stays pure); anything else is no side.
 *
 * @param {string} choice the side of the action (injuryDataOf)
 * @param {number} random a number from 0 up to 1
 * @param {string} [previous] the side of the last injury of this run on this character, "" if none
 * @returns {string} "left", "right" or ""
 */
export function resolveInjurySide(choice, random, previous = "") {
  if (LOCATION_SIDES.includes(choice)) return choice;
  if (choice === INJURY_SIDE_SAME && LOCATION_SIDES.includes(previous)) return previous;
  if (choice === INJURY_SIDE_RANDOM || choice === INJURY_SIDE_SAME) return random < 0.5 ? LOCATION_SIDES[0] : LOCATION_SIDES[1];
  return "";
}

/**
 * A place drawn from the body of the one who is hurt: one of its hit locations (armorLocation items, `system.locationType` and `side`) with equal chances, so a hand is as likely as the head; a body with no hit locations draws from every place a wound can be on.
 *
 * @param {object[]} locationItems the hit locations of the one hurt
 * @param {number} random a number from 0 up to 1
 * @returns {{bodyPart: string, side: string}}
 */
export function randomPlace(locationItems, random) {
  const own = (locationItems ?? []).map((item) => {
    const bodyPart = locationKey(item.system?.locationType ?? "");
    return { bodyPart, side: hasSides(bodyPart) ? locationSide(item) : "" };
  }).filter((place) => place.bodyPart);
  const places = own.length ? own : woundPlaces().map(({ type, side }) => ({ bodyPart: type, side }));
  return places[Math.min(places.length - 1, Math.floor(random * places.length))];
}

/** The location types of the torso, of a person and of a creature. */
const TORSO_TYPES = ["chest", "belly", "creatureChest", "creatureBelly"];

/** The places of a body that has no hit locations of its own, for a zone or the torso: the humanoid ones, with their canonical aim weights. */
const humanoidPlaces = () => woundPlaces().filter(({ type }) => !/^(creature|wing|tentacle|tail)/.test(type)).map(({ type, side }) => ({ type, side, aim: ARMOR_LOCATIONS[type].aim }));

/** The hit locations of the one hurt as the aim weighting reads them. */
const aimPlaces = (locationItems) => {
  const own = (locationItems ?? []).map((item) => {
    const type = locationKey(item.system?.locationType ?? "");
    return { type, side: hasSides(type) ? locationSide(item) : "", aim: item.system?.aim ?? ARMOR_LOCATIONS[type]?.aim };
  }).filter((place) => place.type);
  return own.length ? own : humanoidPlaces();
};

/**
 * Where the injuries of an apply-injury action go on one target: one place, or two for both sides. A zone and the torso are drawn by the aim weights of a combat hit.
 *
 * @param {{bodyPart: string, side: string}} choice the place of the action (splitActionPlace)
 * @param {object[]} locationItems the hit locations of the one hurt
 * @param {() => number} random supplies numbers from 0 up to 1
 * @param {string} [previous] the side of the last injury of this run on this character
 * @returns {{bodyPart: string, side: string}[]}
 */
export function injuryPlaces({ bodyPart, side }, locationItems, random, previous = "") {
  const [type, zone] = bodyPart.split(":");
  if (type === INJURY_PLACE_ZONE || type === INJURY_PLACE_TORSO) {
    let places = aimPlaces(locationItems);
    if (type === INJURY_PLACE_TORSO) places = places.filter((place) => TORSO_TYPES.includes(place.type));
    if (!places.length) return [{ bodyPart: "", side: "" }];
    const hit = places[strikeLocationIndex(places, zone ?? "medium", random)];
    return [{ bodyPart: hit.type, side: hasSides(hit.type) ? hit.side || resolveInjurySide(INJURY_SIDE_RANDOM, random()) : "" }];
  }
  if (bodyPart === INJURY_PLACE_RANDOM) return [randomPlace(locationItems, random())];
  if (side === INJURY_SIDE_BOTH) return LOCATION_SIDES.map((each) => ({ bodyPart, side: each }));
  return [{ bodyPart, side: side ? resolveInjurySide(side, random(), previous) : "" }];
}
