/** Putting armor on and taking it off (the Gear tab and the Armor tab). */
import { splitOneUnit } from "./inventory.mjs";
import { isWornArmor } from "./combat/armor.mjs";
import { warn } from "./notify.mjs";
import { isNaturalArmor, layerConflicts } from "../rules/index.mjs";

/** Put a piece on: it is carried, in no container and worn. Of a stack, one unit is split off and put on; the others stay in the inventory. A piece whose layer is taken on one of its locations stays off, with a warning naming what is in the way. */
export async function wearArmor(actor, item) {
  const worn = Array.from(actor.items).filter(other => other.id !== item.id && isWornArmor(actor, other));
  const inTheWay = layerConflicts(item.system, worn);
  if (inTheWay.length) {
    warn("SCARMARK.ArmorTab.layerTaken", { name: item.name, other: inTheWay.map(other => other.name).join(", ") });
    return;
  }
  const piece = await splitOneUnit(actor, item.id);
  if (piece) await piece.update({ "system.worn": true, "system.carried": true, "system.container": "" }, { scarmarkWear: true });
}

/** Take a piece off: it stays carried, in the inventory. Natural armor stays. */
export async function takeOffArmor(actor, item) {
  if (!isNaturalArmor(item.system)) await item.update({ "system.worn": false });
}
