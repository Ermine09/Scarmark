/**
 * Challenges to a game: Scarmark owns everything around a game, the game macros only play it. This file finds the games, sends the invitations, collects the answers, builds the list of players, starts the game macro and keeps the session until the game says it is finished.
 *
 * The challenger's client runs the challenge and keeps its sessions in memory (a reload ends them). Each invitation is a user query to the invited user (the answer is the return value, so only that user can give it), bounded by the deadline of the whole challenge (an absolute time; a late answer is expired). Before the game starts, every player is checked again against the documents themselves.
 *
 * What a game macro uses (game.scarmark.challenges): getSession, finishSession (a `ranking` in the result is posted as the list of the results), ask (one choice or several), hasItem, listGames. A macro run by a challenge gets `sessionId` in its scope.
 */
import { FLAGS, QUERIES, SETTINGS, SYSTEM_ID } from "../constants.mjs";
import { CHALLENGE_ACTOR_TYPES, CHALLENGE_ASK, CHALLENGE_GAME_FILES, CHALLENGE_TEXT, CHALLENGE_HAS_WAIT_MS, CHALLENGE_KEEP_ENDED, CHALLENGE_STATUS, CHALLENGE_STATE_MAX_SIZE } from "../config/index.mjs";
import { aimAnswerOf, aimRequest, aimShotOf, answerOf, askRequest, finalRoster, resultSecondsOf, gameMacros, judgeReply, rankingRows, responseSecondsOf, roundOutcome, roundRequests, sessionSnapshot, isFemale } from "../rules/index.mjs";
import { cardHtml, cardLine, cardList, cardSep, speak } from "./chat.mjs";
import { handleAim, handleAimResult, handleAsk, handleHas, handleInvite, handleSettle, holdsItem, showAim, showAimResult, showQuestion, restoreAccepted } from "./challenge-dialogs.mjs";
import { COIN_KINDS, countsWords, moneyWords, settleFor, debtShares, iouItem, restorePledges } from "./challenge-purse.mjs";
import { startCounts } from "./stake-math.mjs";
import { esc, escAttr } from "./escape.mjs";
import { fieldValue, fieldValues } from "./form-fields.mjs";
import { fail, warn } from "./notify.mjs";
import { loadStored, saveStored, storePart } from "./challenge-store.mjs";
import { localizer } from "./i18n.mjs";

const { DialogV2 } = foundry.applications.api;
const T = localizer("SCARMARK.Challenge");

/** The sessions of this client, by id. */
const sessions = new Map();
storePart("sessions", () => Object.fromEntries([...sessions].filter(([, session]) => session.status === CHALLENGE_STATUS.running).map(([id, session]) => [id, sessionSnapshot(session)])));


/** The promise's value, or null when it fails or the time (milliseconds) runs out first. */
function withDeadline(promise, ms) {
  let timer;
  const late = new Promise(resolve => { timer = globalThis.setTimeout(() => resolve(null), Math.max(0, ms)); });
  return Promise.race([Promise.resolve(promise).catch(() => null), late]).finally(() => globalThis.clearTimeout(timer));
}

/** How a game is bet: a shipped game (known by its file flag) as config/challenges.mjs says, so a stale flag on an old macro cannot change it; any other macro by its own flag, else "ante". */
function betKindOf(macro) {
  const shipped = CHALLENGE_GAME_FILES.find(entry => entry.file === macro.getFlag(SYSTEM_ID, FLAGS.gameFile));
  return shipped ? (shipped.bet ?? "ante") : (macro.getFlag(SYSTEM_ID, FLAGS.betKind) ?? "ante");
}

/** The games the user can run now: the script macros in the folder of the setting, found again at every call so a new or removed macro shows at once. */
export function listChallengeGames() {
  const macros = game.macros.map(macro => ({ uuid: macro.uuid, name: macro.name, type: macro.type, folderId: macro.folder?.id ?? null, executable: macro.canExecute !== false, bet: betKindOf(macro) }));
  const folders = game.folders.filter(folder => folder.type === "Macro").map(folder => ({ id: folder.id, parentId: folder.folder?.id ?? null, name: folder.name }));
  return gameMacros({ macros, folders, folderName: String(game.settings.get(SYSTEM_ID, SETTINGS.challengeFolder) ?? "") });
}

/** A token as a player of a challenge. */
const playerEntry = (user, token) => ({ userId: user.id, userName: user.name, tokenUuid: token.uuid, tokenName: token.name, actorUuid: token.actor.uuid, actorName: token.actor.name });

/** Whether a player's token and actor still exist, the actor still belongs to the user and the user is still connected. */
async function stillValid(entry) {
  const user = game.users.get(entry.userId);
  const token = await fromUuid(entry.tokenUuid);
  const actor = token?.documentName === "Token" ? token.actor : null;
  return !!user?.active && !!actor && actor.uuid === entry.actorUuid && CHALLENGE_ACTOR_TYPES.includes(actor.type) && actor.testUserPermission(user, "OWNER");
}

/** The game to play, picked by the challenger among the games. Resolves with the game or null. */
async function chooseGame(games) {
  const options = games.map((entry, index) => `<option value="${index}">${esc(entry.name)}</option>`).join("");
  const index = await DialogV2.prompt({
    window: { title: T("pickTitle") },
    content: `<div class="form-group"><label>${T("pickGame")}</label><select name="game">${options}</select></div>`,
    ok: { label: T("pickOk"), callback: (event, button) => Number(fieldValue(button.form, "game")) },
    rejectClose: false
  });
  return Number.isInteger(index) ? games[index] : null;
}

/** The "Play for" part of the challenger's dialog: honor, money (with the coins of the fixed bet) or items; `play` and `counts` (the coins of each kind) are what it starts with. */
function betFields({ play = "honor", counts = COIN_KINDS.map(() => 0) } = {}) {
  const coins = COIN_KINDS.map(kind => `<span class="sm-coin-head">${T(kind.key)}</span>`).join("") + COIN_KINDS.map((kind, index) => `<input type="number" name="bet${kind.value}" value="${counts[index] ?? 0}" min="0" max="${CHALLENGE_ASK.maxStake}" step="1">`).join("");
  const radio = (value) => `<label><input type="radio" name="play" value="${value}"${value === play ? " checked" : ""}> ${T(`play_${value}`)}</label>`;
  return `<div class="form-group"><label>${T("playFor")}</label><div>${radio("honor")}<br>${radio("money")}<br>${radio("items")}</div></div><div class="form-group sm-bet-money" hidden><label>${T("betOfGame")}</label><div class="sm-coin-grid">${coins}</div><p class="hint">${T("betOfGameHint")}</p></div>`;
}

/** The coins of the bet are asked only when the game is played for money. */
function wireBetFields(dialog) {
  const sync = () => {
    dialog.element.querySelector(".sm-bet-money")?.toggleAttribute("hidden", dialog.element.querySelector('input[name="play"]:checked')?.value !== "money");
    dialog.setPosition?.({ height: "auto" });
  };
  dialog.element.querySelectorAll('input[name="play"]').forEach(radio => radio.addEventListener("change", sync));
  sync();
}

/** What the "Play for" fields of a form say: { play, counts }. */
const betAnswer = (form) => ({ play: fieldValue(form, "play", "honor"), counts: COIN_KINDS.map(kind => Math.max(0, Math.trunc(Number(fieldValue(form, `bet${kind.value}`, "0"))) || 0)) });

/** What an answer of betAnswer comes to: `play` ("money", "items", "honor"; money without any coins is honor), the bet in pfennigs (`ante`) and its words (`wager`). With `free` (a game in which everybody bets what they like) there is no play. */
function betFrom(answer, free = false) {
  const counts = Array.isArray(answer?.counts) ? answer.counts : [0, 0, 0];
  const sum = Math.min(CHALLENGE_ASK.maxStake, counts.reduce((total, count, index) => total + count * COIN_KINDS[index].value, 0));
  const play = free ? "" : answer?.play === "items" ? "items" : answer?.play === "money" && sum > 0 ? "money" : "honor";
  return { play, ante: play === "money" ? sum : 0, wager: play === "money" ? countsWords(counts) : play === "items" ? T("playShort_items") : play === "honor" ? T("playShort_honor") : "" };
}

/** The tokens to challenge, picked by name among the tokens of the scene that can be invited and, unless the game lets every player bet what they like, what is played for: money (a fixed bet, the count of each coin), items (everyone stakes one item of their choice, its value is not checked) or honor (nothing is staked, only a tally is kept). Resolves with null when the dialog is closed with the x (the challenge is given up), else with the invitations cut down to the ticked tokens (none: an empty list), `play` ("money", "items", "honor"), the bet in pfennigs (`ante`) and its words (`wager`). */
async function chooseOpponents(invites, free) {
  const boxes = invites.flatMap(invite => invite.options.map(option => `<label><input type="checkbox" name="token" value="${escAttr(option.tokenUuid)}"> ${esc(option.tokenName)} <small>(${esc(invite.userName)})</small></label>`)).join("<br>");
  const answer = await DialogV2.prompt({
    window: { title: T("opponentsTitle") },
    classes: ["scarmark"],
    render: (event, dialog) => { if (!free) wireBetFields(dialog); },
    content: `${boxes ? `<div class="form-group"><label>${T("opponents")}</label><div>${boxes}</div></div>` : ""}${free ? "" : betFields()}`,
    ok: { label: T("sendOk"), callback: (event, button) => ({ ticked: fieldValues(button.form, "token"), ...betAnswer(button.form) }) },
    rejectClose: false
  });
  if (answer == null) return null;
  const chosen = new Set(Array.isArray(answer?.ticked) ? answer.ticked : []);
  return { invites: invites.map(invite => ({ ...invite, options: invite.options.filter(option => chosen.has(option.tokenUuid)) })).filter(invite => invite.options.length), ...betFrom(answer, free) };
}

/**
 * A game that is played again asks what it is played for again: the challenger gets the "Play for" dialog (honor, money with the coins of the bet, items) as at the start of the challenge, and the answer is the new bet of the session (the next stake and the pot follow it). A game in which everybody bets what they like (Poháry Štěstěny) has no such bet. Closing the dialog with the x is giving up playing again.
 *
 * @param {string} sessionId
 * @returns {Promise<{ok: boolean, play?: string, ante?: number, wager?: string, reason?: string}>}
 */
export async function playForAgain(sessionId) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running || !session.play) return { ok: false, reason: "refused" };
  const values = COIN_KINDS.map(kind => kind.value);
  const answer = await DialogV2.prompt({
    window: { title: T("playAgainTitle") },
    classes: ["scarmark"],
    render: (event, dialog) => wireBetFields(dialog),
    content: betFields({ play: session.play, counts: session.play === "money" ? startCounts(session.ante, values) : values.map(() => 0) }),
    ok: { label: T("playAgainOk"), callback: (event, button) => betAnswer(button.form) },
    rejectClose: false
  });
  if (!answer) return { ok: false, reason: "closed" };
  const terms = betFrom(answer);
  Object.assign(session, terms);
  await saveStored();
  return { ok: true, ...terms };
}

/** Remember a session, forgetting the oldest ended ones. */
function keep(session) {
  sessions.set(session.id, session);
  const ended = [...sessions.values()].filter(known => known.status !== CHALLENGE_STATUS.inviting && known.status !== CHALLENGE_STATUS.running);
  for (const old of ended.slice(0, Math.max(0, ended.length - CHALLENGE_KEEP_ENDED))) sessions.delete(old.id);
}

/** Send one invitation and judge what comes back; the user is told what the player did. */
async function invitation(session, invite, base, everyone) {
  const user = game.users.get(invite.userId);
  const left = session.expiresAt - Date.now();
  const others = [...new Set(everyone.filter(other => other !== invite).flatMap(other => other.options.map(option => option.actorName)))].slice(0, 20);
  const reply = user?.active ? await withDeadline(user.query(QUERIES.challengeInvite, { ...base, others, options: invite.options, remainingMs: left }, { timeout: left }), left) : null;
  const verdict = judgeReply({ invite, reply, now: Date.now(), deadline: session.expiresAt });
  session.invitations.push({ userId: invite.userId, userName: invite.userName, status: verdict.status });
  ui.notifications.info(T(verdict.status, { name: invite.userName }));
  return (verdict.options ?? []).map(option => ({ userId: invite.userId, userName: invite.userName, ...option }));
}

/** Tell the challenger why nothing happens; always null (the result of a challenge that did not start). */
function refuse(key, data) {
  warn(`SCARMARK.Challenge.${key}`, data);
  return null;
}

/** End a session that is not played. */
function cancel(session, key, data) {
  session.status = CHALLENGE_STATUS.cancelled;
  keep(session);
  void saveStored();
  return refuse(key, data);
}

/** Run the game macro of a session once. A second call (or a session that is not waiting to start) does nothing. */
async function start(session, initiatorToken, resumed = false) {
  if (session.status !== CHALLENGE_STATUS.inviting && !resumed) return;
  if (!resumed) {
    session.status = CHALLENGE_STATUS.running;
    session.startedAt = Date.now();
  }
  const name = session.game.macroName;
  try {
    const macro = await fromUuid(session.game.macroUuid);
    const stillGame = listChallengeGames().some(entry => entry.macroUuid === session.game.macroUuid);
    if (macro?.documentName !== "Macro" || macro.type !== "script" || !stillGame) throw new Error(T("gone"));
    if (!resumed) {
      const others = session.participants.slice(1).map(player => player.actorName).join(", ");
      await speak(initiatorToken.actor, cardHtml({ body: cardLine(esc(others ? T("announce", { name: session.participants[0].actorName, game: name, others }) : T("announceSolo", { name: session.participants[0].actorName, game: name }))) }));
      ui.notifications.info(T("starting", { game: name, count: session.participants.length }));
      await saveStored();
    }
    await macro.execute({ actor: initiatorToken.actor, token: initiatorToken, sessionId: session.id, resumed });
  } catch (error) {
    session.status = CHALLENGE_STATUS.failed;
    session.result = { error: String(error?.message ?? error) };
    keep(session);
    await saveStored();
    fail(`challenge ${name}`, "SCARMARK.Challenge.startFailed", error);
  }
}

/**
 * Challenge the owners of some tokens to a game: pick a game, invite, wait for the answers, check the players, start the game.
 *
 * @param {object} data
 * @param {TokenDocument[]} data.initiatorTokens the challenger's tokens, one or several (the first is the challenger of the session)
 * @param {{invites: object[], unreachable: object[]}} data.groups who can be invited among the tokens of the scene (rules inviteGroups); the challenger picks among them
 * @returns {Promise<object|null>} a snapshot of the session; null when nothing was sent
 */
export async function challengeToGame({ initiatorTokens, groups }) {
  const initiators = initiatorTokens.map(token => playerEntry(game.user, token));
  const initiator = initiators[0];
  if (groups.unreachable.length) warn("SCARMARK.Challenge.offline", { names: groups.unreachable.map(entry => entry.userName).join(", ") });
  const games = listChallengeGames();
  if (!games.length) return refuse("noGames");
  const chosen = await chooseGame(games);
  if (!chosen) return null;
  // Nobody to challenge, or nobody ticked: a solo game (still asked what to play for when the challenger plays several tokens: those bet against each other).
  const asksOpponents = groups.invites.length || (initiators.length > 1 && chosen.bet !== "free");
  const picked = asksOpponents ? await chooseOpponents(groups.invites, chosen.bet === "free") : { invites: [], wager: "", play: chosen.bet === "free" ? "" : "honor", ante: 0 };
  if (!picked) return null;
  const { invites, wager, play, ante } = picked;

  const seconds = responseSecondsOf(game.settings.get(SYSTEM_ID, SETTINGS.challengeResponseTime));
  const session = { id: `challenge_${foundry.utils.randomID()}`, game: { macroUuid: chosen.macroUuid, macroName: chosen.name }, initiator, wager, play, ante, tally: {}, participants: [], invitations: [], createdAt: Date.now(), expiresAt: Date.now() + seconds * 1000, startedAt: 0, rounds: [], withdrawn: [], roundsCardId: "", roundOpen: false, status: CHALLENGE_STATUS.inviting, result: null, state: null };
  keep(session);
  if (invites.length) ui.notifications.info(T("waiting", { count: invites.length, seconds }));
  const base = { id: session.id, game: { name: chosen.name }, initiator: { userId: initiator.userId, userName: initiator.userName, actorName: initiator.actorName }, expiresAt: session.expiresAt, wager };
  const answers = (await Promise.all(invites.map(invite => invitation(session, invite, base, invites)))).flat();

  const valid = [];
  for (const entry of answers) if (await stillValid(entry)) valid.push(entry);
  if (!(await stillValid(initiator))) return cancel(session, "initiatorGone");
  const present = [];
  for (const entry of initiators) if (await stillValid(entry)) present.push(entry);
  const roster = finalRoster({ initiators: present, accepted: valid });
  // Only a challenge with nobody invited is a solo game; invited players that all stayed away cancel it.
  if (invites.length && roster.participants.length === present.length) return cancel(session, "nobodyCame", { game: chosen.name });
  session.participants = roster.participants;
  await start(session, initiatorTokens[0]);
  return sessionSnapshot(session);
}

/** A data-only copy of a session of this client, or null (not here, or not a session of this client). */
export const getSession = (sessionId) => (sessions.has(sessionId) ? sessionSnapshot(sessions.get(sessionId)) : null);

/**
 * Save game-specific state for a running session. The state must be plain JSON data and is capped in size. The state is persisted and survives a reload.
 *
 * @param {string} sessionId
 * @param {object} state plain JSON data
 * @returns {Promise<boolean>} whether the state was saved
 */
export async function saveState(sessionId, state) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running) return false;
  try {
    const json = JSON.stringify(state ?? null);
    if (json.length > CHALLENGE_STATE_MAX_SIZE) {
      console.warn(`Scarmark | challenge state too large: ${json.length} > ${CHALLENGE_STATE_MAX_SIZE}`);
      return false;
    }
    session.state = JSON.parse(json);
    await saveStored();
    return true;
  } catch (error) {
    console.error("Scarmark | challenge state is not plain data", error);
    return false;
  }
}

/**
 * The game says it is finished: the session ends with the result, which has to be plain data. Only a running session of this client ends, once. A result with a `ranking` ([{ tokenUuid, place?, detail? }], best first, the same `place` a tie) is posted to the chat as the list of the results, with every player of the session in it and the bet above.
 *
 * @returns {boolean} whether the session ended now
 */
export function finishSession(sessionId, result = null) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running) return false;
  try {
    session.result = JSON.parse(JSON.stringify(result ?? null));
  } catch (error) {
    console.error("Scarmark | the result of a challenge is not plain data", error);
    return false;
  }
  session.status = CHALLENGE_STATUS.finished;
  keep(session);
  void saveStored();
  ui.notifications.info(T("finished", { game: session.game.macroName }));
  const card = resultsCard(session);
  if (card) tell(session, card).catch(error => console.error("Scarmark | the results of a challenge could not be posted", error));
  return true;
}

/** The chat card of the results, best first with every player of the session, the bet above; null when the game named no ranking. The names come from the session, never from the game. */
function resultsCard(session, ranking = session.result?.ranking) {
  const rows = rankingRows({ participants: session.participants, ranking });
  if (!rows.length) return null;
  const wager = session.wager ? cardLine(`${esc(T("resultsWager"))} <strong>${esc(session.wager)}</strong>`) : "";
  const lines = rows.map(row => cardLine(`<strong>${row.place}.</strong> ${esc(row.actorName)} <small>(${esc(row.userName)})</small>${row.detail ? ` - ${esc(row.detail)}` : ""}`));
  return cardHtml({ cls: "challenge-results", title: esc(T("resultsTitle", { game: session.game.macroName })), body: wager + lines.join("") });
}

/** A user leaves the game (the x of a question or of the window to aim): every character of theirs in the session is out. */
function withdrawUser(session, userId) {
  for (const player of session.participants) if (player.userId === userId && !session.withdrawn.includes(player.tokenUuid)) session.withdrawn.push(player.tokenUuid);
}

/**
 * Ask a player of a running session to pick one of some choices (a roll to make, a move, a bet to see): { prompt, choices: [text], seconds }, or with `multi: { min, max }` to tick some of them. The question goes only to a player of the session and the answer must be of the choices.
 *
 * @returns {Promise<{ok: boolean, userId?: string, value?: string, values?: string[], reason?: string}>} `value` for one choice, `values` (in the order of the choices) for a multiple one; never throws: "refused" (not a running session, not a player, a bad question), "offline" or "noAnswer" (none in time)
 */
export async function ask(sessionId, userId, rawRequest) {
  const session = sessions.get(sessionId);
  const request = askRequest(rawRequest);
  const user = game.users.get(userId);
  if (session?.status !== CHALLENGE_STATUS.running || !request || !user || !session.participants.some(player => player.userId === userId)) return { ok: false, reason: "refused" };
  if (!user.active) return { ok: false, reason: "offline" };
  const ms = request.seconds * 1000;
  const asked = userId === game.user.id
    ? showQuestion({ gameName: session.game.macroName, request, end: Date.now() + ms, challengeId: session.id })
    : user.query(QUERIES.challengeAsk, { challengeId: session.id, gameName: session.game.macroName, request }, { timeout: ms });
  const answer = answerOf(request, await withDeadline(asked, ms));
  // The x of the question: the user leaves the game with every character in it.
  if (answer?.quit) {
    withdrawUser(session, userId);
    return { ok: false, reason: "withdrawn" };
  }
  return answer ? { ok: true, userId, ...answer } : { ok: false, reason: "noAnswer" };
}

/**
 * Ask a player of a running session to aim a shot (the game Sejmi elfa): the player's own window opens on their client with the picture, they pick one of the skills and click where they aim. The game rolls the skill itself (a player never reports a roll) and shows the player where the shot landed with `aimResult`.
 * `request`: { title, header, skills: [{ key, name }], size: { width, height } of the picture, tally: { shots, total } so far, seconds }.
 *
 * @returns {Promise<{ok: boolean, userId?: string, key?: string, aim?: {x: number, y: number}, reason?: string}>} the skill and the place; never throws: "refused" (not a running session, not a player, a bad request), "offline" or "noAnswer" (the window was closed, or the time ran out)
 */
export async function aim(sessionId, tokenUuid, rawRequest) {
  const session = sessions.get(sessionId);
  const player = session?.participants.find(entry => entry.tokenUuid === tokenUuid);
  const request = aimRequest(rawRequest);
  const user = player ? game.users.get(player.userId) : null;
  if (session?.status !== CHALLENGE_STATUS.running || !request || !user) return { ok: false, reason: "refused" };
  if (!user.active) return { ok: false, reason: "offline" };
  const ms = request.seconds * 1000;
  const gameName = session.game.macroName;
  const asked = user.id === game.user.id
    ? showAim({ gameName, tokenUuid, request, end: Date.now() + ms })
    : user.query(QUERIES.challengeAim, { challengeId: session.id, gameName, tokenUuid, request }, { timeout: ms });
  const answer = aimAnswerOf(request, await withDeadline(asked, ms));
  if (answer?.quit) {
    withdrawUser(session, user.id);
    return { ok: false, reason: "withdrawn" };
  }
  return answer ? { ok: true, userId: user.id, ...answer } : { ok: false, reason: "noAnswer" };
}

/**
 * Show the player of a running session where the shot they aimed landed (the window of `aim` goes on): `shot` is { landing: { x, y }, ring: { inner, outer }, points, text }, `seconds` how long the player may look at it. Resolves when the player closed the window or the time is up.
 *
 * @returns {Promise<{ok: boolean, reason?: string}>} never throws: "refused" (not a running session, not a player, a bad shot), "offline" or "noAnswer" (the player's client did not answer)
 */
export async function aimResult(sessionId, tokenUuid, rawShot, seconds) {
  const session = sessions.get(sessionId);
  const player = session?.participants.find(entry => entry.tokenUuid === tokenUuid);
  const shot = aimShotOf(rawShot);
  const user = player ? game.users.get(player.userId) : null;
  if (session?.status !== CHALLENGE_STATUS.running || !shot || !user) return { ok: false, reason: "refused" };
  if (!user.active) return { ok: false, reason: "offline" };
  const ms = resultSecondsOf(seconds) * 1000;
  const shown = user.id === game.user.id
    ? showAimResult({ tokenUuid, shot, end: Date.now() + ms })
    : user.query(QUERIES.challengeAimResult, { challengeId: session.id, tokenUuid, shot, seconds }, { timeout: ms + 5000 });
  const reply = await withDeadline(shown, ms + 5000);
  if (reply?.quit === true) withdrawUser(session, user.id);
  return reply ? { ok: true, ...(reply.quit === true ? { quit: true } : {}) } : { ok: false, reason: "noAnswer" };
}

/**
 * Whether the character of a player of a running session holds an item of this name (some of it left): the owner's own client looks, so the answer is true to the documents. Anything doubtful (not a running session, not a player, a disconnected user, no answer in time) is false; it never throws.
 *
 * @param {string} sessionId
 * @param {string} tokenUuid the `tokenUuid` of a player of the session
 * @param {string} itemName
 */
export async function hasItem(sessionId, tokenUuid, itemName) {
  const session = sessions.get(sessionId);
  const player = session?.participants.find(entry => entry.tokenUuid === tokenUuid);
  const user = player ? game.users.get(player.userId) : null;
  const name = typeof itemName === "string" ? itemName.trim() : "";
  if (session?.status !== CHALLENGE_STATUS.running || !user?.active || !name || name.length > CHALLENGE_ASK.maxChoice) return false;
  if (user.id === game.user.id) return withDeadline(holdsItem(tokenUuid, name), CHALLENGE_HAS_WAIT_MS).then(has => has === true);
  const reply = await withDeadline(user.query(QUERIES.challengeHas, { challengeId: session.id, tokenUuid, name }, { timeout: CHALLENGE_HAS_WAIT_MS }), CHALLENGE_HAS_WAIT_MS);
  return reply?.has === true;
}

/** The line of a player in the card of the rounds: the name and where the player stands. */
function roundLine(entry) {
  const state = entry.status === "waiting" ? T("roundWaiting") : entry.status === "withdrawn" ? T(entry.female ? "roundWithdrewF" : "roundWithdrew") : entry.status === "timeout" ? T("roundTimeout") : entry.stakes ? T("roundStaked") : esc(entry.values ? entry.values.join(", ") || "-" : entry.value);
  return cardLine(`<strong>${esc(entry.actorName)}</strong> <small>(${esc(entry.userName)})</small> - ${state}${entry.note ? ` - ${esc(entry.note)}` : ""}`);
}

/** Draw the one chat card of the rounds of a session (posted at the first round, then updated in place). */
function showRounds(session) {
  return post(session, () => drawRounds(session));
}

/** The chat cards of a session in the order they were asked for: every card (rounds, bets, results) goes through this queue, one after the other, so a slow update of the card of the rounds can not land after a later card, and a card nobody waits for (the results) still comes after the ones before it. The card is built when its turn comes, so it always shows the latest state. */
const queues = new WeakMap();
function post(session, task) {
  const next = (queues.get(session) ?? Promise.resolve()).then(task);
  queues.set(session, next.catch(() => {}));
  return next;
}

/** One card of a session, spoken by the name of its game, in its turn of the queue. */
const tell = (session, content, rolls) => post(session, () => speak(null, content, { alias: session.game.macroName, rolls }));

/** A card about the bets of a session, titled "<game>: <title>"; `body` is HTML. */
const tellBets = (session, title, body, rolls) => tell(session, cardHtml({ cls: "challenge-bets", title: esc(`${session.game.macroName}: ${title}`), body }), rolls);

async function drawRounds(session) {
  const body = session.rounds.map(round => `<div class="card-title">${esc(T("roundTitle", { n: round.n }))}</div>${round.entries.map(roundLine).join("")}`).join(cardSep);
  const html = cardHtml({ cls: "challenge-rounds", title: esc(T("roundsTitle", { game: session.game.macroName })), body });
  try {
    const card = session.roundsCardId ? game.messages.get(session.roundsCardId) : null;
    if (card) await card.update({ content: html });
    else session.roundsCardId = (await speak(null, html, { alias: session.game.macroName })).id;
  } catch (error) {
    console.error("Scarmark | the card of the rounds could not be shown", error);
  }
}

/**
 * One round of a game: every player still in the game is asked at once ({ prompt, choices, seconds, multi, row, groups } as for `ask`; a Withdraw choice is added to a single question). `per: { [tokenUuid]: { prompt, choices, ... } }` changes the question for one player (their own hand, their own dice), `skip: [tokenUuid]` leaves players out of this round only, `withdrawLabel` is the text of the withdraw choice instead of "Přestat hrát", and the round is over only when each of them answered, withdrew or ran out of time. Only then can the next round start: a call while a round is open, or after the game ended, is refused. A player that withdrew is out of the later rounds. The chat card of the session shows each round ("Round 1", "Round 2", ...) and is updated as the players answer.
 *
 * @returns {Promise<{ok: boolean, reason?: string, round?: number, results?: {userId: string, tokenUuid: string, status: string, value: string}[], remaining?: number}>} status is "answered", "withdrawn" or "timeout"; `remaining` is the players still in the game; never throws
 */
export async function round(sessionId, rawRequest) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running) return { ok: false, reason: "refused" };
  if (session.roundOpen) return { ok: false, reason: "busy" };
  // A game may name the withdraw choice itself ("Ukončit hru" for a game that is ended, not given up).
  const withdraw = typeof rawRequest?.withdrawLabel === "string" && rawRequest.withdrawLabel.trim() ? rawRequest.withdrawLabel.trim().slice(0, CHALLENGE_ASK.maxChoice) : T("withdraw");
  const players = session.participants.filter(player => !session.withdrawn.includes(player.tokenUuid));
  const requests = roundRequests(rawRequest, players.map(player => player.tokenUuid), withdraw);
  const asked = players.filter(player => requests?.has(player.tokenUuid));
  if (!requests || !asked.length) return { ok: false, reason: "refused" };
  session.roundOpen = true;
  try {
    const entries = asked.map(player => ({ tokenUuid: player.tokenUuid, userId: player.userId, userName: player.userName, actorName: player.actorName, female: isFemale(fromUuidSync(player.tokenUuid)?.actor), status: "waiting", value: "", note: "" }));
    const current = { n: session.rounds.length + 1, entries };
    session.rounds.push(current);
    await showRounds(session);
    await Promise.all(entries.map(async entry => {
      const outcome = roundOutcome(await ask(sessionId, entry.userId, requests.get(entry.tokenUuid)), withdraw);
      Object.assign(entry, outcome);
      if (outcome.status === "withdrawn" && !session.withdrawn.includes(entry.tokenUuid)) session.withdrawn.push(entry.tokenUuid);
      await showRounds(session);
    }));
    await saveStored();
    return { ok: true, round: current.n, results: entries.map(({ userId, tokenUuid, status, value, values, indexes, stakes }) => ({ userId, tokenUuid, status, value, ...(values ? { values } : {}), ...(indexes ? { indexes } : {}), ...(stakes ? { stakes } : {}) })), remaining: session.participants.length - session.withdrawn.length };
  } finally {
    session.roundOpen = false;
  }
}

/** Put a few words (the dice rolled, for example) on the line of a player in the card of the rounds, in the round that is open or the last one. Returns whether the line was found. */
export async function roundNote(sessionId, tokenUuid, text) {
  const session = sessions.get(sessionId);
  const entry = session?.rounds.at(-1)?.entries.find(known => known.tokenUuid === tokenUuid);
  if (!entry || typeof text !== "string") return false;
  entry.note = text.trim().slice(0, CHALLENGE_TEXT.maxWager);
  await showRounds(session);
  return true;
}

/** game.scarmark.challenges: what the game macros use. */
/**
 * Post the list of the results of one game of a running session without ending the session (a game that is played again and again): `ranking` as for `finishSession`. Returns whether it was posted.
 */
export async function showResults(sessionId, ranking) {
  const session = sessions.get(sessionId);
  const card = session?.status === CHALLENGE_STATUS.running && Array.isArray(ranking) ? resultsCard(session, ranking) : "";
  if (!card) return false;
  await tell(session, card);
  return true;
}

/**
 * Settle a bet on a player's character: the items lost are taken, `take` pfennigs of coins are taken (what the character does not have is `debt`: a promissory note comes later), `give` pfennigs are paid in coins. The owner's client does it, bounded by what its player confirmed in the betting dialog (one settling per confirmed bet). Never throws.
 *
 * @param {string} sessionId
 * @param {string} tokenUuid a player of the session
 * @param {{take?: number, items?: string[], give?: number, receive?: object[], creditors?: string[]}} spec `creditors` are the names of those the debt is owed to (the debtor's promissory notes name them)
 * @returns {Promise<{ok: boolean, taken?: number, debt?: number, given?: number, lost?: string[], reason?: string}>}
 */
export async function settle(sessionId, tokenUuid, spec = {}) {
  const session = sessions.get(sessionId);
  const player = session?.participants.find(entry => entry.tokenUuid === tokenUuid);
  const user = player ? game.users.get(player.userId) : null;
  if (session?.status !== CHALLENGE_STATUS.running || !user?.active) return { ok: false, reason: "refused" };
  const payload = { tokenUuid, take: spec.take, items: spec.items, give: spec.give, receive: spec.receive, creditors: spec.creditors };
  console.log(`Scarmark | bet | ${session.game.macroName}: settling ${player.actorName} (${user.name})`, payload);
  try {
    if (user.id === game.user.id) return await settleFor(payload);
    const reply = await withDeadline(user.query(QUERIES.challengeSettle, { challengeId: session.id, ...payload }, { timeout: CHALLENGE_HAS_WAIT_MS }), CHALLENGE_HAS_WAIT_MS);
    console.log(`Scarmark | bet | ${session.game.macroName}: ${player.actorName} answered`, reply);
    return reply?.ok === true ? reply : { ok: false, reason: reply?.reason ?? "noAnswer" };
  } catch (error) {
    console.warn("Scarmark | a bet could not be settled", error);
    return { ok: false, reason: "failed" };
  }
}

/**
 * Post the card of a bet, the same in every game: "<game>: <title>", then for each row "<character> <verb>:" with a list of the money (the coins as counted out: "2x Pfennig, 5x Gulden") and of the things (only listed, not counted as money), and, for a row with a debt, "<character> nemá <sum> na doplacení. Dlužní úpis vytvořen."
 *
 * @param {string} sessionId
 * @param {{ title: string, rows: {tokenUuid: string, verb: string, parts: {heading?: string, counts?: number[], amount?: number, items?: string[]}[], debt?: number, owed?: number}[], rolls?: Roll[] }} card `result` ({icon, text}) is a line above the rows and a part may have an `icon` before its heading (Font Awesome classes); `counts` are the coins of each kind (Pfennig, Griwna, Gulden), `amount` is a sum of pfennigs written in the fewest coins, `rolls` the dice that were rolled for the card (shown with it)
 * @returns {Promise<boolean>} whether it was posted
 */
export async function betCard(sessionId, { title, rows, rolls, result } = {}) {
  const session = sessions.get(sessionId);
  if (!session || typeof title !== "string" || !Array.isArray(rows) || !rows.length) return false;
  const nameOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid)?.actorName ?? "";
  const iconOf = ({ icon } = {}) => (typeof icon === "string" && /^[a-z0-9 -]{1,60}$/.test(icon) ? `<i class="${icon}"></i> ` : "");
  const head = result ? cardLine(`<strong>${esc(result.text)}</strong> ${iconOf(result)}`) + cardSep : "";
  const body = rows.map(row => {
    const parts = (row.parts ?? []).map(part => {
      const money = Array.isArray(part.counts) ? countsWords(part.counts) : part.amount > 0 ? moneyWords(part.amount) : "";
      const things = (part.items ?? []).join(", ");
      const lines = [money && `${T("betMoney")}: ${money}`, things && `${T("betThings")}: ${things}`].filter(Boolean);
      return (part.heading || iconOf(part) ? cardLine(`${iconOf(part)}<em>${esc(part.heading ?? "")}</em>`) : "") + cardList((lines.length ? lines : [T("betNothing")]).map(esc));
    }).join("");
    const debt = row.debt > 0 ? cardLine(esc(T("betDebt", { name: nameOf(row.tokenUuid), sum: moneyWords(row.debt) }))) : "";
    const owed = row.owed > 0 ? cardLine(esc(T("betOwed", { name: nameOf(row.tokenUuid), sum: moneyWords(row.owed) }))) : "";
    return cardLine(`<strong>${esc(nameOf(row.tokenUuid))}</strong> ${esc(row.verb)}:`) + parts + debt + owed;
  }).join(cardSep);
  await tellBets(session, title, head + body, Array.isArray(rolls) ? rolls.filter(roll => Number.isFinite(roll?.total)) : []);
  return true;
}

/**
 * Every player puts a stake into the pot of the game, at once, with the same betting dialog (coins and items; nothing may be staked too: a player who stakes nothing plays for the honour). A player who picks "Stop playing" is out of the session. A solo game has no pot. The stakes are posted as a bet card. Never throws.
 *
 * @returns {Promise<{ok: boolean, entries?: {tokenUuid: string, userId: string, status: string, counts: number[], coins: number, items: {id: string, name: string, value: number}[], value: number}[]}>} status is "answered", "withdrawn" or "timeout" (a stake of nothing)
 */
export async function stake(sessionId, rawRequest = {}) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running) return { ok: false, reason: "refused" };
  const players = session.participants.filter(player => !session.withdrawn.includes(player.tokenUuid));
  const entries = await Promise.all(players.map(async player => {
    const blank = { tokenUuid: player.tokenUuid, userId: player.userId, status: "answered", counts: [0, 0, 0], coins: 0, items: [], value: 0 };
    // A game for honor stakes nothing; a solo game has no pot either way.
    if (session.play === "honor") return blank;
    const request = { prompt: rawRequest.prompt, seconds: rawRequest.seconds, stakes: [{ title: T("potTitle"), note: T("potNote"), odds: 1 }], pot: true, tokenUuid: player.tokenUuid, ...(rawRequest.repeat === true ? { repeat: true } : {}), ...(session.play === "money" ? { mode: "money", ante: session.ante } : session.play === "items" ? { mode: "items" } : {}) };
    const answer = await ask(sessionId, player.userId, request);
    const entry = { tokenUuid: player.tokenUuid, userId: player.userId, status: "timeout", counts: [0, 0, 0], coins: 0, items: [], value: 0 };
    // The x of the question: `ask` has already put the player out of the game (withdrawUser).
    if (answer.reason === "withdrawn") entry.status = "withdrawn";
    else if (answer.ok && Array.isArray(answer.stakes)) Object.assign(entry, { status: "answered", ...answer.stakes[0] });
    return entry;
  }));
  await betCard(sessionId, { title: T("potStakeTitle"), rows: entries.filter(entry => entry.value > 0).map(entry => ({ tokenUuid: entry.tokenUuid, verb: T("verbStakes"), parts: [{ counts: entry.counts, items: entry.items.map(item => item.name) }] })) });
  return { ok: true, entries };
}

/** A game for honor is over: each winner gets a point on the tally of the session, and a card posts the tally. */
async function tallyHonor(session, winners) {
  for (const tokenUuid of winners) session.tally[tokenUuid] = (session.tally[tokenUuid] ?? 0) + 1;
  const lines = session.participants.map(player => cardLine(`<strong>${esc(player.actorName)}</strong>: ${session.tally[player.tokenUuid] ?? 0}`));
  await tellBets(session, T("honorTally"), lines.join(""));
  return { ok: true, pot: 0 };
}

/**
 * Pay the pot of a game when it is over: whoever is in the first place of `ranking` (a tie shares it) wins what the others staked, in coins, split equally; the others lose their stakes (the coins by value, the items for good). A player who staked nothing neither loses nor wins. A loss beyond a player's coins is a debt (a promissory note). Posts the bet card. On a draw no item moves: every staked item stays with its owner and the players who staked are asked to agree who takes what (`agreeOnDrawItems`). Never throws.
 *
 * @param {string} sessionId
 * @param {object[]} entries as `stake` returned them
 * @param {object[]} ranking as for `finishSession`
 * @returns {Promise<{ok: boolean, pot?: number}>}
 */
export async function payPot(sessionId, entries, ranking) {
  const session = sessions.get(sessionId);
  if (session?.status !== CHALLENGE_STATUS.running || !Array.isArray(entries)) return { ok: false };
  const rows = rankingRows({ participants: session.participants, ranking });
  const winners = new Set(rows.filter(row => row.place === 1).map(row => row.tokenUuid));
  if (session.play === "honor") return tallyHonor(session, winners);
  const staked = entries.filter(entry => entry.value > 0);
  const winning = staked.filter(entry => winners.has(entry.tokenUuid));
  const losing = staked.filter(entry => !winners.has(entry.tokenUuid));
  if (!winning.length) return { ok: true, pot: 0 };
  // Items go to a single winner only; with several winners (a draw) they stay with their owners.
  const move = winning.length === 1;
  const drawItems = !move && staked.some(entry => entry.items.length);
  const coins = losing.reduce((sum, entry) => sum + entry.coins, 0);
  const itemsToMove = move && losing.some(entry => entry.items.length);
  let pot = 0;
  if (coins || itemsToMove || drawItems) {
    const paid = coins || itemsToMove ? await payStakes(session, winning, losing, move) : { pot: 0, cardRows: [] };
    pot = paid.pot;
    if (drawItems) await tellBets(session, T("potResultTitle"), cardLine(esc(T("potDrawItems"))));
    if (paid.cardRows.length) await betCard(sessionId, { title: T("potResultTitle"), rows: paid.cardRows });
  }
  if (drawItems) await agreeOnDrawItems(session, staked, [...winners]);
  return { ok: true, pot };
}

/**
 * Move the stakes of the losers to the winners: the coins split equally among the winners (the first one gets what does not split), the items only to a single winner (`move`), who keeps their own staked item too. A loser who has less than the stake loses all the coins and owes the rest: the winners are paid what was really taken and get a promissory note ("Dlužní úpis - věřitel") for their share of the rest, the loser one ("Dlužní úpis - dlužník") for each of them.
 * @returns {Promise<{pot: number, cardRows: object[]}>} the coins really paid and the rows of the bet card
 */
async function payStakes(session, winning, losing, move) {
  const nameOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid)?.actorName ?? "";
  const cardRows = [];
  const won = [];
  const creditorNotes = winning.map(() => []);
  const owedTo = winning.map(() => 0);
  let pot = 0;
  for (const entry of losing) {
    const done = await settle(session.id, entry.tokenUuid, { take: entry.coins, items: move ? entry.items.map(item => item.id) : [], creditors: winning.map(winner => nameOf(winner.tokenUuid)) });
    if (Array.isArray(done.moved)) won.push(...done.moved);
    pot += done.taken ?? 0;
    if (done.iou && done.debt > 0) {
      const female = isFemale(fromUuidSync(entry.tokenUuid)?.actor);
      debtShares(done.debt, winning.length).forEach((sum, index) => {
        if (sum <= 0) return;
        creditorNotes[index].push(iouItem("creditor", { debtor: nameOf(entry.tokenUuid), female, sum, creditor: nameOf(winning[index].tokenUuid) }));
        owedTo[index] += sum;
      });
    }
    cardRows.push({ tokenUuid: entry.tokenUuid, verb: T("verbLoses"), parts: [{ counts: entry.counts, items: move ? (done.lost ?? []) : [] }], debt: done.iou ? done.debt : 0 });
  }
  const share = Math.floor(pot / winning.length);
  for (const [index, entry] of winning.entries()) {
    const give = share + (index === 0 ? pot - share * winning.length : 0);
    const done = await settle(session.id, entry.tokenUuid, { give, receive: [...(move ? won : []), ...creditorNotes[index]] });
    cardRows.push({ tokenUuid: entry.tokenUuid, verb: T("verbWins"), parts: [{ amount: give, items: move ? (done.received ?? []).filter(name => !name.startsWith(T("iouCreditor"))) : [] }], owed: owedTo[index] });
  }
  return { pot, cardRows };
}

/**
 * A draw with staked items: the items stay with their owners. Every user who staked is shown, at once, who drew and what each player staked, and the game waits until all of them confirmed (or the longest question time ran out); the players then hand the items over among themselves. The x of the dialog leaves the game, as for any question.
 */
async function agreeOnDrawItems(session, staked, winners) {
  const nameOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid)?.actorName ?? "";
  const items = staked.filter(entry => entry.items.length).map(entry => `${nameOf(entry.tokenUuid)}: ${entry.items.map(item => item.name).join(", ")}`).join("; ");
  const prompt = T("potDrawPrompt", { winners: winners.map(nameOf).join(", "), items }).slice(0, CHALLENGE_ASK.maxPrompt);
  const users = [...new Set(staked.map(entry => entry.userId))];
  await Promise.all(users.map(userId => ask(session.id, userId, { prompt, choices: [T("potDrawAgreed")], seconds: CHALLENGE_ASK.max })));
}

/**
 * After a reload: put back what this client had (the challenges it accepted, the pledges of its players, the running sessions it leads), then ask the challenger about each interrupted game, one after the other. Continue runs the game macro again with `resumed: true` and the game goes on from its saved state (`saveState`); End, or the x, closes it with a chat card and nothing is paid. Called once at ready.
 */
export async function resumeSessions() {
  restoreAccepted();
  restorePledges();
  const stored = Object.values(loadStored("sessions")).filter(session => session?.status === CHALLENGE_STATUS.running && session.initiator?.userId === game.user.id);
  // All of them back in memory first, so a save while the first dialog is open keeps the others.
  for (const session of stored) sessions.set(session.id, session);
  for (const session of stored) await ((await askResume(session)) ? resume(session) : endInterrupted(session));
}

/** Continue (true) or End (false, also the x) for an interrupted game. */
async function askResume(session) {
  const answer = await DialogV2.wait({
    window: { title: T("resumeTitle") },
    content: `<p>${esc(T("resumePrompt", { game: session.game.macroName }))}</p>`,
    buttons: [{ action: "continue", label: T("resumeContinue"), default: true, callback: () => true }, { action: "end", label: T("resumeEnd"), callback: () => false }],
    rejectClose: false
  });
  return answer === true;
}

/** Go on with a game: a player who is no longer valid (offline, token or ownership gone) is withdrawn and named in a toast, then the macro runs again. Without the challenger's token the game cannot go on and ends. */
async function resume(session) {
  const dropped = [];
  for (const player of session.participants) {
    if (session.withdrawn.includes(player.tokenUuid) || await stillValid(player)) continue;
    session.withdrawn.push(player.tokenUuid);
    dropped.push(player.actorName);
  }
  // A round that was open when the world closed is not running any more.
  session.roundOpen = false;
  if (dropped.length) warn("SCARMARK.Challenge.resumeInvalid", { names: dropped.join(", ") });
  const token = await fromUuid(session.initiator.tokenUuid);
  if (token?.documentName !== "Token") {
    warn("SCARMARK.Challenge.resumeFailed", { game: session.game.macroName });
    return endInterrupted(session);
  }
  await saveStored();
  await start(session, token, true);
}

/** End an interrupted game without a result: nothing is paid, a chat card says so. */
async function endInterrupted(session) {
  session.status = CHALLENGE_STATUS.cancelled;
  keep(session);
  await saveStored();
  await speak(null, cardHtml({ body: cardLine(esc(T("resumeEnded", { game: session.game.macroName }))) }), { alias: session.game.macroName });
}

export const challengesApi = { listGames: listChallengeGames, getSession, saveState, finishSession, showResults, settle, betCard, stake, payPot, playForAgain, moneyText: moneyWords, ask, aim, aimResult, hasItem, round, roundNote };

/** Register the three user queries (the init hook). */
export function registerChallengeQueries() {
  CONFIG.queries[QUERIES.challengeInvite] = handleInvite;
  CONFIG.queries[QUERIES.challengeAsk] = handleAsk;
  CONFIG.queries[QUERIES.challengeAim] = handleAim;
  CONFIG.queries[QUERIES.challengeAimResult] = handleAimResult;
  CONFIG.queries[QUERIES.challengeHas] = handleHas;
  CONFIG.queries[QUERIES.challengeSettle] = handleSettle;
}
