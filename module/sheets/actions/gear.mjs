/** Sheet actions of the gear and container lists: add, edit, delete, carry, store, take out, unpack. Called by ApplicationV2 with the sheet as `this`. */
import { storeIntoContainer, unpackItem } from "../../helpers/inventory.mjs";
import { wearArmor, takeOffArmor } from "../../helpers/armor-wearing.mjs";
import { equipWeapon, unequipWeapon } from "../../helpers/weapon-equipping.mjs";
import { canBeConcealed } from "../../rules/index.mjs";
import { addItem, openItem, deleteItem, ejectItem, rowItemAction } from "./item-rows.mjs";

/** The data-action handlers of the gear lists, by action name. */
export const GEAR_ACTIONS = {
  addGear: addItem("SCARMARK.Gear.new", { type: "gear" }, { type: "gear", rune: false }),
  /** A rune is gear flagged as a rune, with its artifact on. */
  addRune: addItem("SCARMARK.Gear.newRune", { type: "gear", system: { rune: true, artifact: { active: true, class: 1 } } }, { type: "gear", rune: true }),
  addConsumable: addItem("SCARMARK.Potion.new", { type: "potion" }, { type: "potion" }),
  addWeapon: addItem("SCARMARK.Weapon.new", { type: "weapon" }),
  addMissile: addItem("SCARMARK.Missile.new", { type: "missile" }),
  addArmor: addItem("SCARMARK.Armor.new", { type: "armor" }),
  /** A blueprint or a formula the character owns: the Add menu offers the Formulas compendium. */
  addFormula: addItem("SCARMARK.Formula.new", { type: "formula" }),
  addContainer: addItem("SCARMARK.Container.new", { type: "container" }),
  editGear: openItem,
  wearArmor: rowItemAction(wearArmor),
  takeOffArmor: rowItemAction(takeOffArmor),
  equipWeapon: rowItemAction(equipWeapon),
  unequipWeapon: rowItemAction(unequipWeapon),
  toggleConcealed: rowItemAction((actor, item) => (canBeConcealed(item) ? item.update({ "system.concealed": !item.system.concealed }) : undefined)),
  deleteGear: deleteItem,
  toggleCarried: rowItemAction((actor, item) => item.update({ "system.carried": !item.system.carried })),
  /** Store the row's item into a container chosen in a dialog. */
  storeItem: rowItemAction(storeIntoContainer),
  ejectItem,
  /** Take the row's item out of its container, or empty the row's container. */
  unpackItem: rowItemAction(unpackItem)
};
