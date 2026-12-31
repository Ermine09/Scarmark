/** Hooks on the items, actors and region behaviors that have actions: an "owned" action makes its effect transfer to the owner, a "carried" one keeps its effect on the character while the item is carried, and the names of the compendium entries the actions name are remembered (helpers/item-actions.mjs). */
import { syncOwnedEffects, queueCarriedSync, pruneCarriedEffects, rememberEntryNames } from "../helpers/item-actions.mjs";
import { ACTION_ENTRY_TYPE } from "../config/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { onCanvasDrop } from "../helpers/trap-drop.mjs";

/** The actions of a document changed: bring the remembered entry names in step and, for an item, its owned effects. A library effect an action picks is used as it is, by its uuid: the item carries no copy (since the effects rework, an item has actions, not effects for others). */
async function syncActions(document) {
  if (document.documentName === "Item" && document.type !== ACTION_ENTRY_TYPE) await syncOwnedEffects(document);
  await rememberEntryNames(document);
}

/** An entry of the action compendium lives in a compendium or the Items directory; it is not put on a character (it would only sit there, doing nothing). */
function refuseCarriedEntry(item) {
  if (item.type !== ACTION_ENTRY_TYPE || !item.parent) return;
  warn("SCARMARK.Action.noEntryItems");
  return false;
}

/** The fields of an item that decide whether its carried actions put their effect on the character. */
const CARRIED_FIELDS = ["system.carried", "system.container", "system.actions"];

/** An item of an actor came, went or changed what counts for its carried actions: sync that actor's carried effects, on the client that made the change. A change of form moves items and effects together and syncs both sheets once when it is done (helpers/forms.mjs), so what it does piece by piece is not synced: the sync would remove effects the change is moving. */
function carriedChanged(item, userId, options, changes = null) {
  if (userId !== game.user.id || item.parent?.documentName !== "Actor" || options?.scarmarkForm) return;
  if (changes && !CARRIED_FIELDS.some(path => foundry.utils.hasProperty(changes, path))) return;
  queueCarriedSync(item.parent);
}

/** How often the carried effects are checked for ones whose item is gone (milliseconds). */
const CARRIED_PRUNE_INTERVAL = 60_000;

/** Register the hooks (called when the module loads). */
export function registerActionHooks() {
  Hooks.on("preCreateItem", refuseCarriedEntry);
  // An item with "placed" actions (a trap) dragged from an inventory onto the map is placed there.
  Hooks.on("dropCanvasData", onCanvasDrop);
  Hooks.on("createItem", (item, options, userId) => carriedChanged(item, userId, options));
  Hooks.on("deleteItem", (item, options, userId) => carriedChanged(item, userId, options));
  Hooks.on("updateItem", (item, changes, options, userId) => carriedChanged(item, userId, options, changes));
  // An actor made with its items (a copy, an import) fires no createItem for them.
  Hooks.on("createActor", (actor, options, userId) => {
    if (userId === game.user.id) queueCarriedSync(actor);
  });
  // A safety net for what no hook saw: at start and then every minute the effects of items that are gone or not carried are taken away.
  Hooks.once("ready", () => {
    const prune = () => pruneCarriedEffects().catch(err => console.error("Scarmark | pruning the carried effects failed", err));
    prune();
    setInterval(prune, CARRIED_PRUNE_INTERVAL);
  });
  for (const hook of ["updateItem", "updateActor", "updateRegionBehavior"]) {
    // Only the client that made the change syncs the effects (it is the one with permission and the others would repeat it).
    Hooks.on(hook, (document, changes, options, userId) => {
      if (userId !== game.user.id || !foundry.utils.hasProperty(changes, "system.actions")) return;
      syncActions(document).catch(err => console.error("Scarmark | syncing the actions of a document failed", err));
    });
  }
}
