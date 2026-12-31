/** Hooks on items: the container of an item dropped onto an actor, a stack that reaches quantity 0 goes, and Uses left 0 unticks Usable. */
import { clearStaleContainer, removeUsedUpStack, refuseDeepNesting, refuseOverfilling } from "../helpers/inventory.mjs";
import { emptyOnZeroUses } from "../helpers/item-uses.mjs";
import { registerToxicityHooks } from "./toxicity-effect.mjs";
import { isProtectedItem, isNaturalWeapon, startsOff, putsAway } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { addSkills } from "../helpers/skills.mjs";
import { convertCreationData } from "./skill-migration.mjs";

/** preCreateItem: a saved region (an item of type region) is not put on an actor. */
export function refuseRegionOnActor(item) {
  if (item.type !== "region" || item.parent?.documentName !== "Actor") return true;
  warn("SCARMARK.Region.notOnActor");
  return false;
}

/** preCreateItem: no new skill item (skills are the list of config/skills.mjs since 1.2.0). An old skill item dropped onto an actor gives the actor that skill of the list instead; anything else is refused. */
function refuseSkillItem(item) {
  if (item.type !== "skill") return true;
  const actor = item.parent?.documentName === "Actor" ? item.parent : null;
  const converted = actor && ("skills" in actor.system) ? convertCreationData({ items: [item.toObject()] }) : null;
  if (converted) addSkills(actor, Object.keys(converted.system.skills));
  else warn("SCARMARK.Skill.notAnItem");
  return false;
}

/** The field that says an item is in use, by item type: armor is worn, a weapon or a missile is equipped. */
const IN_USE_FIELDS = { armor: "worn", weapon: "equipped", missile: "equipped" };

/** preCreateItem: armor, weapons and missiles that arrive on an actor (looted, bought, stolen, added) go into the inventory; a part of the body does not. An actor that is created or imported with its items keeps them as they are: no hook runs for those items. */
export function takeOffNewItem(item, data, options) {
  const field = IN_USE_FIELDS[item.type];
  // A piece that changes sheets with its character (a change of form, `scarmarkForm`) keeps being worn or equipped.
  if (!field || options?.scarmarkForm || item.parent?.documentName !== "Actor") return;
  if (item.type === "armor" ? startsOff(item.system) : !isNaturalWeapon(item)) item.updateSource({ [`system.${field}`]: false });
}

/** preUpdateItem: armor, a weapon or a missile that is put away (or brought back) is not in use. Putting it on or equipping it says so with the option `scarmarkWear`. */
export function takeOffItemPutAway(item, changes, options) {
  const field = IN_USE_FIELDS[item.type];
  if (!field || options?.scarmarkWear) return;
  const system = foundry.utils.getProperty(changes, "system");
  if (system && putsAway(item._source.system, system)) foundry.utils.setProperty(changes, `system.${field}`, false);
}

/** Register the item hooks (called when the module loads). */
export function registerItemHooks() {
  registerToxicityHooks();
  // An item dropped onto an actor from a container of another actor must not keep pointing at that container.
  Hooks.on("preCreateItem", clearStaleContainer);

  Hooks.on("preCreateItem", takeOffNewItem);
  Hooks.on("preUpdateItem", takeOffItemPutAway);

  // An old skill item, a natural weapon or natural armor cannot be deleted by a player, only by a GM (rules/loot.mjs isProtectedItem). A move to another character is refused in containerTransfer.
  Hooks.on("preDeleteItem", (item) => {
    if (game.user.isGM || item.parent?.documentName !== "Actor" || !isProtectedItem(item)) return true;
    warn("SCARMARK.Inventory.protected");
    return false;
  });

  // A container goes into another container only once (a pouch in a backpack, no purse in the pouch).
  Hooks.on("preUpdateItem", refuseDeepNesting);

  // Nothing goes into a container that has no room for it.
  Hooks.on("preUpdateItem", refuseOverfilling);

  // Skills are not items any more.
  Hooks.on("preCreateItem", refuseSkillItem);

  // A saved region is an entry of a compendium, not something a character carries.
  Hooks.on("preCreateItem", refuseRegionOnActor);

  // A stack of gear, weapons, missiles or armor saved with quantity 0 goes (money left after a purchase, the last arrow).
  Hooks.on("updateItem", removeUsedUpStack);

  // Uses left saved as 0: nothing is left of the item, so Usable is unticked in the same update (the item stays).
  Hooks.on("preUpdateItem", emptyOnZeroUses);
}
