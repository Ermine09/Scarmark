/**
 * The view model of the Armor tab: a box per hit location (its protection and the piece on each layer with its durability there), arranged around the figure (the left column head, right shoulder, chest, arm, hand, hip, thigh, shin; the right one neck, left shoulder, arm, hand, belly, hip, thigh, shin), and the list of the armor the actor wears. Pure: the totals come in with the locations, the text lookups as parameters.
 */
import { ARMOR_LAYER_MAX, QUALITY_PERMANENT, DAMAGE_ASPECTS, MANNEQUIN_LAYERS_MAX, MANNEQUIN_SHADES, MANNEQUIN_PROTECTION_FULL } from "../config/index.mjs";
import { coversLocation, locationKey, durabilityAt, averageDurability, effectiveStat, splitBothSides, isNaturalArmor } from "../rules/index.mjs";

/**
 * The boxes beside the figure from top to bottom. The figure faces the viewer, so its right side is on the viewer's left. A slot is "<location type>" or "<location type>-<side>", and the mannequin has a part of the same name (config/ui.mjs MANNEQUIN_SLOTS); sheets/armor-doll.mjs draws a line from each box to its part.
 */
export const FIGURE_SLOTS = {
  left: ["head", "shoulder-right", "chest", "arm-right", "hand-right", "hip-right", "thigh-right", "shin-right"],
  right: ["neck", "shoulder-left", "arm-left", "hand-left", "belly", "hip-left", "thigh-left", "shin-left"]
};

/** The figure slot of a location or a coverage entry ({ type, side }). */
export const slotOf = (location) => (location.side ? `${locationKey(location.type)}-${location.side}` : locationKey(location.type));

/** The location of a figure slot, the reverse of slotOf: { type, side }. */
export function slotLocation(slot) {
  const [type, side = ""] = slot.split("-");
  return { type, side };
}

const FIGURE_SLOT_SET = new Set([...FIGURE_SLOTS.left, ...FIGURE_SLOTS.right]);

/**
 * How deep the Armor tab tints a part (0-1). With no aspect, by the layers that still protect it (MANNEQUIN_SHADES); with a damage aspect (a key of DAMAGE_ASPECTS, picked under the figure), by the protection against it, full at MANNEQUIN_PROTECTION_FULL.
 *
 * @param {{layers: number, protection: Object<string, number>}} part
 * @param {string} [aspect]
 */
export function partShade({ layers, protection }, aspect = "") {
  if (!aspect) return MANNEQUIN_SHADES[Math.min(Math.max(layers, 0), MANNEQUIN_LAYERS_MAX)] ?? 0;
  const value = Math.max(0, Number(protection[aspect]) || 0);
  return MANNEQUIN_SHADES[MANNEQUIN_LAYERS_MAX] * Math.min(1, value / MANNEQUIN_PROTECTION_FULL);
}

/** The box of one hit location: the layers 1 to ARMOR_LAYER_MAX with the pieces that cover it (hasLayers: whether any of them has one), and apart from them the pieces of layer 0 (natural armor). */
function boxOf(location, worn) {
  const covering = worn.filter(piece => coversLocation(piece.system.coverage, location.type, location.side))
    .map(piece => {
      const durability = durabilityAt(piece.system, location.type, location.side);
      return { id: piece.id, name: piece.name, layer: piece.system.layer ?? 0, durability, natural: durability === QUALITY_PERMANENT, destroyed: durability === 0, type: location.type, side: location.side };
    });
  return {
    ...location,
    slot: slotOf(location),
    // How deep the part is tinted on the figure (partShade): the number of layers that still protect it (natural armor, layer 0, is a layer too), at most MANNEQUIN_LAYERS_MAX.
    shade: Math.min(MANNEQUIN_LAYERS_MAX, new Set(covering.filter(piece => !piece.destroyed).map(piece => piece.layer)).size),
    natural: covering.filter(piece => piece.layer < 1),
    hasArmor: covering.some(piece => piece.layer >= 1 && piece.layer <= ARMOR_LAYER_MAX) || covering.some(piece => piece.layer < 1),
    hasLayers: covering.some(piece => piece.layer >= 1 && piece.layer <= ARMOR_LAYER_MAX),
    layers: Array.from({ length: ARMOR_LAYER_MAX }, (_, i) => ({ layer: i + 1, pieces: covering.filter(piece => piece.layer === i + 1) }))
  };
}

/**
 * @param {{id: string, name: string, type: string, side: string, b: number, e: number, p: number, f: number, notes: string}[]} locations the hit locations of the actor with their protection
 * @param {object[]} worn the armor pieces that are worn
 * @returns {{figure: boolean, slots: {slot: string, id: string, name: string}[], left: object[], right: object[], others: object[], loose: {id: string, name: string}[]}}
 *   left and right: the boxes of the locations with armor in the slots of FIGURE_SLOTS, top down; others: the boxes of locations the figure has no place for (an animal, a tail, a second head); figure: whether any location on the figure; slots: every location on the figure, with or without armor (the figure darkens the parts that are not in it); loose: the locations with no armor that have no part of the figure either (an animal's tail, a second head), which the Armor tab lists while the GM deletes locations
 */
export function armorDoll(locations, worn) {
  const placed = new Map();
  const others = [];
  for (const location of locations) {
    const box = boxOf(location, worn);
    if (FIGURE_SLOT_SET.has(box.slot) && !placed.has(box.slot)) placed.set(box.slot, box);
    else others.push(box);
  }
  // Only a location with armor has a box; the boxes stand one under the other from the top, in the order of the slots.
  const column = (names) => names.map(slot => placed.get(slot)).filter(box => box?.hasArmor);
  return {
    figure: placed.size > 0,
    slots: Array.from(placed, ([slot, box]) => ({ slot, id: box.id, name: box.name })),
    left: column(FIGURE_SLOTS.left),
    right: column(FIGURE_SLOTS.right),
    others: others.filter(box => box.hasArmor),
    loose: others.filter(box => !box.hasArmor).map(box => ({ id: box.id, name: box.name }))
  };
}

/**
 * The list under the figure, a reference of every piece the actor wears: its protection, its durability (the average of its locations and the one it started with), its weight and where it covers, with the places where it is destroyed.
 *
 * @param {object[]} pieces the armor items
 * @param {(entry: {type: string, side: string}) => string} placeName
 */
export function armorList(pieces, placeName) {
  return pieces.map(piece => ({
    id: piece.id,
    name: piece.name,
    natural: isNaturalArmor(piece.system),
    // A lasting "natural" armor made by a potion or an action (not the hide of the creature): the GM may delete it.
    ...(isNaturalArmor(piece.system) && !piece.system.natural && piece.system.layer !== 0 && { removable: true }),
    weight: piece.system.totalWeight ?? 0,
    protection: Object.keys(DAMAGE_ASPECTS).map(aspect => effectiveStat(piece.system, `protection.${aspect}`) ?? 0),
    original: piece.system.quality === QUALITY_PERMANENT ? null : (piece.system.originalQuality > 0 ? piece.system.originalQuality : piece.system.quality),
    current: averageDurability(piece.system),
    places: Array.from(piece.system.coverage ?? [], entry => ({ name: placeName(entry), destroyed: durabilityAt(piece.system, entry.type, entry.side) === 0 }))
  }));
}

/**
 * The mannequin of an armor piece's sheet: the figure slots the piece covers and the ones it can cover (offered by the coverage picker, or covered already). Null when none of them is on the figure (a piece made for an animal), so the sheet shows no figure.
 *
 * @param {{type: string, side?: string}[]|undefined} coverage the piece's coverage entries
 * @param {{type: string, side: string}[]} offered the entries the picker offers the wearer (rules/locations.mjs pickerEntries)
 * @returns {{covered: string[], present: string[]}|null}
 */
export function coverageFigure(coverage, offered) {
  const onFigure = (slots) => slots.filter(slot => FIGURE_SLOT_SET.has(slot));
  const covered = onFigure(splitBothSides(coverage).map(slotOf));
  const present = [...new Set([...onFigure(offered.map(slotOf)), ...covered])];
  return present.length ? { covered, present } : null;
}
