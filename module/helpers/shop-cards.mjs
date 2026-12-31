/**
 * The buttons of the chat cards a shop sends the GM (the bargain and the barter proposal): only a GM sees them, the answer is made by the function of the card, and a card that is answered shows what was done instead of the buttons.
 */
import { SYSTEM_ID } from "../constants.mjs";
import { cardLine } from "./chat.mjs";
import { esc } from "./escape.mjs";

/** The attribute of a button of these cards: its value is what the GM chose. */
const SHOP_BUTTON = "data-sm-shop";

/** The buttons of a card, as HTML (`actions` are the words of the buttons: { action: label }). */
export const shopButtons = (actions) => Object.entries(actions).map(([action, label]) => `<button type="button" ${SHOP_BUTTON}="${action}">${esc(label)}</button>`).join("");

/**
 * Wire one card (renderChatMessageHTML).
 *
 * @param {ChatMessage} message
 * @param {HTMLElement} element
 * @param {{flagKey: string, answer: function(ChatMessage, object, string): Promise, mayAnswer?: function(object): boolean, doneLine?: function(object): string, attribute?: string, emphasize?: boolean}} options `answer` runs when a button is pressed (the flag is read again each time); `mayAnswer` says who sees the buttons (default: the GM); `doneLine` is the text shown once the card is answered, for a card whose text is not written again (in italics unless `emphasize` is false); `attribute` is the data attribute of the buttons (default data-sm-shop, see shopButtons)
 */
export function wireShopCard(message, element, { flagKey, answer, mayAnswer = () => game.user.isGM, doneLine, attribute = SHOP_BUTTON, emphasize = true }) {
  const flag = message.getFlag(SYSTEM_ID, flagKey);
  if (!flag || !(element instanceof HTMLElement) || element.dataset.smShopWired === flagKey) return;
  element.dataset.smShopWired = flagKey;
  if (flag.done && doneLine) {
    element.querySelector(".card-buttons")?.remove();
    element.querySelector(".scarmark-card")?.insertAdjacentHTML("beforeend", cardLine(emphasize ? `<em>${esc(doneLine(flag))}</em>` : esc(doneLine(flag))));
    return;
  }
  if (!mayAnswer(flag)) return void element.querySelector(".card-buttons")?.remove();
  element.addEventListener("click", (event) => {
    const action = event.target.closest?.(`[${attribute}]`)?.getAttribute(attribute);
    if (!action) return;
    event.preventDefault();
    answer(message, message.getFlag(SYSTEM_ID, flagKey), action);
  });
}
