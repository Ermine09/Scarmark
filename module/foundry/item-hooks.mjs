/** Hooks on items: the container of an item dropped onto an actor, a stack that reaches quantity 0 goes, and Uses left 0 unticks Usable. */
import { clearStaleContainer, removeUsedUpStack } from "../helpers/inventory.mjs";
import { emptyOnZeroUses } from "../helpers/item-uses.mjs";

/** Register the item hooks (called when the module loads). */
export function registerItemHooks() {
  // An item dropped onto an actor from a container of another actor must not keep pointing at that container.
  Hooks.on("preCreateItem", clearStaleContainer);

  // A stack of gear, weapons, missiles or armor saved with quantity 0 goes (money left after a purchase, the last arrow).
  Hooks.on("updateItem", removeUsedUpStack);

  // Uses left saved as 0: nothing is left of the item, so Usable is unticked in the same update (the item stays).
  Hooks.on("preUpdateItem", emptyOnZeroUses);
}
