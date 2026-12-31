/**
 * What of the challenges survives a reload of this client: one flag on the user's own User document (FLAGS.challengesState, a world document every user may update for themselves). It is one JSON string, so each write replaces it whole (an object flag is merged on update and would keep removed entries).
 * Each part is registered by the module that owns it (`storePart`) and read from its in-memory state at every write: the running sessions this user leads (helpers/challenges.mjs), the challenges this client accepted (helpers/challenge-dialogs.mjs), the pledges of this user's players (helpers/challenge-purse.mjs).
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";

/** name -> function giving the plain data to keep */
const parts = new Map();
/** The writes of this client, one after the other, so a later state is never overwritten by an earlier one. */
let writing = Promise.resolve();

/** Register a part of the stored state: `read` gives its current plain data. */
export const storePart = (name, read) => parts.set(name, read);

/** Write every part as it is now. Never throws (a failure is logged). */
export function saveStored() {
  const data = JSON.stringify(Object.fromEntries([...parts].map(([name, read]) => [name, read()])));
  writing = writing.then(() => game.user.setFlag(SYSTEM_ID, FLAGS.challengesState, data)).catch(error => console.error("Scarmark | the challenges could not be saved", error));
  return writing;
}

/** The stored data of one part, as written at the last save; {} when there is none or it cannot be read. */
export function loadStored(name) {
  try {
    const data = JSON.parse(game.user.getFlag(SYSTEM_ID, FLAGS.challengesState) ?? "{}");
    return data?.[name] && typeof data[name] === "object" ? data[name] : {};
  } catch {
    return {};
  }
}
