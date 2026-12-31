/**
 * The layers of armor (since 1.4.17): what may be worn together, which pieces a hit wears and what a helm gives in a Stun Test. Pure: a piece is its system data.
 */
import { ARMOR_SINGLE_FROM_LAYER, ARMOR_OUTER_LAYER, STUN_RIGID_BONUS, STUN_SOFT_BONUS, STUN_SOFT_FROM_LAYER, ARMOR_CATCH_FROM_LEVEL, ARMOR_CATCH_MIN_LAYER, ARMOR_CATCH_DURABILITY } from "../config/index.mjs";
import { locationKey, splitBothSides } from "./locations.mjs";
import { isNaturalArmor } from "./armor-worn.mjs";
import { durabilityAt } from "./armor-wear.mjs";

/** The location where a piece over the chest only hangs down (its skirt), and the location that shows a piece is a body piece. */
const SKIRT_LOCATION = "thigh";
const BODY_LOCATION = "chest";

const entries = (system) => Array.from(system?.coverage ?? []);
const coversType = (system, type) => entries(system).some(entry => locationKey(entry.type) === type);

/** A piece whose part over this location is a skirt: it covers the chest and the location is the thigh. */
const isSkirtAt = (system, type) => locationKey(type) === SKIRT_LOCATION && coversType(system, BODY_LOCATION);

const sidesMeet = (a, b) => !a.side || !b.side || a.side === b.side;

/** Does a piece take a place in its layer: only one piece of a layer from ARMOR_SINGLE_FROM_LAYER up fits on a location, and a part of the body takes none. */
const takesAPlace = (system) => !isNaturalArmor(system) && (system?.layer ?? 0) >= ARMOR_SINGLE_FROM_LAYER;

/** Do two pieces of the same layer meet on a location? A skirt over the thigh takes no place there. */
function meet(a, b) {
  return entries(a).some(one => entries(b).some(other => locationKey(one.type) === locationKey(other.type) && sidesMeet(one, other)
    && !isSkirtAt(a, one.type) && !isSkirtAt(b, other.type)));
}

/**
 * The worn pieces that keep a piece from being put on: those of its layer that are already on one of its locations. Clothing and natural armor are never in the way and never kept out.
 *
 * @param {object} system the piece to put on
 * @param {{system: object}[]} worn what the owner has on, without the piece itself
 */
export const layerConflicts = (system, worn) => (takesAPlace(system)
  ? worn.filter(other => takesAPlace(other.system) && other.system.layer === system.layer && meet(system, other.system))
  : []);

/** In one layer the worn piece goes before the natural one, and the piece made for the location before a skirt. */
const outermostFirst = (type) => (a, b) => (b.system.layer ?? 0) - (a.system.layer ?? 0)
  || Number(isNaturalArmor(a.system)) - Number(isNaturalArmor(b.system))
  || Number(isSkirtAt(a.system, type)) - Number(isSkirtAt(b.system, type));

/** The worn pieces that still hold at a location (durability 1 or more there), outermost first: what a hit wears and what can catch a wound. */
const holdingPieces = (covering, type, side) => covering.filter(piece => durabilityAt(piece.system, type, side) >= 1).sort(outermostFirst(type));

/**
 * The pieces a wearing hit takes a point from at a location: the outermost one that still holds there; when that one is of the outer layer, also the outermost armor under it (the outer layer is a bonus, it spares nothing). Permanent armor never wears, and fireproof armor does not wear from fire.
 *
 * @param {{system: object}[]} covering the worn pieces that cover the location
 * @param {string} type the location's type
 * @param {string} [side] "left", "right" or ""
 * @param {string} [aspect] the damage aspect of the hit
 */
export function wearTargets(covering, type, side = "", aspect = "") {
  const holding = holdingPieces(covering, type, side);
  const [first] = holding;
  if (!first) return [];
  const under = first.system.layer === ARMOR_OUTER_LAYER ? holding.find(piece => piece.system.layer !== ARMOR_OUTER_LAYER) : null;
  const targets = under ? [first, under] : [first];
  return targets.filter(piece => !(aspect === "fire" && piece.system.fireproof));
}

/**
 * What catching a wound does to the armor of a location (config ARMOR_CATCH_*): the pieces it changes with their durability there before and after; null when the wound cannot be caught. Permanent armor cannot take it.
 *
 * @param {{system: object}[]} covering the worn pieces that cover the location
 * @param {string} type the location's type
 * @param {string} side "left", "right" or ""
 * @param {number} woundLevel the level of the wound that would be taken
 * @returns {{piece: object, before: number, after: number}[]|null}
 */
export function catchPlan(covering, type, side, woundLevel) {
  if (woundLevel < ARMOR_CATCH_FROM_LEVEL) return null;
  const holding = holdingPieces(covering, type, side);
  const index = holding.findIndex(piece => piece.system.layer !== ARMOR_OUTER_LAYER);
  const armor = holding[index];
  if (!armor || (armor.system.layer ?? 0) < ARMOR_CATCH_MIN_LAYER) return null;
  const before = durabilityAt(armor.system, type, side);
  const rows = Object.keys(ARMOR_CATCH_DURABILITY).map(Number);
  const after = ARMOR_CATCH_DURABILITY[Math.min(before, Math.max(...rows))]?.[woundLevel] ?? 0;
  return [
    ...holding.slice(0, index).map(piece => ({ piece, before: durabilityAt(piece.system, type, side), after: 0 })),
    { piece: armor, before, after }
  ];
}

/**
 * The Stun Test bonus of the armor on the head: a rigid helm gives STUN_RIGID_BONUS, any other armor from STUN_SOFT_FROM_LAYER up STUN_SOFT_BONUS, clothing and natural armor nothing. The bonuses do not add up.
 *
 * @param {{system: object}[]} covering the worn pieces that still protect the head
 * @returns {number}
 */
export function stunHeadBonus(covering) {
  if (covering.some(piece => piece.system.rigid)) return STUN_RIGID_BONUS;
  return covering.some(piece => !isNaturalArmor(piece.system) && (piece.system.layer ?? 0) >= STUN_SOFT_FROM_LAYER) ? STUN_SOFT_BONUS : 0;
}

/** The material of a piece: the last "(...)" of its name, or "" when it has none. */
const materialOf = (name) => /\(([^()]*)\)\s*$/.exec(name)?.[1].trim() ?? "";

/** A name without its "(...)" parts: "Paže (brigandina)" is "Paže". */
export const withoutParens = (name) => String(name).replace(/\s*\([^()]*\)/g, "").trim();

/** A name without the roman numeral that ends it ("Meč II" -> "Meč", "Sekera III (ocelová)" -> "Sekera"): a standalone capital numeral I-X after at least one other word; the "(...)" parts go too. Pure. */
export const withoutNumeral = (name) => withoutParens(name).replace(/(?<=\S)\s+(?:IX|IV|VI{0,3}|I{1,3}|X)$/, "").trim();

/**
 * What an onlooker sees of the armor someone wears, over all the places of the body: on each place the outermost piece that still holds, and when that is the outer layer (svrchni vrstva), the armor under it too (the same pieces a wearing hit takes, see wearTargets). One line per material, outermost layer first: the material (the "(...)" of the piece name), a colon and the names of its pieces without it ("brigandina: Paže, Nohy, Kyrys"); a piece with no material is a line of its own, by name. No places are named, and a piece that lost a place is still named. Pure.
 *
 * @param {Array<{name: string, system: {layer?: number, coverage?: object[]}}>} worn the worn armor pieces
 * @returns {string[]}
 */
export function outermostArmor(worn) {
  const places = new Map(worn.flatMap(piece => splitBothSides(piece.system.coverage)).map(entry => [`${entry.type}:${entry.side}`, entry]));
  const seen = new Set();
  for (const { type, side } of places.values()) {
    const covering = worn.filter(piece => splitBothSides(piece.system.coverage).some(entry => entry.type === type && entry.side === side));
    for (const piece of wearTargets(covering, type, side)) seen.add(piece);
  }
  const lines = [];
  const byMaterial = new Map();
  for (const piece of [...seen].sort((a, b) => (b.system.layer ?? 0) - (a.system.layer ?? 0))) {
    const material = materialOf(piece.name);
    if (!material) { if (!lines.includes(piece.name)) lines.push(piece.name); continue; }
    if (!byMaterial.has(material)) { byMaterial.set(material, []); lines.push(material); }
    byMaterial.get(material).push(withoutParens(piece.name));
  }
  return lines.map(line => (byMaterial.has(line) ? `${line}: ${[...new Set(byMaterial.get(line))].join(", ")}` : line));
}
