/**
 * Armor wear per covered location (since 1.2.3). A piece keeps one durability (`quality`, what an unworn location has) and every coverage entry counts the points that location has lost (`wear`). The durability at a location is quality - wear, never below 0: at 0 the piece no longer protects THERE, and still protects its other locations. Natural armor (QUALITY_PERMANENT) never wears. Armor saved before has no wear, so every location has the durability the piece had. Pure.
 */
import { QUALITY_PERMANENT } from "../config/index.mjs";
import { effectiveStat } from "./item-mods.mjs";
import { locationKey, hasSides, coversLocation, splitBothSides } from "./locations.mjs";

/** Does a coverage entry belong to a struck location? A location with no known side meets every entry of its type. */
const isAt = (entry, type, side) => locationKey(entry.type) === locationKey(type) && (!side || !entry.side || entry.side === side);

const left = (quality, entry) => Math.max(0, quality - (entry.wear ?? 0));

/** The coverage as plain entries that can be written back. */
const plain = (coverage) => Array.from(coverage ?? [], entry => ({ type: entry.type, side: entry.side ?? "", wear: entry.wear ?? 0 }));

/**
 * The durability of a piece at a location, with the durability modifiers of its effects: QUALITY_PERMANENT for natural armor, 0 when it is worn out there (or does not cover it). With several entries at the location (no known side) the soundest one counts.
 *
 * @param {object} system the armor's system data
 * @param {string} type the location's type
 * @param {string} [side] "left", "right" or ""
 */
export function durabilityAt(system, type, side = "") {
  const quality = effectiveStat(system, "quality") ?? 0;
  if (quality === QUALITY_PERMANENT) return quality;
  if (!coversLocation(system.coverage, type, side) && hasSides(type) && !side) return 0;
  return Math.max(0, ...Array.from(system.coverage ?? []).filter(entry => isAt(entry, type, side)).map(entry => left(quality, entry)));
}

/** The durability of a piece averaged over its locations, to one decimal (the Armor tab, the Gear tab, the tooltip). Every location counts for what it is, with its own wear: an entry for both sides of a sided location is its left and its right. A piece with no location: its durability; natural armor: QUALITY_PERMANENT. */
export function averageDurability(system) {
  const entries = splitBothSides(system.coverage);
  const quality = effectiveStat(system, "quality") ?? 0;
  if (quality === QUALITY_PERMANENT) return quality;
  if (!entries.length) return system.quality ?? 0;
  return Math.round(entries.reduce((sum, entry) => sum + left(quality, entry), 0) / entries.length * 10) / 10;
}

/** The coverage after one blow wore the piece at a location: that location has lost a point more, the others are as they were. */
export const wornAt = (coverage, type, side = "") => plain(coverage).map(entry => (isAt(entry, type, side) ? { ...entry, wear: entry.wear + 1 } : entry));

/** The coverage with no location worn. */
export const unworn = (coverage) => plain(coverage).map(entry => ({ ...entry, wear: 0 }));

/**
 * What to store so that one location has the durability typed in and every other one keeps its own. A value above the piece's durability raises it, and the other locations take that much more wear.
 *
 * @param {{quality: number, coverage: object[]}} stored the stored data of the piece
 * @param {string} type
 * @param {string} side
 * @param {number} value the durability the location is to have (0 or more)
 * @returns {{quality: number, coverage: object[]}|null} null for natural armor, which has no durability to set
 */
export function durabilitySetAt({ quality, coverage }, type, side, value) {
  if (quality === QUALITY_PERMANENT) return null;
  const wanted = Math.max(0, Math.trunc(value));
  const top = Math.max(quality, wanted);
  return {
    quality: top,
    coverage: plain(coverage).map(entry => ({ ...entry, wear: isAt(entry, type, side) ? top - wanted : entry.wear + (top - quality) }))
  };
}

/**
 * The stored coverage with only the wear taken from `incoming`; null when `incoming` is not the same list of locations (what another client may change through the GM is the wear alone).
 *
 * @param {object[]} stored
 * @param {*} incoming
 */
export function wearOnly(stored, incoming) {
  const entries = plain(stored);
  if (!Array.isArray(incoming) || incoming.length !== entries.length) return null;
  const same = entries.every((entry, i) => incoming[i]?.type === entry.type && (incoming[i].side ?? "") === entry.side && Number.isInteger(incoming[i].wear) && incoming[i].wear >= 0);
  return same ? entries.map((entry, i) => ({ ...entry, wear: incoming[i].wear })) : null;
}
