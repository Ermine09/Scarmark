/** The workbench: the hammer among the token tools of the scene (it opens the window of the controlled character, else of the user's own), and the buttons of the request cards a player sends the GM (the rest is helpers/crafting.mjs and sheets/workbench.mjs). */
import { addTokenTool } from "../helpers/token-tools.mjs";
import { controlledActor } from "../helpers/dice/shared.mjs";
import { wireRequestCard, warmFormulaLibrary } from "../helpers/crafting.mjs";
import { openWorkbench } from "../sheets/workbench.mjs";
import { warn } from "../helpers/notify.mjs";

/** The button: the workbench of the character the user controls and owns. */
function begin() {
  const actor = controlledActor();
  if (!actor?.isOwner) return warn("SCARMARK.Workbench.needCharacter");
  openWorkbench(actor);
}

/** Register the button and the request cards (when the module loads). */
export function registerWorkbench() {
  Hooks.on("getSceneControlButtons", controls => addTokenTool(controls, { name: "smWorkbench", title: "SCARMARK.Workbench.menu", icon: "fa-hammer", order: 92, onChange: begin }));
  Hooks.on("renderChatMessageHTML", wireRequestCard);
  // A few seconds after the world is ready, when nothing else is loading, read the formulas the window will want.
  Hooks.once("ready", () => globalThis.setTimeout(() => void warmFormulaLibrary(), 3000));
}
