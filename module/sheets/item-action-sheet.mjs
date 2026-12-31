/** Sheet of an action compendium entry: its icon and name, and its list of actions. */
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { headerPart, actionEntryPart } from "./item-layout.mjs";
import { syncChildrenOf } from "../helpers/library-sync.mjs";

/** Make every copy of this entry, anywhere in the world, identical to it again (shows what would change first). */
function onSyncChildren() {
  return syncChildrenOf(this.document);
}

/**
 * Action sheet: an entry of the action compendium is a named list of actions (one, or a bundle of several: "Full bath" adds "is freshly shaved", "is combed" and "smells nice"). The sheet shows the icon and the name, then the Actions panel of the entry: names, switches, bins and Add; a click on a name opens the action's window. The + Add menu of any other Actions panel offers the entry and copies all its actions (rules/actions.mjs actionsFromEntry), and Update from library / Synchronize children keep the copies the same. An entry has no Effects tab: its add-effect actions name library effects.
 */
export default class ScarmarkActionSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["action"],
    position: { width: 480, height: 360 },
    actions: { syncChildren: onSyncChildren }
  };

  static TABS = {};

  static PARTS = { header: headerPart(), actions: actionEntryPart() };

}
