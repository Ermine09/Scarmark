/**
 * The activity log: what happens in the world is written to the browser console (F12), one line each with who did it, so that a deletion, an attack, a moved or used item can be followed afterwards. It is the documents that are watched, since everything the system does ends in one: an item created, changed (a charge spent, a quantity, where it is kept) or deleted, an actor changed or deleted, an effect, a token, a combat, and every chat card (an attack, a test, an item used all post one). Each line has the details as a second argument that the console can open. Filter the console by "Scarmark |" to see only these.
 */
import { ACTIVITY_PREFIX } from "../config/index.mjs";
import { changeLines, plainText } from "../rules/index.mjs";
import { initiativeEsl } from "../helpers/combat/combatant.mjs";

/** The old values of an update, kept from the moment before it to the moment after (the same options object travels through both hooks); only the client that made the change has them. */
const BEFORE = new WeakMap();

const who = (userId) => game.users?.get(userId)?.name ?? userId ?? "?";

/** The document with the place it is kept in: "Actor / Item". */
const placeOf = (document) => (document.parent?.name ? `${document.parent.name} / ${document.name ?? document.id}` : (document.name ?? document.id));

function write(action, document, userId, details) {
  console.info(`${ACTIVITY_PREFIX} ${who(userId)} ${action} ${document.documentName} "${placeOf(document)}"`, details ?? "");
}

const flat = (changes) => foundry.utils.flattenObject(changes ?? {});

function rememberBefore(document, changes, options) {
  const now = flat(changes);
  BEFORE.set(options, Object.fromEntries(Object.keys(now).map(key => [key, foundry.utils.getProperty(document._source, key)])));
}

/** A rolled initiative is shown with its parts: "initiative -> 133 (65 + 68)", skill first, then the die. */
const withBreakdown = (lines, combatant) => lines.map(line => {
  if (!line.startsWith("initiative -> ") || !(combatant.initiative > 0)) return line; // 0: placed last without a roll
  const esl = initiativeEsl(combatant);
  return `${line} (${esl} + ${combatant.initiative - esl})`;
});

function updated(document, changes, options, userId) {
  const lines = changeLines(flat(changes), BEFORE.get(options));
  if (lines.length) write("changed", document, userId, document.documentName === "Combatant" ? withBreakdown(lines, document) : lines);
}

/** Register the hooks of one kind of document. */
function watch(name, { create = true, update = true, remove = true } = {}) {
  if (create) Hooks.on(`create${name}`, (document, options, userId) => write("created", document, userId));
  if (update) {
    Hooks.on(`preUpdate${name}`, (document, changes, options) => rememberBefore(document, changes, options));
    Hooks.on(`update${name}`, updated);
  }
  if (remove) Hooks.on(`delete${name}`, (document, options, userId) => write("deleted", document, userId));
}

/** A chat card: who said it and what (the rolls with their formula and total). */
function card(message, options, userId) {
  const rolls = (message.rolls ?? []).map(roll => `${roll.formula} = ${roll.total}`);
  console.info(`${ACTIVITY_PREFIX} ${who(userId)} chat "${message.speaker?.alias ?? message.alias ?? "-"}": ${plainText(message.content)}`, rolls.length ? rolls : "");
}

/** Register the activity log (the hooks are on from the start of the module). */
export function registerActivityLog() {
  for (const name of ["Item", "Actor", "ActiveEffect", "Token", "Combat", "Combatant"]) watch(name);
  Hooks.on("createChatMessage", card);
}
