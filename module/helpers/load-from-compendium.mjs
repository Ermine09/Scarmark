/** "Load from compendium" on an effect: find the library effect of the same name (one name, one library effect, rules/effect-names.mjs), show it as its tooltip, and on Yes make this effect the same as it (the same refresh as syncing the children, rules/library-sync.mjs effectRefresh: a running countdown and the flags the system keeps stay). */
import { effectRefresh, planActionRefresh, planRelinks, kindOf, getPath } from "../rules/index.mjs";
import { libraryEffectOf } from "./effect-names.mjs";
import { effectTooltipHtml, actionTooltipHtml } from "./item-tooltip.mjs";
import { loadEntry, loadLibrary, ownCopiesOf } from "./library-sync.mjs";
import { warn, fail } from "./notify.mjs";
import { askYesNo } from "./confirm.mjs";

/**
 * @param {ActiveEffect} effect the effect on a character or an item
 * @returns {Promise<boolean>} whether the effect was changed
 */
export async function loadEffectFromCompendium(effect) {
  if (!effect) return false;
  const found = libraryEffectOf(effect);
  const parent = found ? await fromUuid(found.uuid) : null;
  if (!parent) {
    warn("SCARMARK.Compendium.loadNone", { name: effect.name });
    return false;
  }
  if (parent.uuid === effect.uuid) return false;
  const plan = effectRefresh(effect._source, parent.toObject());
  if (plan.status === "same") {
    ui.notifications.info(game.i18n.format("SCARMARK.Compendium.loadSame", { name: effect.name, pack: found.pack.metadata.label }));
    return false;
  }
  const yes = await askYesNo({
    title: game.i18n.format("SCARMARK.Compendium.loadTitle", { name: effect.name }),
    text: game.i18n.format("SCARMARK.Compendium.loadQuestion", { name: effect.name, pack: found.pack.metadata.label }),
    html: effectTooltipHtml(parent.toObject())
  });
  if (!yes) return false;
  try {
    await effect.update(plan.update);
    return true;
  } catch (error) {
    fail("loading an effect from a compendium", "SCARMARK.Compendium.failed", error);
    return false;
  }
}

/**
 * "Load from compendium" on an action: find the action compendium entry the action is a copy of (the one it remembers, else the single entry that has an action of its name and kind, which loading then records as its link), show what the action would become as its tooltip, and on Yes make it the same as its parent (the same refresh as Update from library, rules/library-sync.mjs planActionRefresh: the action keeps its own id, and its switch and target stay as the rules for a copy say).
 *
 * @param {foundry.abstract.Document} document the item, actor or region behavior that holds the action
 * @param {string} path the data path of the list ("system.actions")
 * @param {number} index the index of the action in that list
 * @returns {Promise<boolean>} whether the action was changed
 */
export async function loadActionFromCompendium(document, path, index) {
  const stored = foundry.utils.deepClone(getPath(document._source ?? document, path) ?? []);
  const action = stored[index];
  if (!action) return false;
  const name = action.name || game.i18n.localize("SCARMARK.Action.unnamed");
  let linked = false;
  if (!action.source) {
    const [relink] = planRelinks([action], await loadLibrary(), kindOf);
    if (relink?.status !== "link") {
      warn(relink?.status === "ambiguous" ? "SCARMARK.Compendium.loadActionAmbiguous" : "SCARMARK.Compendium.loadActionNone", { name });
      return false;
    }
    stored[index] = { ...action, source: relink.source, sourceId: relink.sourceId };
    linked = true;
  }
  const { source } = stored[index];
  const entry = await loadEntry(source);
  const plan = planActionRefresh(stored, uuid => (uuid === source ? entry : null), ownCopiesOf(document))[index];
  if (plan.status === "noEntry" || plan.status === "noAction") {
    warn("SCARMARK.Compendium.loadActionNone", { name });
    return false;
  }
  if (plan.status === "same") {
    // Matched by name and already identical: only remember the link.
    if (linked) await document.update({ [path]: stored });
    ui.notifications.info(game.i18n.format("SCARMARK.Compendium.loadActionSame", { name, entry: entry.name }));
    return linked;
  }
  const yes = await askYesNo({
    title: game.i18n.format("SCARMARK.Compendium.loadTitle", { name }),
    text: game.i18n.format("SCARMARK.Compendium.loadActionQuestion", { entry: entry.name }),
    html: actionTooltipHtml(plan.next, document, stored)
  });
  if (!yes) return false;
  try {
    stored[index] = plan.next;
    await document.update({ [path]: stored });
    return true;
  } catch (error) {
    fail("loading an action from a compendium", "SCARMARK.Compendium.failed", error);
    return false;
  }
}
