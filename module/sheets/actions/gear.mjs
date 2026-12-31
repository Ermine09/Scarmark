/** Sheet actions of the gear and container lists: add, edit, delete, carry, store, take out, unpack. Called by ApplicationV2 with the sheet as `this`. */
import { storeIntoContainer, unpackItem } from "../../helpers/inventory.mjs";
import { addItem, openItem, deleteItem, ejectItem, rowItemAction } from "./item-rows.mjs";

/** The data-action handlers of the gear lists, by action name. */
export const GEAR_ACTIONS = {
  addGear: addItem("SCARMARK.Gear.new", { type: "gear" }),
  /** A rune is gear flagged as a rune, with its artifact on. */
  addRune: addItem("SCARMARK.Gear.newRune", { type: "gear", system: { rune: true, artifact: { active: true, class: 1 } } }),
  addWeapon: addItem("SCARMARK.Weapon.new", { type: "weapon" }),
  addMissile: addItem("SCARMARK.Missile.new", { type: "missile" }),
  addArmor: addItem("SCARMARK.Armor.new", { type: "armor" }),
  addContainer: addItem("SCARMARK.Container.new", { type: "container" }),
  editGear: openItem,
  deleteGear: deleteItem,
  toggleCarried: rowItemAction((actor, item) => item.update({ "system.carried": !item.system.carried })),
  /** Store the row's item into a container chosen in a dialog. */
  storeItem: rowItemAction(storeIntoContainer),
  ejectItem,
  /** Take the row's item out of its container, or empty the row's container. */
  unpackItem: rowItemAction(unpackItem)
};
