/** The "run macro" actions: run a macro as the character that acts. */
import { listMacros } from "../macros.mjs";
import { refuse, DONE } from "./shared.mjs";
import { resolveEntry } from "./entries.mjs";

/** One macro action, run as `actor`. The macro gets what a macro of Foundry gets (`actor`, `speaker`), `item`, the document that has the action (an item, a chest), and `actionCard`, the card the run posted, to add text or HTML to (docs/MACRO_API.md). A macro the user may not run, or one that is gone, is reported. */
export async function macroAction({ item, actionCard }, action, actor) {
  const macro = await resolveEntry(item, action, action.macro, async () => (await listMacros()).flatMap(group => group.entries));
  if (!macro) return refuse("SCARMARK.Action.macroMissing", { item: item.name });
  if (macro.canUserExecute?.(game.user) === false) return refuse("SCARMARK.Action.macroNotAllowed", { macro: macro.name });
  await macro.execute({ actor, speaker: ChatMessage.getSpeaker({ actor }), item, actionCard });
  return DONE;
}
