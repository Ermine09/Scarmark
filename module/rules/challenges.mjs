/** Challenges to a game: the pure rules (which macros are games, how many players, who is invited, what an answer comes to, who plays). helpers/challenges.mjs does the rest with Foundry. */
import { CHALLENGE_AIM, CHALLENGE_RESPONSE, CHALLENGE_ASK, CHALLENGE_REPLY, CHALLENGE_TEXT, COIN_CHANGE_VALUES } from "../config/index.mjs";
import { nameKey } from "./names.mjs";

/** A whole number from a number or a numeric string; null for anything else. */
function integerOrNull(value) {
  const usable = typeof value === "number" || (typeof value === "string" && value.trim() !== "");
  const number = usable ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : null;
}
const between = (value, min, max) => Math.min(max, Math.max(min, value));

/** The seconds an invited player has to answer: the setting's value kept between the least and the most (a missing or invalid one gives the initial). */
export const responseSecondsOf = (value) => between(integerOrNull(value) ?? CHALLENGE_RESPONSE.initial, CHALLENGE_RESPONSE.min, CHALLENGE_RESPONSE.max);

/** The seconds a player may look at the result of a shot (the answer of a game, kept between the least and the most). */
export const resultSecondsOf = (value) => between(integerOrNull(value) ?? CHALLENGE_AIM.resultSeconds.initial, CHALLENGE_AIM.resultSeconds.min, CHALLENGE_AIM.resultSeconds.max);

/** The seconds a game gives a player to answer a question of `ask`. */
export const askSecondsOf = (value) => between(integerOrNull(value) ?? CHALLENGE_ASK.initial, CHALLENGE_ASK.min, CHALLENGE_ASK.max);

/**
 * The games: the script macros the user can run that sit in the folder of that name or in any folder below it. Chat macros, macros elsewhere and macros the user cannot run are not games.
 *
 * @param {{ macros: {uuid: string, name: string, type: string, folderId: string|null, executable: boolean, bet?: string}[], folders: {id: string, parentId: string|null, name: string}[], folderName: string }} data plain data of the world
 * @returns {{macroUuid: string, name: string, bet: string}[]} sorted by name; `bet` is "free" (every player bets what they like) or "ante" (one bet the challenger sets)
 */
export function gameMacros({ macros, folders, folderName }) {
  const wanted = nameKey(folderName);
  const inside = new Set(wanted ? folders.filter(folder => nameKey(folder.name) === wanted).map(folder => folder.id) : []);
  // Folders nest only a few levels, so growing the set until nothing joins it is as short as walking the tree; a loop of parents ends because a folder joins once.
  for (let grew = inside.size > 0; grew;) {
    grew = false;
    for (const folder of folders) {
      if (!inside.has(folder.id) && inside.has(folder.parentId)) { inside.add(folder.id); grew = true; }
    }
  }
  return macros
    .filter(macro => macro.type === "script" && macro.executable && inside.has(macro.folderId))
    .map(macro => ({ macroUuid: macro.uuid, name: macro.name, bet: macro.bet === "free" ? "free" : "ante" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Who is invited. One invitation goes to each user that owns an opponent token, listing every token of theirs that was picked; a user that is not connected is listed apart. A token of the challenger, one the challenger owns, a copy of a token already listed and one with no owner at all invite nobody. Who owns a token is decided by the caller (a token that no player owns belongs to the GM, who is invited like anybody else).
 *
 * @param {{ initiator: {userId: string, tokenUuids: string[]}, tokens: {uuid: string, name: string, actorUuid: string, actorName: string, owners: {id: string, name: string, active: boolean}[]}[] }} data
 * @returns {{ invites: {userId: string, userName: string, options: {tokenUuid: string, tokenName: string, actorUuid: string, actorName: string}[]}[], unreachable: {userId: string, userName: string}[] }}
 */
export function inviteGroups({ initiator, tokens }) {
  const invites = new Map();
  const unreachable = new Map();
  const seen = new Set();
  for (const token of tokens) {
    if (initiator.tokenUuids.includes(token.uuid) || seen.has(token.uuid)) continue;
    seen.add(token.uuid);
    if (token.owners.some(owner => owner.id === initiator.userId)) continue;
    for (const owner of token.owners) {
      if (!owner.active) { unreachable.set(owner.id, { userId: owner.id, userName: owner.name }); continue; }
      if (!invites.has(owner.id)) invites.set(owner.id, { userId: owner.id, userName: owner.name, options: [] });
      invites.get(owner.id).options.push({ tokenUuid: token.uuid, tokenName: token.name, actorUuid: token.actorUuid, actorName: token.actorName });
    }
  }
  return { invites: [...invites.values()], unreachable: [...unreachable.values()] };
}

/**
 * What an answer to an invitation comes to. Only a clear "accept" that arrives in time and names offered characters is an acceptance (an invitation with a single character needs no name); a late answer is expired, everything else (no answer, a refusal, nonsense) is declined. Every offered character that is named plays.
 *
 * @param {{ invite: { options: {tokenUuid: string}[] }, reply: unknown, now: number, deadline: number }} data
 * @returns {{ status: string, options?: object[] }} the options that play, in the order they were offered
 */
export function judgeReply({ invite, reply, now, deadline }) {
  if (now > deadline) return { status: CHALLENGE_REPLY.expired };
  if (!reply || typeof reply !== "object" || reply.accept !== true) return { status: CHALLENGE_REPLY.declined };
  const named = Array.isArray(reply.tokenUuids) ? reply.tokenUuids : [reply.tokenUuid];
  const picked = invite.options.filter(candidate => named.includes(candidate.tokenUuid));
  const options = picked.length ? picked : invite.options.length === 1 ? invite.options : [];
  return options.length ? { status: CHALLENGE_REPLY.accepted, options } : { status: CHALLENGE_REPLY.declined };
}

/**
 * The players: the challenger's characters first, then the ones that accepted, in the order they were invited. A token that is there already is left out. There is no limit on the players, and the challenger alone is a solo game. A user may field several characters: each is a player.
 *
 * @param {{ initiators: object[], accepted: object[] }} data each player { userId, userName, tokenUuid, tokenName, actorUuid, actorName }
 * @returns {{ participants: object[], dropped: {userId: string, reason: string}[] }}
 */
export function finalRoster({ initiators, accepted }) {
  const participants = [...initiators];
  const dropped = [];
  for (const player of accepted) {
    const twice = participants.some(known => known.tokenUuid === player.tokenUuid);
    if (twice) dropped.push({ userId: player.userId, reason: "duplicate" });
    else participants.push(player);
  }
  return { participants, dropped };
}

/**
 * A betting question: `stakes: [{ title, note, odds }]` are the things a player may put a stake on (a title, a grey line saying what it means, and how many times the stake is won; the dialog works out the winnings itself); the answer is a stake for each, or the player leaving the game. `maxStake` is the most for one of them, in pfennigs; `mode` "money" is a game of a fixed bet (`ante`, pfennigs: the stake is exactly that, in coins) and "items" a game of one item each (any value); none is a free bet; `pot: true` makes it the entry into a game's pot (what the winner takes: no winnings are shown, and a stake of nothing may be confirmed); `tokenUuid` is the character that bets (its player's dialog offers its coins and items). Nothing limits a stake to what the character holds: a loss beyond it is a debt. Null when anything is not as said.
 */
function stakesRequest(raw, prompt, text) {
  const { maxChoices, maxChoice, maxNote, maxStake, maxOdds } = CHALLENGE_ASK;
  if (prompt === null || !Array.isArray(raw.stakes) || raw.stakes.length < 1 || raw.stakes.length > maxChoices || raw.choices !== undefined || raw.multi || raw.groups !== undefined) return null;
  const stakes = raw.stakes.map(cell => ({ title: text(cell?.title, maxChoice), note: typeof cell?.note === "string" ? cell.note.slice(0, maxNote) : "", odds: Number(cell?.odds), ...(typeof cell?.icon === "string" && /^[a-z0-9 -]{1,60}$/.test(cell.icon) ? { icon: cell.icon } : {}) }));
  if (stakes.some(cell => cell.title === null || !Number.isFinite(cell.odds) || cell.odds < 1 || cell.odds > maxOdds)) return null;
  const most = raw.maxStake === undefined ? maxStake : integerOrNull(raw.maxStake);
  const tokenUuid = text(raw.tokenUuid, 200);
  const mode = raw.mode === "money" || raw.mode === "items" ? raw.mode : "";
  const ante = mode === "money" ? integerOrNull(raw.ante) : 0;
  if (raw.mode !== undefined && !mode || (mode === "money" && (ante === null || ante < 1 || ante > maxStake))) return null;
  return most !== null && most >= 1 && most <= maxStake ? { prompt, stakes, seconds: askSecondsOf(raw.seconds), maxStake: most, ...(tokenUuid ? { tokenUuid } : {}), ...(raw.pot === true ? { pot: true } : {}), ...(raw.wheel === true ? { wheel: true } : {}), ...(mode ? { mode } : {}), ...(mode === "money" ? { ante } : {}), ...(mode === "money" && raw.repeat === true ? { repeat: true } : {}) } : null;
}

/**
 * The stakes of an answer to a betting question, checked: for each thing to stake on, `counts` (the coins of each kind) and `items` ({ id, name, value }: an item is staked once, in one place, for its value), (`counts`: how many Pfennig, Griwna and Gulden; `coins` is their value in pfennigs) with the `value` of the two together worked out. Null when anything is not as said.
 */
function stakesOf(request, given) {
  const { maxChoice, maxStakeItems } = CHALLENGE_ASK;
  const values = [...COIN_CHANGE_VALUES].reverse();
  if (!Array.isArray(given) || given.length !== request.stakes.length) return null;
  const seen = new Set();
  const stakes = [];
  for (const entry of given) {
    const items = Array.isArray(entry?.items) ? entry.items : null;
    const counts = Array.isArray(entry?.counts) && entry.counts.length === values.length && entry.counts.every(count => Number.isInteger(count) && count >= 0 && count <= request.maxStake) ? entry.counts : null;
    if (!counts || !items || items.length > maxStakeItems) return null;
    const clean = [];
    for (const item of items) {
      const id = typeof item?.id === "string" && item.id !== "" && item.id.length <= 100 ? item.id : null;
      if (!id || seen.has(id) || typeof item.name !== "string" || !Number.isInteger(item.value) || item.value < 0 || item.value > request.maxStake) return null;
      seen.add(id);
      clean.push({ id, name: item.name.slice(0, maxChoice), value: item.value });
    }
    const coins = counts.reduce((sum, count, index) => sum + count * values[index], 0);
    const value = coins + clean.reduce((sum, item) => sum + item.value, 0);
    if (value > request.maxStake) return null;
    if (request.mode === "money" && (clean.length || coins !== request.ante)) return null;
    if (request.mode === "items" && (clean.length !== 1 || coins !== 0)) return null;
    stakes.push({ counts, coins, items: clean, value });
  }
  return { stakes };
}

/** The groups of a board question: consecutive runs of the choices, each with a title (may be empty) and a size; they must cover all the choices. Null when they do not. */
function groupsOf(raw, count) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const groups = raw.map(group => ({ title: typeof group?.title === "string" ? group.title.slice(0, 40) : "", size: integerOrNull(group?.size) }));
  return groups.every(group => group.size !== null && group.size >= 1) && groups.reduce((sum, group) => sum + group.size, 0) === count ? groups : null;
}

/**
 * A question a game puts to a player, as it will be asked: a prompt and 1 to 12 different choices of text; null when it is anything else. With `multi: { min, max }` (or `true`: any number of them) the player ticks some of the choices instead of picking one; the numbers are whole, 0 <= min <= max. With `groups: [{ title, size }]` (a single question only) the choices are shown as a board: consecutive runs of the choices under a title, the sizes adding up to the number of choices <= the number of choices.
 */
export function askRequest(raw) {
  const { maxChoices, maxPrompt, maxChoice } = CHALLENGE_ASK;
  const text = (value, most) => (typeof value === "string" && value.trim() !== "" && value.length <= most ? value : null);
  const prompt = text(raw?.prompt, maxPrompt);
  if (raw?.stakes !== undefined) return stakesRequest(raw, prompt, text);
  const choices = Array.isArray(raw?.choices) ? raw.choices.map(choice => text(choice, maxChoice)) : [];
  const valid = prompt !== null && choices.length >= 1 && choices.length <= maxChoices && choices.every(choice => choice !== null) && (Boolean(raw.multi && raw.row) || new Set(choices).size === choices.length);
  if (!valid) return null;
  const request = { prompt, choices, seconds: askSecondsOf(raw.seconds) };
  // The choice that leaves the game (added by `roundRequests`): its button stands at the far left, away from the ones that are pressed by habit.
  if (!raw.multi && raw.groups === undefined && typeof raw.leave === "string" && choices.includes(raw.leave)) request.leave = raw.leave;
  if (raw.groups !== undefined) {
    const groups = groupsOf(raw.groups, choices.length);
    if (!groups || raw.multi) return null;
    request.groups = groups;
  }
  if (!raw.multi) return request;
  const limits = typeof raw.multi === "object" ? raw.multi : {};
  const min = limits.min === undefined ? 0 : integerOrNull(limits.min);
  const max = limits.max === undefined ? choices.length : integerOrNull(limits.max);
  return min !== null && max !== null && min >= 0 && min <= max && max <= choices.length ? { ...request, multi: { min, max }, ...(raw.row ? { row: true } : {}) } : null;
}

/**
 * What a player's reply to a question comes to: { value } (one choice picked) or { values } (a ticked list, in the order of the choices); null when the reply is not an answer to this question (an index out of range, a box ticked twice, too few or too many).
 *
 * @param {{ choices: string[], multi?: {min: number, max: number} }} request as returned by askRequest
 * @param {unknown} reply { choice } of a single question, { choices: [index] } of a multiple one
 */
export function answerOf(request, reply) {
  // The x of any question is leaving the game, the same as the quit button of the stakes.
  if (reply?.quit === true) return { quit: true };
  if (request.stakes) return stakesOf(request, reply?.stakes);
  const valid = (index) => Number.isInteger(index) && index >= 0 && index < request.choices.length;
  if (!request.multi) return valid(reply?.choice) ? { value: request.choices[reply.choice] } : null;
  const picked = reply?.choices;
  const fine = Array.isArray(picked) && picked.every(valid) && new Set(picked).size === picked.length && picked.length >= request.multi.min && picked.length <= request.multi.max;
  const indexes = [...picked ?? []].sort((a, b) => a - b);
  return fine ? { values: indexes.map(index => request.choices[index]), ...(request.row ? { indexes } : {}) } : null;
}

/** The bet a challenger wrote: one line of text kept to the longest allowed; nothing (an empty text) when it is not text. */
export function wagerOf(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, CHALLENGE_TEXT.maxWager) : "";
}

/** Whether a character holds an item of this name (case, spacing and dash kind do not matter) of which at least one is left. An item with no quantity counts as one. */
export function hasItemNamed(items, name) {
  const wanted = nameKey(name);
  return wanted !== "" && items.some(item => nameKey(item?.name) === wanted && (item.quantity ?? 1) > 0);
}

/** A score of a ranking: a finite number or a short list of them (compared one by one, the first deciding); null when it is neither. */
function scoreOf(value) {
  const list = Array.isArray(value) ? value : [value];
  return list.length > 0 && list.length <= 10 && list.every(Number.isFinite) ? list : null;
}

/** Orders two scores, the higher first: a missing number counts as 0. */
function byScore(a, b) {
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (b[index] ?? 0) - (a[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The list of the results, best first, with every player of the session in it. The game names the players it ranked in `ranking`, `[{ tokenUuid, detail?, score?, place? }]`:
 * - when every one of them has a `score` (a number or a list of numbers, the higher the better, a list compared one by one) Scarmark orders them by it, best first, and players with the same score tie (1, 2, 2, 4);
 * - otherwise they stay in the order the game gave, the same `place` is a tie and a missing one is the position.
 * A player the game does not name comes last, tied. Tokens that are not players and repeated tokens are left out, and a ranking that is not a list gives no results at all.
 *
 * @param {{ participants: {tokenUuid: string, actorName: string, userName: string}[], ranking: unknown }} data
 * @returns {{ place: number, tokenUuid: string, actorName: string, userName: string, detail: string }[]}
 */
export function rankingRows({ participants, ranking }) {
  if (!Array.isArray(ranking)) return [];
  const waiting = new Map(participants.map(player => [player.tokenUuid, player]));
  const named = [];
  for (const entry of ranking) {
    const player = waiting.get(entry?.tokenUuid);
    if (!player) continue;
    waiting.delete(entry.tokenUuid);
    named.push({ player, entry, score: scoreOf(entry.score), detail: typeof entry.detail === "string" ? entry.detail.trim().slice(0, CHALLENGE_TEXT.maxDetail) : "" });
  }
  const scored = named.length > 0 && named.every(item => item.score);
  if (scored) named.sort((a, b) => byScore(a.score, b.score));
  const rows = [];
  for (const item of named) {
    const previous = rows.at(-1);
    const given = integerOrNull(item.entry.place);
    const place = scored ? (previous && byScore(previous.score, item.score) === 0 ? previous.place : rows.length + 1) : given !== null && given >= 1 ? given : rows.length + 1;
    rows.push({ place, score: item.score, tokenUuid: item.player.tokenUuid, actorName: item.player.actorName, userName: item.player.userName, detail: item.detail });
  }
  const last = rows.length + 1;
  for (const player of waiting.values()) rows.push({ place: last, tokenUuid: player.tokenUuid, actorName: player.actorName, userName: player.userName, detail: "" });
  return rows.map(row => ({ place: row.place, tokenUuid: row.tokenUuid, actorName: row.actorName, userName: row.userName, detail: row.detail }));
}

/** The data-only copy of a session that a game macro gets: nothing in it is shared with the session that is kept. */
export const sessionSnapshot = (session) => JSON.parse(JSON.stringify(session));

/**
 * What one player's answer to a round comes to: "withdrawn" (the withdraw choice, the player is out of the later rounds), "answered" (any other choice, the ticked ones of a multiple question in `values` with `indexes` for a row, or the stakes of a betting question in `stakes`; a player that leaves a betting question is withdrawn), "timeout" (no answer in time, offline or refused).
 *
 * @param {{ok?: boolean, value?: string}|null} answer the result of an ask
 * @param {string} withdrawText the text of the withdraw choice
 * @returns {{status: string, value: string}}
 */
export function roundOutcome(answer, withdrawText) {
  // The x of the question comes back from `ask` as a failed answer with this reason: it is leaving the game, not running out of time.
  if (answer?.reason === "withdrawn") return { status: "withdrawn", value: "" };
  if (!answer?.ok) return { status: "timeout", value: "" };
  if (answer.quit === true) return { status: "withdrawn", value: "" };
  if (Array.isArray(answer.stakes)) return { status: "answered", value: "", stakes: answer.stakes };
  if (Array.isArray(answer.values)) return { status: "answered", value: "", values: answer.values, ...(answer.indexes ? { indexes: answer.indexes } : {}) };
  if (typeof answer.value !== "string") return { status: "timeout", value: "" };
  return answer.value === withdrawText ? { status: "withdrawn", value: "" } : { status: "answered", value: answer.value };
}

/**
 * The questions of one round, one for each player asked: the request of the game (`prompt`, `choices`, `seconds`, `multi`, `row`, `groups`) with what `per[tokenUuid]` changes for that player (a prompt with the player's own hand, choices that are the player's own dice). A single question gets the withdraw choice at the end (a board gets it as a group of its own); a multiple one and a betting one do not (a betting question has its own button to leave). Players in `skip` are not asked.
 *
 * @param {object} raw what the game passed to `round`
 * @param {string[]} tokenUuids the players still in the game
 * @param {string} withdrawText the text of the withdraw choice
 * @returns {Map<string, object>|null} tokenUuid -> a request as `askRequest` returns it; null when any question is bad (the round is then refused whole)
 */
export function roundRequests(raw, tokenUuids, withdrawText) {
  const { per, skip, ...base } = raw ?? {};
  const asked = new Map();
  for (const tokenUuid of tokenUuids.filter(id => !(Array.isArray(skip) && skip.includes(id)))) {
    const own = { ...base, ...(per?.[tokenUuid] ?? {}) };
    if (!own.multi && !own.stakes && Array.isArray(own.choices)) {
      own.choices = [...own.choices, withdrawText];
      if (Array.isArray(own.groups)) own.groups = [...own.groups, { title: "", size: 1 }];
      else own.leave = withdrawText;
    }
    const request = askRequest(own);
    if (!request) return null;
    asked.set(tokenUuid, request);
  }
  return asked;
}

/**
 * What to do with a shipped game when the world starts: make the macro when there is none; leave it when it is the same text; bring it up to date when the system made it (it has the flag) and the text differs; when somebody else made it (or edited it by hand) and the text differs, put the old one away and make a new one, so nothing the owner wrote is lost.
 *
 * @param {{command: string, managed: boolean}|null} existing the macro of that game in the world
 * @param {string} source the text of the shipped game
 * @returns {"create"|"none"|"update"|"backup"}
 */
export function gameMacroPlan(existing, source) {
  if (!existing) return "create";
  if (existing.command === source) return existing.managed ? "none" : "update";
  return existing.managed ? "update" : "backup";
}

/** A short text of a question or a shot: text that is not empty and not longer than `most`; null for anything else. */
const shortText = (value, most) => (typeof value === "string" && value.trim() !== "" && value.length <= most ? value : null);

/** A whole number from `min` to `max`; null for anything else (a fraction too). */
const wholeBetween = (value, min, max) => (Number.isInteger(value) && value >= min && value <= max ? value : null);

/**
 * A shot a game asks a player to aim (the game Sejmi elfa): the skills to pick from ({ key, name }, 1 to CHALLENGE_AIM.maxSkills of them, different), the size of the picture to click on, how long the player has, and the shots and points counted so far. Null when it is anything else.
 *
 * @param {{title?: string, header?: string, skills: {key: string, name: string}[], size: {width: number, height: number}, tally?: {shots: number, total: number}, seconds?: number}} raw
 * @returns {{title: string, header: string, skills: {key: string, name: string}[], size: {width: number, height: number}, tally: {shots: number, total: number}, seconds: number}|null}
 */
export function aimRequest(raw) {
  const { maxSkills, maxSize, maxTally } = CHALLENGE_AIM;
  const { maxChoice, maxPrompt } = CHALLENGE_ASK;
  const skills = Array.isArray(raw?.skills) ? raw.skills.map(skill => ({ key: shortText(skill?.key, maxChoice), name: shortText(skill?.name, maxChoice) })) : [];
  const size = { width: wholeBetween(raw?.size?.width, 1, maxSize), height: wholeBetween(raw?.size?.height, 1, maxSize) };
  const tally = { shots: wholeBetween(raw?.tally?.shots ?? 0, 0, maxTally), total: wholeBetween(raw?.tally?.total ?? 0, 0, maxTally) };
  const header = raw?.header === undefined || raw.header === "" ? "" : shortText(raw.header, maxPrompt);
  const valid = skills.length >= 1 && skills.length <= maxSkills && skills.every(skill => skill.key !== null && skill.name !== null)
    && new Set(skills.map(skill => skill.key)).size === skills.length
    && size.width !== null && size.height !== null && tally.shots !== null && tally.total !== null && header !== null;
  return valid ? { title: shortText(raw.title, maxPrompt) ?? "", header, skills, size, tally, seconds: askSecondsOf(raw.seconds) } : null;
}

/**
 * What a player's reply to a shot comes to: { quit: true } when they left the game (closed the window), { key, aim: { x, y } } when the skill is one that was offered and the aim is a whole place inside the picture; null otherwise.
 *
 * @param {{skills: {key: string}[], size: {width: number, height: number}}} request as returned by aimRequest
 * @param {unknown} reply { key, x, y }
 */
export function aimAnswerOf(request, reply) {
  if (reply?.quit === true) return { quit: true };
  const x = wholeBetween(reply?.x, 0, request.size.width - 1);
  const y = wholeBetween(reply?.y, 0, request.size.height - 1);
  return x !== null && y !== null && request.skills.some(skill => skill.key === reply?.key) ? { key: reply.key, aim: { x, y } } : null;
}

/**
 * A shot as the game shows it to the player that took it: where it landed, the circles it could have landed in, the points and the text, and whether it was the last shot of the game (`last`: the window closes after it). Null when it is anything else; nothing but these fields is kept.
 *
 * @param {{landing: {x: number, y: number}, ring: {inner: number, outer: number}, points: number, text: string}} raw
 */
export function aimShotOf(raw) {
  const { maxSize, maxTally } = CHALLENGE_AIM;
  const radius = (value) => (Number.isFinite(value) && value >= 0 && value <= maxSize ? value : null);
  const landing = { x: wholeBetween(raw?.landing?.x, 0, maxSize), y: wholeBetween(raw?.landing?.y, 0, maxSize) };
  const ring = { inner: radius(raw?.ring?.inner), outer: radius(raw?.ring?.outer) };
  const points = wholeBetween(raw?.points, 0, maxTally);
  const text = shortText(raw?.text, CHALLENGE_ASK.maxPrompt);
  const valid = landing.x !== null && landing.y !== null && ring.inner !== null && ring.outer !== null && points !== null && text !== null;
  return valid ? { landing, ring, points, text, last: raw.last === true } : null;
}
