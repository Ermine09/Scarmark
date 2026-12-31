/** The Action Card of a run as a macro sees it (`actionCard`): the chat card the actions of the run posted, which a macro can add text or HTML to without a second chat message. Documented in docs/MACRO_API.md. */
import { withAppended } from "../../view/action-card.mjs";
import { cardHtml, cardLine, speak } from "../chat.mjs";
import { esc } from "../escape.mjs";

/**
 * @param {object} options
 * @param {ChatMessage|null} options.message the card the run posted (its first card), or null when it posted none
 * @param {Actor|null} options.actor who speaks when the card has to be made (a run that posted nothing)
 * @param {string} options.alias the speaker when there is no actor
 * @returns {{message: ChatMessage|null, appendText: (text: string) => Promise<void>, appendHTML: (html: string) => Promise<void>}} the appends run one after the other, in the order they were called, even when the macro does not wait for each; a card that does not exist yet is made by the first one
 */
export function createActionCard({ message = null, actor = null, alias = "" }) {
  let card = message;
  let queue = Promise.resolve();
  const append = (html) => {
    const done = queue.then(async () => {
      if (card) await card.update({ content: withAppended(card.content, html) });
      else card = await speak(actor, cardHtml({ body: html }), { alias });
    });
    // A failed append is reported to the macro that made it, and does not stop the next ones.
    queue = done.catch(() => {});
    return done;
  };
  return {
    get message() { return card; },
    /** Add a line of text; it is HTML-escaped. */
    appendText: (text) => append(cardLine(esc(String(text ?? "")))),
    /** Add HTML as it is: for macros you trust. */
    appendHTML: (html) => append(String(html ?? ""))
  };
}
