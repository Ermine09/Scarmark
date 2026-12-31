/** Dropped items on the map (helpers/piles.mjs): which items can be dropped and how a pile of them looks. Pure data. */

/** The item types that can be dropped on the map: what a character carries (a container goes with its contents). Skills, traits, spells, injuries and the like are not objects. */
export const DROP_ITEM_TYPES = ["gear", "potion", "weapon", "missile", "armor", "container"];

/** The name of the Actors folder the pile actors go in (made when the first item is dropped). */
export const PILE_FOLDER_NAME = "Dropped items";

/** The picture of a pile that holds more than one thing (a core Foundry icon). */
export const PILE_BAG_IMG = "icons/svg/item-bag.svg";

/** The light sources that can be put down lit (the macros Drop a Candle / Torch / Lantern, helpers/light-drop.mjs): the names of the container actor that lies on the map, the Czech one first. Either name, or the English original kept by the Czech translation, finds it. */
export const LIGHT_DROP_ACTORS = {
  candle: ["Odhozená svíce", "Dropped Candle"],
  torch: ["Odhozená pochodeň", "Dropped Torch"],
  lantern: ["Odhozená lucerna", "Dropped Lantern"]
};
