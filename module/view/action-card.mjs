/**
 * The sentence of an action card, put together from a verb and a result so every kind of action says it the same way: "<actor> used <item>. <result>", with " on <target>" after the item when the item is used on one ("Mara used Whetstone on Knife. Knife is now Sharpened."). A trigger with no verb (config/actions.mjs `plain`: a region behavior) says only the result: "Watch your step, Mara!". Pure: the text comes through `format`.
 */
import { INJURY_SEVERITIES, VITAL_STATES } from "../config/index.mjs";
import { severityKey, isSuccess, vitalStateKey } from "../rules/index.mjs";

/**
 * @param {(key: string, data: object) => string} format the translator, a lang key formatted with values
 * @param {{verb: string|null, actor: string, item: string, on?: string|null}} who `verb` is the lang key of the trigger ("{actor} used {item}"), or null for a card of only the result; `on` the name of the one the item is used on
 * @param {string} [result] the lang key of what happened; without one the card is only the verb ("Mara used Whetstone.")
 * @param {object} [data] the values of the result ({ target, effect, message }); its `target` also fills the verb of a weapon that wounds
 * @returns {string} "" when there is neither a verb nor a result
 */
export function actionCardText(format, { verb, actor, item, on = null }, result = "", data = {}) {
  if (!verb) return result ? format(result, data) : "";
  const said = format(verb, { actor, item, target: on ?? data.target ?? "" });
  const lead = on ? format("SCARMARK.Action.verbOn", { verb: said, target: on }) : said;
  return result ? format("SCARMARK.Action.cardLine", { verb: lead, result: format(result, data) }) : format("SCARMARK.Action.cardVerbOnly", { verb: lead });
}

/**
 * The entries of a card with the words before the dice: at each depth the lines come first, then every test block followed by what waited for it (the entries one step deeper, put in order the same way), so a test never comes before the text of its own trigger. Pure: returns a new list.
 *
 * @param {{type: string, depth: number}[]} entries the lines, blocks and limits of a trace, in the order they happened
 * @param {number} [depth] the depth being ordered
 */
export function textFirst(entries, depth = 0) {
  const heads = [];
  for (const entry of entries) {
    if (entry.depth <= depth || !heads.length) heads.push({ entry, below: [] });
    else heads.at(-1).below.push(entry);
  }
  const lines = heads.filter(head => head.entry.type !== "block");
  const blocks = heads.filter(head => head.entry.type === "block");
  return [...lines.flatMap(head => [head.entry, ...textFirst(head.below, depth + 1)]), ...blocks.flatMap(head => [head.entry, ...textFirst(head.below, depth + 1)])];
}

/**
 * The pieces of the one card of a run, in the order they happened: a text (`text`, escaped by the caller) or the HTML of a test block (`html`), each with its `depth` (0 for the actions of the trigger, 1 for the ones that waited for a test of the trigger, ...). The first line is the whole sentence ("Mara used Whetstone on Knife. Knife is now Sharpened."), the lines after it only their result; a run whose first piece is a test, or that has no line, starts with the verb alone ("Mara used Whetstone."), and a run with nothing to show has no pieces unless the trigger announces itself. A trigger with no verb (a region behavior) has only the results.
 *
 * @param {(key: string, data: object) => string} format the translator
 * @param {{verb: string|null, actor: string, item: string}} who the trigger's verb and the names
 * @param {object[]} trace what the run did (helpers/actions/shared.mjs newRun)
 * @param {{announces?: boolean, inOrder?: boolean}} [options] whether the trigger says "<actor> used <item>." when nothing else is said; `inOrder` keeps the words where they happened, after their test (a trap), instead of before every test
 * @returns {{text?: string, html?: string, depth: number}[]}
 */
export function runCardPieces(format, { verb, actor, item }, trace, { announces = false, inOrder = false } = {}) {
  const entries = trace.filter(entry => entry.type === "line" || entry.type === "block" || entry.type === "limit");
  const shown = inOrder ? entries : textFirst(entries);
  if (!shown.length && !announces) return [];
  const first = shown[0];
  const pieces = [];
  if (verb && first?.type !== "line") pieces.push({ text: actionCardText(format, { verb, actor, item }), depth: 0 });
  for (const entry of shown) {
    if (entry.type === "block") pieces.push({ html: entry.html, depth: entry.depth });
    else if (entry.type === "limit") pieces.push({ text: format("SCARMARK.Action.chainLimit", { depth: entry.depth - 1 }), depth: entry.depth });
    else pieces.push({ text: entry === first ? actionCardText(format, { verb, actor, item, on: entry.on }, entry.result, entry.data) : format(entry.result, entry.data), depth: entry.depth });
  }
  return pieces.filter(piece => piece.html || piece.text);
}

/**
 * What each action of a run did, for the tooltip of its card: one entry per action that was tried ({ name, kind, status, level, depth }) and one where a chain was cut off ({ limit: true, depth }). Null for a run with no chain and no test: its card says everything.
 *
 * @param {object[]} trace what the run did
 * @returns {object[]|null}
 */
export function chainOfTrace(trace) {
  const entries = trace.filter(entry => entry.type === "action" || entry.type === "limit");
  if (!entries.some(entry => entry.depth > 0 || entry.level)) return null;
  return entries.map(entry => (entry.type === "limit" ? { limit: true, depth: entry.depth } : { name: entry.name, kind: entry.kind, status: entry.status, ...(entry.level ? { level: entry.level } : {}), depth: entry.depth }));
}

/**
 * The rows of the tooltip of a card with a chain: one per action, indented by its depth, with what came of it: the outcome of a test, or done, not done, nothing to do, failed, after the card; and where the chain was cut off.
 *
 * @param {object[]} chain what chainOfTrace kept
 * @param {{t: (key: string, data?: object) => string, kindLabel: (kind: string) => string}} context the translator and the label of a kind
 * @returns {{depth: number, name: string, detail: string, tone: string}[]}
 */
export function chainRows(chain, { t, kindLabel }) {
  return (chain ?? []).map(entry => {
    if (entry.limit) return { depth: entry.depth, name: t("SCARMARK.Action.chainLimitShort"), detail: "", tone: "danger" };
    const name = entry.name || kindLabel(entry.kind);
    if (entry.level) return { depth: entry.depth, name, detail: t(`SCARMARK.CombatAuto.level.${entry.level}`), tone: isSuccess(entry.level) ? "gold" : "danger" };
    return { depth: entry.depth, name, detail: t(CHAIN_STATUS[entry.status] ?? CHAIN_STATUS.refused), tone: entry.status === "done" ? "" : "dim" };
  });
}

/** The words for what came of an action (helpers/actions/shared.mjs DONE, SKIPPED, REFUSED, FAILED, LATER). */
const CHAIN_STATUS = {
  done: "SCARMARK.Action.statusDone",
  skipped: "SCARMARK.Action.statusSkipped",
  refused: "SCARMARK.Action.statusRefused",
  failed: "SCARMARK.Action.statusFailed",
  later: "SCARMARK.Action.statusLater"
};

/**
 * The content of a card with `html` added at its end, inside the frame of the card (before the last closing div), so what a macro appends looks like part of the card. A content with no frame gets it at the end.
 *
 * @param {string} content the HTML of the card
 * @param {string} html what to add
 * @returns {string}
 */
export function withAppended(content, html) {
  const text = String(content ?? "");
  const end = text.lastIndexOf("</div>");
  return end === -1 ? text + html : text.slice(0, end) + html + text.slice(end);
}

/** The severity of a Wound Level in words ("Těžké"), as the injury table and the wound sheet show it. */
export const severityWord = (woundLevel, t) => t(INJURY_SEVERITIES[severityKey(woundLevel)]);

/**
 * The line of a wound on a card, the same on every card: the name, the severity in brackets when the name does not say it, the Wound Level and a mark for heavy bleeding. The name of an edged, piercing or fire wound already starts with the severity ("Těžká sečná rána"); a blunt wound ("Modřina") and a severed limb do not, so they get "(povrchové)".
 *
 * @param {{name: string, woundLevel: number, heavyBleeding?: boolean}} wound
 * @param {(key: string) => string} t the translator
 * @param {{severityInName?: boolean, esc?: (text: string) => string}} [o] whether the name carries the severity; how to make text safe for HTML
 * @returns {string} HTML: the name in bold, then the rest
 */
export function woundLine({ name, woundLevel, heavyBleeding = false }, t, { severityInName = false, esc = text => text } = {}) {
  const severity = severityInName ? "" : ` (${severityWord(woundLevel, t).toLowerCase()})`;
  return `<b>${esc(name)}</b>${esc(severity)} &middot; ${t("SCARMARK.Combat.wl")} ${woundLevel}${heavyBleeding ? " &middot; 🩸" : ""}`;
}

/**
 * The details of an injury for its card line: the Wound Level, its severity in words and the extras the injury has (", Heavy Bleeding", ", Vital wound: knocked out"), each starting with a comma so they can follow the severity.
 *
 * @param {{woundLevel: number, heavyBleeding?: boolean, vital?: string}} injury the data of the injury
 * @param {(key: string) => string} t the translator
 * @param {boolean} [female] whether the wounded one is a woman (the fatal wound reads "vyřazena z boje")
 * @returns {{level: number, severity: string, extras: string}}
 */
export function injuryDetails({ woundLevel, heavyBleeding = false, vital = "" }, t, female = false) {
  const extras = [heavyBleeding ? t("SCARMARK.Injury.heavyBleeding") : "", Object.hasOwn(VITAL_STATES, vital) ? t(vitalStateKey(vital, female)) : ""].filter(Boolean).map(text => `, ${text}`).join("");
  return { level: woundLevel, severity: severityWord(woundLevel, t), extras };
}
