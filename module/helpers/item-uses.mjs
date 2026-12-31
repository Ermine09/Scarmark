/** Spending the uses of an item (a wand, honing oil): one use less, one item taken out of a stack, and Usable unticked when nothing is left. The rules are pure (rules/uses.mjs); this file writes the documents. */
import { afterUse, stackSignature } from "../rules/index.mjs";
import { runLocked, isStackable, stackCopyOf, restoreQuantity, repack } from "./inventory.mjs";

/**
 * preUpdateItem: Uses left saved as 0 means nothing is left of the item, so the same update unticks Usable. The item stays (an empty bottle); it is not deleted.
 */
export function emptyOnZeroUses(item, changes) {
  // Only gear has uses.
  if (item.type !== "gear" || foundry.utils.getProperty(changes, "system.uses") !== 0) return;
  foundry.utils.setProperty(changes, "system.usable", false);
}

/**
 * Take one item out of a stack with `plan.uses` left (it joins an identical partly used item of the actor when there is one, otherwise it becomes a new item); the stack keeps the rest. Undoes the first step if the second fails.
 */
async function splitOffUsed(actor, item, plan) {
  const quantity = Number(item.system.quantity);
  const copy = stackCopyOf(item, 1);
  copy.system.uses = plan.uses;
  const signature = stackSignature(copy);
  const peer = actor.items.find(i => i.id !== item.id && isStackable(i) && i.name === copy.name
    && (i.system.container ?? "") === (copy.system.container ?? "") && Number(i.system.quantity) > 0 && stackSignature(i.toObject()) === signature);

  await item.update({ "system.quantity": quantity - 1 });
  try {
    if (peer) await peer.update({ "system.quantity": Number(peer.system.quantity) + 1 }, repack());
    else await actor.createEmbeddedDocuments("Item", [copy]);
  } catch (error) {
    await restoreQuantity(item, quantity, "use split");
    throw error;
  }
}

/**
 * Spend one use of an item (see rules/uses.mjs afterUse): nothing for an unlimited item, one use less for a single item, and for a stack of several one item is taken out with one use less. The last use of an item deletes it (one of a stack just leaves the stack). Call this after the use has finished.
 */
export async function spendUse(item) {
  const plan = afterUse({ quantity: item.system.quantity, uses: item.system.uses });
  const actor = item.parent?.documentName === "Actor" ? item.parent : null;
  if (plan.kind === "none") return;
  if (plan.kind === "remove") return item.delete();
  if (plan.kind === "shrink") return item.update({ "system.quantity": Number(item.system.quantity) - 1 });
  if (plan.kind === "decrement" || !actor) return item.update({ "system.uses": plan.uses });
  return runLocked([actor], () => splitOffUsed(actor, item, plan));
}
