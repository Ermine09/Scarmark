/** The context of the betting dialog (templates/dialogs/betting.hbs): the static part of the dialog; showStakes fills in the numbers as the player changes them. */
import { COIN_KINDS, moneyWords } from "./challenge-purse.mjs";

/** At most this many stake tiles stand side by side. */
const MAX_COLUMNS = 3;

/**
 * @param {{ prompt: string, stakes: {title: string, note: string}[], mode?: string, ante?: number, pot?: boolean }} request as askRequest checked it
 * @param {number|null} purse the coins of the betting character in pfennigs, null when this user does not own it
 */
export function bettingContext(request, purse) {
  return {
    prompt: request.prompt,
    purse: purse === null ? "" : moneyWords(purse),
    ante: request.mode === "money" ? moneyWords(request.ante) : "",
    itemsMode: request.mode === "items",
    pot: Boolean(request.pot),
    columns: bettingColumns(request.stakes.length),
    coinKinds: COIN_KINDS.map(kind => ({ label: game.i18n.localize(`SCARMARK.Challenge.${kind.key}`) })),
    stakes: request.stakes.map((cell, index) => ({ index, title: cell.title, note: cell.note }))
  };
}

/** How many stake tiles stand in one row; also sets the width of the dialog. */
export const bettingColumns = (count) => Math.min(MAX_COLUMNS, count);
