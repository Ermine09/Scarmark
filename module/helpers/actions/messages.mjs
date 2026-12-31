/** The "send message" actions: a text posted to the chat in the card of the item. */
import { ACTION_RESULTS, ACTION_TRIGGERS } from "../../config/index.mjs";
import { fillMessage } from "../../rules/index.mjs";
import { addCard, DONE, SKIPPED } from "./shared.mjs";
import { speak } from "../chat.mjs";
import { esc } from "../escape.mjs";
import { gmIds } from "../gm-relay.mjs";

/** One "send message" action: its text goes into the card of the run ("<actor> used <item>. <message>"). `{character}` in the text is the name of the character the actions act as, `{item}` the name of the item or container actor that has the action ("Watch your step, {character}! {item} is old."). A message with two forms (messageForms) says the one of the character's gender. */
export function messageAction({ trigger, run, item }, action, actor) {
  const { verb, plain } = ACTION_TRIGGERS[trigger] ?? {};
  if (!verb && !plain) return SKIPPED;   // a trigger with no moment to speak at (owned)
  const message = fillMessage(action.message, { character: actor.name, item: item.name, gender: actor.system?.gender, forms: action.messageForms === true });
  if (action.messageSecret === true) {
    // "To the GM only": a whisper to every GM instead of a line of the shared card (the card still says what the character did). Counts as nothing done, so a run that only whispers still announces itself.
    run.after.push(() => speak(actor, `<p><strong>${esc(game.i18n.localize("SCARMARK.Action.secretTitle"))}:</strong> ${esc(message)}</p>`, { whisper: gmIds() })
      .catch(error => console.warn("Scarmark | could not whisper the note to the GM", error)));
    return SKIPPED;
  }
  addCard(run, ACTION_RESULTS.message, { message });
  return DONE;
}
