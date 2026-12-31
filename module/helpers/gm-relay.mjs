/**
 * Doing something that may belong to somebody else, or that only a GM may do. An exchange resolves on the client that clicked, which often does not own what it changes (a player blocking an NPC's club, a weapon wounding the other side's actor, a player stepping into a region): the owner does it directly, anybody else asks the active GM through a user query. Three ways in:
 *   doOrAskGM(document, direct, query, payload)  the owner of the document does it, anybody else asks the GM
 *   gmDoes(direct, query, payload)               a GM does it at once, anybody else asks the GM (creating and deleting scene documents, pausing the game): whether it was done
 *   gmAnswers(direct, query, payload)            the same, with what the GM's side returned (the uuids of a placed trap)
 * `direct` and the GM-side handler of `query` take the same payload, so one function does the work on both paths. The GM-side handlers are registered in helpers/combat/gm-update.mjs; each checks the documents it is asked about (documentFor).
 */
import { warn } from "./notify.mjs";

/** Send a user query to the active GM: { result } with what the GM's handler returned, or null when no GM is connected or the GM refused (the user is told). */
async function queryGM(query, payload) {
  const gm = game.users.activeGM;
  if (!gm) {
    warn("SCARMARK.CombatAuto.needGM");
    return null;
  }
  try {
    return { result: await gm.query(query, payload) };
  } catch (err) {
    // The GM is there but its handler refused or threw: say so, "a GM must be online" would send the user looking in the wrong place.
    console.warn(`Scarmark | GM request failed (${query})`, err);
    warn("SCARMARK.CombatAuto.gmFailed");
    return null;
  }
}

/**
 * Ask the active GM to do something (a user query).
 *
 * @param {string} query the user query the GM answers (constants.mjs QUERIES)
 * @param {object} payload what the query carries
 * @returns {Promise<boolean>} whether the GM did it; false when no GM is connected or the GM refused (the user is told)
 */
const askGM = async (query, payload) => (await queryGM(query, payload)) !== null;

/** Ask the active GM for something and get the answer: what the GM's handler returned, or null when no GM is connected or the GM refused (the user is told). */
const askGMFor = async (query, payload) => (await queryGM(query, payload))?.result ?? null;

/**
 * The document a GM-side handler was asked about, when `accepts` says it may touch it; otherwise the request is refused with an error.
 *
 * @param {string} uuid
 * @param {(document: Document|null) => boolean} accepts
 */
export async function documentFor(uuid, accepts) {
  const document = await fromUuid(uuid);
  if (!accepts(document)) throw new Error(game.i18n.localize("SCARMARK.CombatAuto.invalidCombatItem"));
  return document;
}

/** Whether this client is the active GM's: the one client that acts on hooks every client sees (sweeps, cleanup, the regions of traps), so two GMs never do the same thing twice. */
export const isActiveGM = () => game.users.activeGM?.id === game.user.id;

/** Something only a GM may do: this client does it when it is a GM's (`direct(payload)`), else it asks the active GM. Returns whether it was done. */
export async function gmDoes(direct, query, payload = {}) {
  if (!game.user.isGM) return askGM(query, payload);
  await direct(payload);
  return true;
}

/** Like gmDoes, with the answer: what `direct(payload)` (or the GM's handler of `query`) returned, or null when no GM could. */
export const gmAnswers = (direct, query, payload = {}) => (game.user.isGM ? direct(payload) : askGMFor(query, payload));

/**
 * Do something to a document: directly when this user owns it, else ask the active GM.
 *
 * @param {Document} document what the change is about
 * @param {() => Promise<unknown>} direct what to do when this user owns the document
 * @param {string} query the user query the GM answers
 * @param {object} payload what the query carries
 * @returns {Promise<boolean>} whether it was done
 */
export async function doOrAskGM(document, direct, query, payload) {
  if (document.isOwner) {
    await direct();
    return true;
  }
  return askGM(query, payload);
}

/** The ids of the GM users, for a whisper. */
export const gmIds = () => game.users.filter(user => user.isGM).map(user => user.id);

/** A whisper to the GMs and one more user (no one twice). */
export const whisperGMsAnd = (userId) => [...new Set([...gmIds(), userId].filter(Boolean))];

/** The tokens of an actor as { scene, token }: a synthetic (unlinked) actor its own token, else every token of it on every scene. */
export const tokensOf = (actor) => (actor.isToken ? [{ scene: actor.token.parent, token: actor.token }] : [...game.scenes].flatMap(scene => scene.tokens.filter(token => token.actorId === actor.id).map(token => ({ scene, token }))));

/** Delete the tokens of an actor (tokensOf: a synthetic actor only its own token), one delete per scene; `tokens` when they were already looked up. */
export async function deleteTokensOf(actor, tokens = tokensOf(actor)) {
  const byScene = Map.groupBy(tokens, entry => entry.scene);
  for (const [scene, entries] of byScene) await scene.deleteEmbeddedDocuments("Token", entries.map(entry => entry.token.id));
}

/** Delete an actor's tokens, then the actor itself (a synthetic actor is gone with its token). */
export async function deleteWithTokens(actor, tokens) {
  await deleteTokensOf(actor, tokens);
  if (!actor.isToken) await actor.delete();
}

/** The requests being handled for each body, by actor uuid: a request waits for the one before it. */
const queues = new Map();

/** Run `fn` after every earlier request for this body has finished (a failed one does not stop the next). */
export function inTurn(uuid, fn) {
  const run = (queues.get(uuid) ?? Promise.resolve()).catch(() => {}).then(fn);
  queues.set(uuid, run);
  run.catch(() => {}).finally(() => { if (queues.get(uuid) === run) queues.delete(uuid); });
  return run;
}

/** The user that asked: the one Foundry says sent the query, else the one the request names (the GM's own client has no sender). */
export const askerOf = (options, payload) => options?.user ?? game.users.get(payload?.userId);

/** The character a request names, when the user owns it (else null). */
export async function ownedCharacter(uuid, user) {
  const target = await fromUuid(uuid);
  return target?.documentName === "Actor" && target.type === "character" && target.testUserPermission(user, "OWNER") ? target : null;
}

/** A request as a player's client makes it: the GM's client runs `fn` at once, anybody else sends `query` to the active GM; the payload names the user, for a GM side that cannot see the sender. */
export const asPlayer = (fn, query) => (payload) => gmAnswers(fn, query, { ...payload, userId: game.user.id });

/** The answer of a refused request: { ok: false, reason }. */
export const refusal = (reason) => ({ ok: false, reason });

/** The refusal of a transfer that threw: "busy" when another transfer held one of the actors (inventory.mjs locked), else "failed". */
export const transferFailed = (error) => refusal(error?.code === "SCARMARK_BUSY" ? "busy" : "failed");
