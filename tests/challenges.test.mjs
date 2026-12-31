// Challenges to a game: the rules (rules/challenges.mjs) and the challenge itself (helpers/challenges.mjs) with fake users, tokens and macros. What needs two connected clients is in docs/SMOKE_TEST.md.
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { withFlags } from "./support/fake-actors.mjs";
import { aimRequest, aimAnswerOf, aimShotOf, resultSecondsOf, gameMacros, inviteGroups, judgeReply, finalRoster, askRequest, answerOf, wagerOf, hasItemNamed, rankingRows, responseSecondsOf, askSecondsOf, sessionSnapshot, roundOutcome, roundRequests, gameMacroPlan } from "../module/rules/index.mjs";
import { challengeToGame, getSession, finishSession, ask, aim, aimResult, hasItem, listChallengeGames, round, stake, payPot, saveState, resumeSessions } from "../module/helpers/challenges.mjs";
import { saveStored } from "../module/helpers/challenge-store.mjs";
import { CHALLENGE_STATE_MAX_SIZE } from "../module/config/index.mjs";
import { handleInvite, handleAsk, handleHas } from "../module/helpers/challenge-dialogs.mjs";

/* -------------------------------------------- */
/*  Rules                                       */
/* -------------------------------------------- */

const script = (id, name, folderId, extra = {}) => ({ uuid: `Macro.${id}`, name, type: "script", folderId, executable: true, flag: undefined, ...extra });
const folders = [
  { id: "root", parentId: null, name: "Hospodské hry" },
  { id: "dice", parentId: "root", name: "Kostky" },
  { id: "deep", parentId: "dice", name: "Hluboko" },
  { id: "other", parentId: null, name: "Jiné" }
];

test("games are the script macros of the folder and of every folder below it", () => {
  const games = gameMacros({
    folderName: "Hospodské hry",
    folders,
    macros: [script("a", "Poker", "root"), script("b", "Kostky", "dice"), script("c", "Hluboká", "deep"), script("d", "Mimo", "other"), script("e", "Bez složky", null)]
  });
  assert.deepStrictEqual(games.map(entry => entry.name), ["Hluboká", "Kostky", "Poker"]);
});

test("chat macros, macros the user cannot run and macros outside the folder are not games", () => {
  const games = gameMacros({ folderName: "hospodské  hry", folders, macros: [script("a", "Chat", "root", { type: "chat" }), script("b", "Zakázaná", "root", { executable: false }), script("c", "Venku", "other"), script("d", "Hra", "root")] });
  assert.deepStrictEqual(games.map(entry => entry.name), ["Hra"]);
});

test("a folder name that matches nothing, or an empty one, finds no games; a folder loop ends", () => {
  const macros = [script("a", "Hra", "root")];
  assert.deepStrictEqual(gameMacros({ folderName: "Nic", folders, macros }), []);
  assert.deepStrictEqual(gameMacros({ folderName: "", folders, macros }), []);
  const loop = [{ id: "x", parentId: "y", name: "Hry" }, { id: "y", parentId: "x", name: "Jiná" }];
  assert.deepStrictEqual(gameMacros({ folderName: "Hry", folders: loop, macros: [script("a", "Hra", "y")] }).length, 1);
});

test("the response time is kept between 10 and 300 seconds, 60 when it is not a number", () => {
  assert.strictEqual(responseSecondsOf(undefined), 60);
  assert.strictEqual(responseSecondsOf(3), 10);
  assert.strictEqual(responseSecondsOf(9999), 300);
  assert.strictEqual(responseSecondsOf("45"), 45);
  assert.strictEqual(responseSecondsOf(null), 60);
  assert.strictEqual(askSecondsOf(1), 5);
});

const owner = (id, active = true) => ({ id, name: `User ${id}`, active });
const token = (uuid, owners) => ({ uuid, name: uuid, actorUuid: `Actor.${uuid}`, actorName: `Hero ${uuid}`, owners });
const me = { userId: "u0", tokenUuids: ["t0"] };

test("one invitation goes to each owner, and an owner of several tokens chooses among them", () => {
  const { invites } = inviteGroups({ initiator: me, tokens: [token("t1", [owner("u1")]), token("t2", [owner("u2")]), token("t3", [owner("u1")])] });
  assert.deepStrictEqual(invites.map(invite => [invite.userId, invite.options.map(option => option.tokenUuid)]), [["u1", ["t1", "t3"]], ["u2", ["t2"]]]);
});

test("the challenger's own token, tokens they own, duplicates and tokens without a player owner invite nobody", () => {
  const { invites, unreachable } = inviteGroups({ initiator: me, tokens: [token("t0", [owner("u0")]), token("t5", [owner("u0"), owner("u1")]), token("t1", [owner("u1")]), token("t1", [owner("u1")]), token("t6", [])] });
  assert.deepStrictEqual(invites.map(invite => invite.options.map(option => option.tokenUuid)), [["t1"]]);
  assert.deepStrictEqual(unreachable, []);
});

test("a token no player owns goes to the GM, who is invited like a player; the GM's own tokens invite nobody when the GM challenges", () => {
  const gm = { id: "gm", name: "GM", active: true };
  const asPlayer = inviteGroups({ initiator: me, tokens: [token("n1", [gm]), token("n2", [gm])] });
  assert.deepStrictEqual(asPlayer.invites.map(invite => [invite.userId, invite.options.map(option => option.tokenUuid)]), [["gm", ["n1", "n2"]]]);
  const asGM = inviteGroups({ initiator: { userId: "gm", tokenUuids: ["n1"] }, tokens: [token("n2", [gm]), token("t1", [owner("u1")])] });
  assert.deepStrictEqual(asGM.invites.map(invite => invite.userId), ["u1"]);
});

test("a disconnected owner is listed apart and not invited", () => {
  const { invites, unreachable } = inviteGroups({ initiator: me, tokens: [token("t1", [owner("u1", false)]), token("t2", [owner("u2")])] });
  assert.deepStrictEqual(invites.map(invite => invite.userId), ["u2"]);
  assert.deepStrictEqual(unreachable.map(entry => entry.userId), ["u1"]);
});

const invite = { options: [{ tokenUuid: "t1" }, { tokenUuid: "t3" }] };
test("only a clear acceptance in time naming an offered character is an acceptance", () => {
  const judge = (reply, now = 5) => judgeReply({ invite, reply, now, deadline: 10 }).status;
  assert.strictEqual(judge({ accept: true, tokenUuid: "t3" }), "accepted");
  assert.strictEqual(judge({ accept: true, tokenUuid: "t9" }), "declined");
  assert.strictEqual(judge({ accept: true }), "declined");
  assert.strictEqual(judge({ accept: false }), "declined");
  assert.strictEqual(judge({ accept: "yes", tokenUuid: "t1" }), "declined");
  assert.strictEqual(judge(null), "declined");
  assert.strictEqual(judge("nonsense"), "declined");
  assert.strictEqual(judge({ accept: true, tokenUuid: "t1" }, 11), "expired");
  assert.strictEqual(judge({ accept: true, tokenUuid: "t1" }, 10), "accepted");
  assert.strictEqual(judgeReply({ invite: { options: [{ tokenUuid: "t1" }] }, reply: { accept: true }, now: 1, deadline: 2 }).options[0].tokenUuid, "t1");
});

const player = (userId, tokenUuid) => ({ userId, userName: userId, tokenUuid, tokenName: tokenUuid, actorUuid: `A.${tokenUuid}`, actorName: tokenUuid });
test("the roster is the challenger and the accepted, without a token twice, with no limit; a user may play several characters", () => {
  const initiator = player("u0", "t0");
  const roster = finalRoster({ initiators: [initiator], accepted: [player("u1", "t1"), player("u1", "t2"), player("u2", "t1"), player("u3", "t3"), player("u4", "t4")] });
  assert.deepStrictEqual(roster.participants.map(entry => entry.tokenUuid), ["t0", "t1", "t2", "t3", "t4"]);
  assert.deepStrictEqual(roster.dropped, [{ userId: "u2", reason: "duplicate" }]);
  assert.deepStrictEqual(finalRoster({ initiators: [player("u0", "t0")], accepted: [] }).participants.map(entry => entry.tokenUuid), ["t0"], "alone is a solo game");
});

test("a question needs a prompt and 1 to 12 different texts; the time is kept in bounds", () => {
  assert.deepStrictEqual(askRequest({ prompt: "Roll?", choices: ["Roll"], seconds: 1 }), { prompt: "Roll?", choices: ["Roll"], seconds: 5 });
  assert.strictEqual(askRequest({ prompt: "", choices: ["a"] }), null);
  assert.strictEqual(askRequest({ prompt: "x", choices: [] }), null);
  assert.strictEqual(askRequest({ prompt: "x", choices: ["a", "a"] }), null);
  assert.strictEqual(askRequest({ prompt: "x", choices: [1] }), null);
  assert.strictEqual(askRequest({ prompt: "x", choices: Array.from({ length: 13 }, (_, i) => `c${i}`) }), null);
  assert.strictEqual(askRequest(null), null);
});

test("a snapshot shares nothing with the session", () => {
  const session = { participants: [{ userId: "u0" }] };
  const copy = sessionSnapshot(session);
  copy.participants[0].userId = "changed";
  assert.strictEqual(session.participants[0].userId, "u0");
});

/* -------------------------------------------- */
/*  The challenge                               */
/* -------------------------------------------- */

const notes = [];
let macros;
let executed;
let users;
let dialogGame;
let tokens;
let queries;
let tickedTokens;

/** A fake token document and its actor, owned by the named users. */
function fakeToken(uuid, ownerIds, extra = {}) {
  const actor = { uuid: `Actor.${uuid}`, name: `Hero ${uuid}`, type: "character", testUserPermission: (user) => ownerIds.includes(user.id) };
  return { documentName: "Token", uuid, name: uuid, actor, ...extra };
}
const fakeUser = (id, active = true) => withFlags({ id, name: `User ${id}`, active, isGM: false, query: async (name, payload) => queries[id](name, payload) });
const fakeMacro = (name, flag, run) => ({ documentName: "Macro", uuid: `Macro.${name}`, name, type: "script", folder: { id: "root" }, canExecute: true, getFlag: () => flag, execute: async (scope) => { executed.push({ name, scope }); return run?.(scope); } });

beforeEach(() => {
  resetStubState();
  stubState.settings.set("scarmark.challengeFolder", "Hospodské hry");
  stubState.settings.set("scarmark.challengeResponseTime", 20);
  notes.length = 0;
  executed = [];
  queries = {};
  tokens = {};
  macros = [fakeMacro("Poker", { minPlayers: 2, maxPlayers: 3 }), fakeMacro("Trio", { minPlayers: 3, maxPlayers: 4 })];
  users = [fakeUser("u0"), fakeUser("u1"), fakeUser("u2"), fakeUser("u3"), fakeUser("off", false)];
  dialogGame = "Poker";
  globalThis.ui = { notifications: { info: (text) => notes.push(text), warn: (text) => notes.push(text), error: (text) => notes.push(text) } };
  globalThis.foundry.utils.randomID = (() => { let n = 0; return () => `id${++n}`; })();
  tickedTokens = null;
  globalThis.foundry.applications.api.DialogV2.prompt = async ({ content, ok }) => {
    if (content.includes('name="token"')) {
      const all = [...content.matchAll(/value="([^"]+)"/g)].map(match => match[1]);
      return ok.callback(null, { form: { querySelectorAll: () => (tickedTokens ?? all).map(value => ({ value })) } });
    }
    const index = [...content.matchAll(/<option value="(\d+)">([^<]*)</g)].find(match => match[2] === dialogGame)?.[1];
    return ok.callback(null, { form: { elements: { game: { value: index } } } });
  };
  globalThis.game.macros = macros;
  globalThis.game.folders = [{ id: "root", type: "Macro", name: "Hospodské hry", folder: null }];
  globalThis.game.user = users[0];
  globalThis.game.users = { get: (id) => users.find(user => user.id === id), filter: (fn) => users.filter(fn) };
  globalThis.fromUuid = async (uuid) => tokens[uuid] ?? macros.find(macro => macro.uuid === uuid) ?? null;
  for (const macro of macros) macro.folder = { id: "root" };
});

const groupsFor = (...tokenList) => inviteGroups({
  initiator: { userId: "u0", tokenUuids: ["t0", "t0b"] },
  tokens: tokenList.map(entry => ({ uuid: entry.uuid, name: entry.name, actorUuid: entry.actor.uuid, actorName: entry.actor.name, owners: users.filter(user => user.id !== "u0" && entry.actor.testUserPermission(user)).map(user => ({ id: user.id, name: user.name, active: user.active })) }))
});
const setup = (ownership) => {
  tokens = Object.fromEntries(Object.entries(ownership).map(([uuid, ids]) => [uuid, fakeToken(uuid, ids)]));
  return { initiatorTokens: [tokens.t0, tokens.t0b].filter(Boolean), groups: groupsFor(...Object.values(tokens).filter(entry => entry.uuid !== "t0" && entry.uuid !== "t0b")) };
};
const accept = (tokenUuid) => async () => ({ accept: true, tokenUuid });

test("games are found again at every call and need the folder, a script macro and the right to run it", () => {
  assert.deepStrictEqual(listChallengeGames().map(entry => entry.name), ["Poker", "Trio"]);
  macros.push(fakeMacro("Nová", undefined));
  assert.strictEqual(listChallengeGames().length, 3);
  macros[0].canExecute = false;
  macros[1].type = "chat";
  assert.deepStrictEqual(listChallengeGames().map(entry => entry.name), ["Nová"]);
});

test("a shipped game is bet as config says, whatever its stored bet kind; any other macro by its own flag", () => {
  const flagged = (name, flags) => ({ ...fakeMacro(name), getFlag: (scope, key) => flags[key] });
  macros.splice(0, macros.length, flagged("Pohár", { gameFile: "pohar-stestene", betKind: "ante" }), flagged("Oko", { gameFile: "oko-bere", betKind: "free" }), flagged("Vlastní", { betKind: "free" }), flagged("Holá", {}));
  assert.deepStrictEqual(Object.fromEntries(listChallengeGames().map(entry => [entry.name, entry.bet])), { "Holá": "ante", "Oko": "ante", "Pohár": "free", "Vlastní": "free" });
});

test("everyone accepts: the game macro runs once with the session and exactly the accepted players", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = accept("t1");
  queries.u2 = accept("t2");
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.userId), ["u0", "u1", "u2"]);
  assert.strictEqual(session.status, "running");
  assert.strictEqual(executed.length, 1);
  assert.strictEqual(executed[0].scope.sessionId, session.id);
  assert.deepStrictEqual(getSession(session.id).participants.map(entry => entry.userId), ["u0", "u1", "u2"]);
  assert.strictEqual(session.game.macroName, "Poker");
});

test("a refusal does not cancel the challenge; a refusing user is not in the roster", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = async () => ({ accept: false });
  queries.u2 = accept("t2");
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.userId), ["u0", "u2"]);
  assert.deepStrictEqual(session.invitations.map(entry => [entry.userId, entry.status]).sort(), [["u1", "declined"], ["u2", "accepted"]]);
});

test("a recipient that never answers is expired at the deadline and left out", async () => {
  stubState.settings.set("scarmark.challengeResponseTime", 10);
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = () => new Promise(() => {});
  queries.u2 = accept("t2");
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => real(fn, 0);
  try {
    const session = await challengeToGame(input);
    assert.deepStrictEqual(session.participants.map(entry => entry.userId), ["u0", "u2"]);
  } finally {
    globalThis.setTimeout = real;
  }
});

test("an answer that arrives after the deadline is expired, not accepted", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  const realNow = Date.now;
  queries.u1 = async () => { Date.now = () => realNow() + 60_000; return { accept: true, tokenUuid: "t1" }; };
  try {
    assert.strictEqual(await challengeToGame(input), null);
  } finally {
    Date.now = realNow;
  }
  assert.strictEqual(executed.length, 0);
  assert.ok(notes.some(text => text.includes("SCARMARK.Challenge.expired")));
});

test("a recipient that drops out while asked is declined; a disconnected one is never asked", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["off"] });
  queries.u1 = async () => { throw new Error("User disconnected"); };
  queries.off = () => assert.fail("a disconnected user must not be asked");
  assert.strictEqual(await challengeToGame(input), null);
  assert.ok(notes.some(text => text.includes("SCARMARK.Challenge.offline")));
});

test("closing the opponents dialog with the x gives the challenge up: no session, no game", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  const prompt = globalThis.foundry.applications.api.DialogV2.prompt;
  globalThis.foundry.applications.api.DialogV2.prompt = async (config) => (config.content.includes('name="token"') ? null : prompt(config));
  try {
    assert.strictEqual(await challengeToGame(input), null);
  } finally {
    globalThis.foundry.applications.api.DialogV2.prompt = prompt;
  }
  assert.strictEqual(executed.length, 0);
});

test("only the ticked tokens are invited; none ticked sends nothing", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = accept("t1");
  queries.u2 = () => assert.fail("u2 was not ticked");
  tickedTokens = ["t1"];
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.userId), ["u0", "u1"]);
  tickedTokens = [];
  queries.u1 = () => assert.fail("nobody was ticked");
  const solo = await challengeToGame(setup({ t0: ["u0"], t1: ["u1"] }));
  assert.deepStrictEqual(solo.participants.map(entry => entry.userId), ["u0"], "none ticked: a solo game");
});

test("no opponents on the scene is a solo game; no games are told and send nothing", async () => {
  const solo = await challengeToGame({ ...setup({ t0: ["u0"], t1: ["u0"] }) });
  assert.deepStrictEqual(solo.participants.map(entry => entry.userId), ["u0"]);
  assert.strictEqual(executed.length, 1);
  notes.length = 0;
  macros.length = 0;
  assert.strictEqual(await challengeToGame(setup({ t0: ["u0"], t1: ["u1"] })), null);
  assert.ok(notes.some(text => text.includes("SCARMARK.Challenge.noGames")));
});

test("an owner of several tokens answers once and plays with the one they chose", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u1"] });
  let asked = 0;
  queries.u1 = async (name, payload) => { asked += 1; assert.strictEqual(payload.options.length, 2); return { accept: true, tokenUuid: "t2" }; };
  const session = await challengeToGame(input);
  assert.strictEqual(asked, 1);
  assert.deepStrictEqual(session.participants.map(entry => entry.tokenUuid), ["t0", "t2"]);
});

test("a character that is no longer the user's at the start is left out (invalid ownership)", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = async () => { tokens.t1.actor.testUserPermission = () => false; return { accept: true, tokenUuid: "t1" }; };
  queries.u2 = accept("t2");
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.userId), ["u0", "u2"]);
});

test("a token that was deleted before the start is left out", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = async () => { delete tokens.t1; return { accept: true, tokenUuid: "t1" }; };
  assert.strictEqual(await challengeToGame(input), null);
  assert.strictEqual(executed.length, 0);
});

test("a game macro that throws fails the session and says so; the session cannot be finished or started again", async () => {
  macros.splice(0, macros.length, fakeMacro("Poker", {}, () => { throw new Error("boom"); }));
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const session = await challengeToGame(input);
  assert.strictEqual(getSession(session.id).status, "failed");
  assert.strictEqual(getSession(session.id).result.error, "boom");
  assert.strictEqual(finishSession(session.id, { winner: "u0" }), false);
  assert.ok(notes.some(text => text.includes("SCARMARK.Challenge.startFailed")));
  assert.strictEqual(executed.length, 1);
});

test("a macro that left the games folder is not run and the session fails", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = async () => { macros[0].folder = { id: "elsewhere" }; return { accept: true, tokenUuid: "t1" }; };
  const session = await challengeToGame(input);
  assert.strictEqual(session.status, "failed");
  assert.strictEqual(executed.length, 0);
});

test("a session finishes once with a plain result; a result that is not plain data is refused", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  const cyclic = {}; cyclic.self = cyclic;
  assert.strictEqual(finishSession(id, cyclic), false);
  assert.strictEqual(getSession(id).status, "running");
  assert.strictEqual(finishSession(id, { winner: "u1" }), true);
  assert.strictEqual(getSession(id).status, "finished");
  assert.deepStrictEqual(getSession(id).result, { winner: "u1" });
  assert.strictEqual(finishSession(id, { winner: "u0" }), false);
  assert.deepStrictEqual(getSession(id).result, { winner: "u1" });
  assert.strictEqual(finishSession("nope", {}), false);
  assert.strictEqual(getSession("nope"), null);
});

test("what getSession returns is a copy: changing it does not change the session", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  getSession(id).participants.length = 0;
  getSession(id).status = "finished";
  assert.strictEqual(getSession(id).participants.length, 2);
  assert.strictEqual(getSession(id).status, "running");
});

test("ask goes only to a player of a running session and the answer must be one of the choices", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  const request = { prompt: "Roll?", choices: ["Roll", "Pass"], seconds: 5 };
  queries.u1 = async (name) => (name.endsWith("challengeAsk") ? { choice: 1 } : null);
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: true, userId: "u1", value: "Pass" });
  queries.u1 = async () => ({ choice: 7 });
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: false, reason: "noAnswer" });
  assert.deepStrictEqual(await ask(id, "u2", request), { ok: false, reason: "refused" });
  assert.deepStrictEqual(await ask(id, "u1", { prompt: "", choices: [] }), { ok: false, reason: "refused" });
  assert.deepStrictEqual(await ask("nope", "u1", request), { ok: false, reason: "refused" });
  finishSession(id, null);
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: false, reason: "refused" });
});

test("a shot to aim names 1 to 6 different skills, the size of the picture and the tally so far", () => {
  const skills = [{ key: "ranged-combat", name: "Boj na dálku" }, { key: "close-combat", name: "Boj zblízka" }];
  const size = { width: 811, height: 1938 };
  assert.deepStrictEqual(aimRequest({ title: "Sejmi elfa", header: "Střela 1 z 3", skills, size, tally: { shots: 1, total: 85 }, seconds: 90 }),
    { title: "Sejmi elfa", header: "Střela 1 z 3", skills, size, tally: { shots: 1, total: 85 }, seconds: 90 });
  assert.deepStrictEqual(aimRequest({ skills, size }).tally, { shots: 0, total: 0 });
  assert.strictEqual(aimRequest({ skills: [], size }), null);
  assert.strictEqual(aimRequest({ skills: [skills[0], skills[0]], size }), null);
  assert.strictEqual(aimRequest({ skills: [{ key: "a", name: "" }], size }), null);
  assert.strictEqual(aimRequest({ skills: Array.from({ length: 7 }, (_, index) => ({ key: `k${index}`, name: "x" })), size }), null);
  assert.strictEqual(aimRequest({ skills, size: { width: 0, height: 10 } }), null);
  assert.strictEqual(aimRequest({ skills, size: { width: 1.5, height: 10 } }), null);
  assert.strictEqual(aimRequest({ skills, size, tally: { shots: -1, total: 0 } }), null);
  assert.strictEqual(aimRequest(null), null);
});

test("the answer to a shot is an offered skill and a whole place inside the picture", () => {
  const request = aimRequest({ skills: [{ key: "ranged-combat", name: "A" }], size: { width: 811, height: 1938 } });
  assert.deepStrictEqual(aimAnswerOf(request, { key: "ranged-combat", x: 0, y: 1937 }), { key: "ranged-combat", aim: { x: 0, y: 1937 } });
  assert.strictEqual(aimAnswerOf(request, { key: "close-combat", x: 5, y: 5 }), null);
  assert.strictEqual(aimAnswerOf(request, { key: "ranged-combat", x: 811, y: 5 }), null);
  assert.strictEqual(aimAnswerOf(request, { key: "ranged-combat", x: -1, y: 5 }), null);
  assert.strictEqual(aimAnswerOf(request, { key: "ranged-combat", x: 5.5, y: 5 }), null);
  assert.strictEqual(aimAnswerOf(request, { key: "ranged-combat", x: "5", y: 5 }), null);
  assert.deepStrictEqual(aimAnswerOf(request, { quit: true }), { quit: true });
  assert.strictEqual(aimAnswerOf(request, { quit: "yes" }), null);
  assert.strictEqual(aimAnswerOf(request, {}), null);
  assert.strictEqual(aimAnswerOf(request, null), null);
});

test("a shot to show keeps only the landing place, the circles, the points, the text and whether it was the last", () => {
  const shot = { landing: { x: 390, y: 341 }, ring: { inner: 0, outer: 13.1 }, points: 100, text: "Oko: 100 b.", extra: "dropped" };
  assert.deepStrictEqual(aimShotOf(shot), { landing: { x: 390, y: 341 }, ring: { inner: 0, outer: 13.1 }, points: 100, text: "Oko: 100 b.", last: false });
  assert.strictEqual(aimShotOf({ ...shot, last: true }).last, true);
  assert.strictEqual(aimShotOf({ ...shot, last: "yes" }).last, false);
  assert.strictEqual(aimShotOf({ ...shot, points: -1 }), null);
  assert.strictEqual(aimShotOf({ ...shot, text: "" }), null);
  assert.strictEqual(aimShotOf({ ...shot, landing: { x: 1.5, y: 2 } }), null);
  assert.strictEqual(aimShotOf({ ...shot, ring: { inner: -1, outer: 3 } }), null);
  assert.strictEqual(aimShotOf(undefined), null);
});

test("the seconds a player may look at the result are kept between 5 and 120", () => {
  assert.strictEqual(resultSecondsOf(undefined), 30);
  assert.strictEqual(resultSecondsOf(1), 5);
  assert.strictEqual(resultSecondsOf(9999), 120);
  assert.strictEqual(resultSecondsOf("45"), 45);
});

test("aim goes only to a player of a running session, and the answer must be an offered skill and a place of the picture", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  const request = { title: "Sejmi elfa", skills: [{ key: "ranged-combat", name: "Boj na dálku" }], size: { width: 811, height: 1938 }, seconds: 30 };
  queries.u1 = async (name) => (name.endsWith("challengeAim") ? { key: "ranged-combat", x: 390, y: 341 } : null);
  assert.deepStrictEqual(await aim(id, "t1", request), { ok: true, userId: "u1", key: "ranged-combat", aim: { x: 390, y: 341 } });
  queries.u1 = async () => ({ key: "ranged-combat", x: 9999, y: 3 });
  assert.deepStrictEqual(await aim(id, "t1", request), { ok: false, reason: "noAnswer" });
  queries.u1 = async () => ({});
  assert.deepStrictEqual(await aim(id, "t1", request), { ok: false, reason: "noAnswer" });
  assert.deepStrictEqual(getSession(id).participants.length, 2);
  queries.u1 = async () => ({ quit: true });
  assert.deepStrictEqual(await aim(id, "t1", request), { ok: false, reason: "withdrawn" });
  assert.deepStrictEqual(await aim(id, "nobody", request), { ok: false, reason: "refused" });
  assert.deepStrictEqual(await aim(id, "t1", { ...request, skills: [] }), { ok: false, reason: "refused" });
  assert.deepStrictEqual(await aim("nope", "t1", request), { ok: false, reason: "refused" });
  finishSession(id, null);
  assert.deepStrictEqual(await aim(id, "t1", request), { ok: false, reason: "refused" });
});

test("aimResult shows the shot to its player only, and nothing broken is sent", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  const shot = { landing: { x: 390, y: 341 }, ring: { inner: 0, outer: 13 }, points: 100, text: "Oko: 100 b." };
  const sent = [];
  queries.u1 = async (name, data) => { sent.push([name.split(".").pop(), data.shot?.points]); return { shown: true }; };
  assert.deepStrictEqual(await aimResult(id, "t1", shot, 20), { ok: true });
  assert.deepStrictEqual(sent, [["challengeAimResult", 100]]);
  assert.deepStrictEqual(await aimResult(id, "t1", { ...shot, points: "100" }, 20), { ok: false, reason: "refused" });
  assert.deepStrictEqual(await aimResult(id, "nobody", shot, 20), { ok: false, reason: "refused" });
  queries.u1 = async () => null;
  assert.deepStrictEqual(await aimResult(id, "t1", shot, 5), { ok: false, reason: "noAnswer" });
  assert.strictEqual(sent.length, 1);
  queries.u1 = async () => ({ shown: true, quit: true });
  assert.deepStrictEqual(await aimResult(id, "t1", shot, 5), { ok: true, quit: true });
});

/* -------------------------------------------- */
/*  The invited player's side                   */
/* -------------------------------------------- */

const payload = (extra = {}) => ({ id: "c1", game: { name: "Poker" }, initiator: { userId: "u0", userName: "U0", actorName: "Hero" }, options: [{ tokenUuid: "t1", tokenName: "t1", actorUuid: "Actor.t1", actorName: "Hero t1" }], remainingMs: 5000, ...extra });

test("an invitation from anybody but the named challenger, a repeated one and a broken one are declined without a dialog", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  globalThis.foundry.applications.api.DialogV2.wait = async () => assert.fail("no dialog expected");
  assert.deepStrictEqual(await handleInvite(payload(), { user: { id: "u2" } }), { accept: false });
  assert.deepStrictEqual(await handleInvite(payload(), undefined), { accept: false });
  assert.deepStrictEqual(await handleInvite(payload({ id: undefined }), { user: { id: "u0" } }), { accept: false });
  assert.deepStrictEqual(await handleInvite(payload({ remainingMs: 0 }), { user: { id: "u0" } }), { accept: false });
  assert.deepStrictEqual(await handleInvite(payload({ options: [] }), { user: { id: "u0" } }), { accept: false });
});

test("an invitation is shown once, only with characters the user owns; closing the dialog is a decline", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  tokens.t9 = fakeToken("t9", ["u2"]);
  let shown = 0;
  globalThis.foundry.applications.api.DialogV2.wait = async ({ content }) => { shown += 1; assert.ok(!content.includes("t9")); return null; };
  const two = payload({ id: "c2", options: [...payload().options, { tokenUuid: "t9", tokenName: "t9", actorUuid: "Actor.t9", actorName: "Hero t9" }] });
  assert.deepStrictEqual(await handleInvite(two, { user: { id: "u0" } }), { accept: false });
  assert.deepStrictEqual(await handleInvite(two, { user: { id: "u0" } }), { accept: false });
  assert.strictEqual(shown, 1);
});

test("an accepted invitation lets only that challenger ask, and only while it is not stale", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  globalThis.foundry.applications.api.DialogV2.wait = async ({ buttons }) => buttons[0].callback(null, { form: { elements: {} } });
  assert.deepStrictEqual(await handleInvite(payload({ id: "c3" }), { user: { id: "u0" } }), { accept: true, tokenUuid: "t1" });
  let asked = 0;
  globalThis.foundry.applications.api.DialogV2.wait = async ({ buttons }) => { asked += 1; return buttons[1].callback(); };
  const question = { challengeId: "c3", gameName: "Poker", request: { prompt: "Roll?", choices: ["Roll", "Pass"], seconds: 5 } };
  assert.deepStrictEqual(await handleAsk(question, { user: { id: "u0" } }), { choice: 1 });
  assert.deepStrictEqual(await handleAsk(question, { user: { id: "u2" } }), {});
  assert.deepStrictEqual(await handleAsk({ ...question, challengeId: "other" }, { user: { id: "u0" } }), {});
  assert.deepStrictEqual(await handleAsk({ ...question, request: { prompt: "", choices: [] } }, { user: { id: "u0" } }), {});
  assert.strictEqual(asked, 1);
});

/* -------------------------------------------- */
/*  The GM fields several characters            */
/* -------------------------------------------- */

test("a user may field several characters, a token still plays once", () => {
  const roster = finalRoster({ initiators: [player("gm", "n1"), player("gm", "n2")], accepted: [player("u1", "t1"), player("gm", "n2"), player("u1", "t2")] });
  assert.deepStrictEqual(roster.participants.map(entry => entry.tokenUuid), ["n1", "n2", "t1", "t2"]);
  assert.deepStrictEqual(roster.dropped.map(entry => entry.reason), ["duplicate"]);
});

test("an invitation can name several of the offered characters, in the order offered", () => {
  const two = { options: [{ tokenUuid: "t1" }, { tokenUuid: "t2" }, { tokenUuid: "t3" }] };
  const reply = { accept: true, tokenUuids: ["t3", "t1", "t9"] };
  assert.deepStrictEqual(judgeReply({ invite: two, reply, now: 1, deadline: 2 }).options.map(option => option.tokenUuid), ["t1", "t3"]);
  assert.strictEqual(judgeReply({ invite: two, reply: { accept: true, tokenUuids: [] }, now: 1, deadline: 2 }).status, "declined");
});

test("a challenger with several characters and a player: all the characters play, with the player", async () => {
  const input = setup({ t0: ["u0"], t0b: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.tokenUuid), ["t0", "t0b", "t1"]);
  assert.strictEqual(session.initiator.tokenUuid, "t0");
  assert.strictEqual(executed[0].scope.token, tokens.t0);
});

test("an invited user plays with every character they ticked", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t1b: ["u1"] });
  queries.u1 = async () => ({ accept: true, tokenUuids: ["t1", "t1b"] });
  macros.splice(0, macros.length, fakeMacro("Poker", { minPlayers: 2, maxPlayers: 8 }));
  const session = await challengeToGame(input);
  assert.deepStrictEqual(session.participants.map(entry => entry.tokenUuid), ["t0", "t1", "t1b"]);
});

test("an invitation offers a box for each character and answers with the ticked ones; none ticked is a decline", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  tokens.t1b = fakeToken("t1b", ["u1"]);
  const form = (ticked) => ({ querySelectorAll: () => ticked.map(value => ({ value })) });
  let content = "";
  const wait = (ticked) => async (config) => { content = config.content; return config.buttons[0].callback(null, { form: form(ticked) }); };
  const two = (id) => payload({ id, options: [...payload().options, { tokenUuid: "t1b", tokenName: "t1b", actorUuid: "Actor.t1b", actorName: "Hero t1b" }] });
  globalThis.foundry.applications.api.DialogV2.wait = wait(["t1", "t1b"]);
  assert.deepStrictEqual(await handleInvite(two("g1"), { user: { id: "u0" } }), { accept: true, tokenUuids: ["t1", "t1b"] });
  assert.strictEqual((content.match(/type="checkbox"/g) ?? []).length, 2);
  globalThis.foundry.applications.api.DialogV2.wait = wait([]);
  assert.deepStrictEqual(await handleInvite(two("g2"), { user: { id: "u0" } }), { accept: false });
});

/* -------------------------------------------- */
/*  The bet, a multiple question, the results   */
/* -------------------------------------------- */

test("a multiple question needs limits that fit its choices; a single one is unchanged", () => {
  const base = { prompt: "Which?", choices: ["a", "b", "c"], seconds: 30 };
  assert.deepStrictEqual(askRequest({ ...base, multi: true }), { ...base, multi: { min: 0, max: 3 } });
  assert.deepStrictEqual(askRequest({ ...base, multi: { min: 1, max: 2 } }), { ...base, multi: { min: 1, max: 2 } });
  assert.deepStrictEqual(askRequest({ ...base, multi: { max: 1 } }).multi, { min: 0, max: 1 });
  for (const multi of [{ min: 3, max: 2 }, { min: -1 }, { max: 4 }, { min: "x" }, { max: "y" }]) assert.strictEqual(askRequest({ ...base, multi }), null);
  assert.ok(!("multi" in askRequest(base)));
});

test("an answer is one of the choices, or a ticked list inside the limits, each box once", () => {
  const single = { choices: ["Roll", "Pass"] };
  assert.deepStrictEqual(answerOf(single, { choice: 1 }), { value: "Pass" });
  for (const reply of [{ choice: 2 }, { choice: -1 }, { choice: "1" }, { choices: [0] }, null, {}]) assert.strictEqual(answerOf(single, reply), null);
  const many = { choices: ["a", "b", "c", "d"], multi: { min: 1, max: 2 } };
  assert.deepStrictEqual(answerOf(many, { choices: [2, 0] }), { values: ["a", "c"] });
  for (const reply of [{ choices: [] }, { choices: [0, 1, 2] }, { choices: [1, 1] }, { choices: [4] }, { choices: ["0"] }, { choice: 0 }, null]) assert.strictEqual(answerOf(many, reply), null);
  assert.deepStrictEqual(answerOf({ ...many, multi: { min: 0, max: 4 } }, { choices: [] }), { values: [] });
});

test("the bet is one short line of text; anything else is no bet", () => {
  assert.strictEqual(wagerOf("  5   feniků \n"), "5 feniků");
  assert.strictEqual(wagerOf("x".repeat(500)).length, 100);
  for (const value of [undefined, null, 5, {}, "   "]) assert.strictEqual(wagerOf(value), "");
});

test("an item is held when its name matches (case, spacing) and some of it is left", () => {
  const items = [{ name: "Cinknuté  kostky", quantity: 1 }, { name: "Cinknuté karty", quantity: 0 }, { name: "Hrací karty" }];
  assert.strictEqual(hasItemNamed(items, "cinknuté kostky"), true);
  assert.strictEqual(hasItemNamed(items, "Cinknuté karty"), false);
  assert.strictEqual(hasItemNamed(items, "Hrací karty"), true);
  assert.strictEqual(hasItemNamed(items, "Sada kostek"), false);
  assert.strictEqual(hasItemNamed(items, ""), false);
  assert.strictEqual(hasItemNamed([], "Hrací karty"), false);
});

test("the results list every player: the named ones in the game's order (ties by place), the others last and tied; strangers and repeats are dropped", () => {
  const participants = [player("u0", "t0"), player("u1", "t1"), player("u2", "t2"), player("u3", "t3")];
  const rows = rankingRows({ participants, ranking: [{ tokenUuid: "t2", detail: " full house " }, { tokenUuid: "t1", place: 2 }, { tokenUuid: "t2", place: 9 }, { tokenUuid: "nobody" }, { tokenUuid: "t0", place: 2, detail: 5 }] });
  assert.deepStrictEqual(rows.map(row => [row.tokenUuid, row.place, row.detail]), [["t2", 1, "full house"], ["t1", 2, ""], ["t0", 2, ""], ["t3", 4, ""]]);
  assert.strictEqual(rows[0].userName, "u2");
  assert.deepStrictEqual(rankingRows({ participants, ranking: "x" }), []);
  assert.deepStrictEqual(rankingRows({ participants, ranking: undefined }), []);
  assert.strictEqual(rankingRows({ participants, ranking: [] }).length, 4);
  assert.strictEqual(rankingRows({ participants, ranking: [{ tokenUuid: "t1", detail: "y".repeat(500) }] })[0].detail.length, 120);
});

test("results with a score for everybody are ordered by it, best first, equal scores tie; a list of numbers is compared one by one", () => {
  const participants = [player("u0", "t0"), player("u1", "t1"), player("u2", "t2"), player("u3", "t3"), player("u4", "t4")];
  const rows = rankingRows({ participants, ranking: [{ tokenUuid: "t0", score: [1, 18] }, { tokenUuid: "t1", score: [1, 21] }, { tokenUuid: "t2", score: [0, 0] }, { tokenUuid: "t3", score: [1, 18], place: 9 }] });
  assert.deepStrictEqual(rows.map(row => [row.tokenUuid, row.place]), [["t1", 1], ["t0", 2], ["t3", 2], ["t2", 4], ["t4", 5]]);
  assert.deepStrictEqual(rankingRows({ participants, ranking: [{ tokenUuid: "t0", score: 3 }, { tokenUuid: "t1", score: [3, 1] }] }).map(row => row.tokenUuid).slice(0, 2), ["t1", "t0"]);
  const mixed = rankingRows({ participants, ranking: [{ tokenUuid: "t0", score: 1 }, { tokenUuid: "t1" }, { tokenUuid: "t2", score: "high" }] });
  assert.deepStrictEqual(mixed.slice(0, 3).map(row => [row.tokenUuid, row.place]), [["t0", 1], ["t1", 2], ["t2", 3]]);
  assert.ok(rows.every(row => !("score" in row)));
});

test("the bet is in the invitation and the session; the other challenged characters are listed", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  const seen = {};
  queries.u1 = async (name, body) => { seen.u1 = body; return { accept: true, tokenUuid: "t1" }; };
  queries.u2 = async (name, body) => { seen.u2 = body; return { accept: true, tokenUuid: "t2" }; };
  const dialog = globalThis.foundry.applications.api.DialogV2.prompt;
  globalThis.foundry.applications.api.DialogV2.prompt = async (config) => {
    if (!config.content.includes('name="play"')) return dialog(config);
    const ticked = await dialog(config);
    return { ...ticked, play: "money", counts: [5, 0, 0] };
  };
  const session = await challengeToGame(input);
  assert.strictEqual(session.play, "money");
  assert.strictEqual(session.ante, 5);
  assert.ok(session.wager.startsWith("5x"));
  assert.strictEqual(seen.u1.wager, session.wager);
  assert.deepStrictEqual(seen.u1.others, ["Hero t2"]);
  assert.deepStrictEqual(seen.u2.others, ["Hero t1"]);
});

test("without a pick the game is played for honor, with no bet", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const session = await challengeToGame(input);
  assert.strictEqual(session.play, "honor");
  assert.strictEqual(session.ante, 0);
});

test("an invitation shows the bet and the others, escaped; a broken bet or list is ignored", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  let content = "";
  globalThis.foundry.applications.api.DialogV2.wait = async (config) => { content = config.content; return null; };
  await handleInvite(payload({ id: "w1", wager: "<b>5</b> feniků", others: ["Hero <i>x</i>", 7, ""] }), { user: { id: "u0" } });
  assert.ok(content.includes("&lt;b&gt;5&lt;/b&gt; feniků"));
  assert.ok(content.includes("Hero &lt;i&gt;x&lt;/i&gt;"));
  await handleInvite(payload({ id: "w2", wager: { bad: true }, others: "no" }), { user: { id: "u0" } });
  assert.ok(!content.includes("SCARMARK.Challenge.inviteWager") && !content.includes("SCARMARK.Challenge.inviteOthers"));
});

test("a multiple question goes to the player and comes back as the ticked values; an answer outside the limits is no answer", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  const request = { prompt: "Which dice?", choices: ["one", "two", "three"], multi: { min: 1, max: 2 }, seconds: 5 };
  let sent;
  queries.u1 = async (name, body) => { sent = body.request; return { choices: [2, 0] }; };
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: true, userId: "u1", values: ["one", "three"] });
  assert.deepStrictEqual(sent.multi, { min: 1, max: 2 });
  queries.u1 = async () => ({ choices: [0, 1, 2] });
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: false, reason: "noAnswer" });
  queries.u1 = async () => ({ choice: 0 });
  assert.deepStrictEqual(await ask(id, "u1", request), { ok: false, reason: "noAnswer" });
  assert.deepStrictEqual(await ask(id, "u1", { ...request, multi: { min: 2, max: 1 } }), { ok: false, reason: "refused" });
});

test("a multiple question on the challenger's own dialog is a box for each choice and one OK button", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  const { id } = await challengeToGame(input);
  let config;
  globalThis.foundry.applications.api.DialogV2.wait = async (given) => {
    config = given;
    return given.buttons[0].callback(null, { form: { querySelectorAll: () => [{ value: "1" }, { value: "2" }] } });
  };
  assert.deepStrictEqual(await ask(id, "u0", { prompt: "Which?", choices: ["a", "b", "c"], multi: { max: 2 } }), { ok: true, userId: "u0", values: ["b", "c"] });
  assert.strictEqual((config.content.match(/type="checkbox"/g) ?? []).length, 3);
  assert.strictEqual(config.buttons.length, 1);
});

/** A game that has finished its session with some result; the chat messages that were posted. */
async function finished(result, wager = "") {
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = accept("t1");
  queries.u2 = accept("t2");
  const original = globalThis.foundry.applications.api.DialogV2.prompt;
  globalThis.foundry.applications.api.DialogV2.prompt = async (config) => {
    const answer = await original(config);
    return config.content.includes('name="play"') && wager ? { ...answer, play: "money", counts: [5, 0, 0] } : answer;
  };
  const { id } = await challengeToGame(input);
  globalThis.foundry.applications.api.DialogV2.prompt = original;
  posted.length = 0;
  assert.strictEqual(finishSession(id, result), true);
  await Promise.resolve();
  return id;
}
const posted = [];
globalThis.ChatMessage = { create: async (data) => { posted.push(data); return data; }, getSpeaker: () => ({}) };

test("a result with a ranking posts the list of the results with every player and the bet; one without posts nothing", async () => {
  await finished({ ranking: [{ tokenUuid: "t2", detail: "21" }, { tokenUuid: "t0", place: 2 }] }, "5 feniků");
  assert.strictEqual(posted.length, 1);
  const html = posted[0].content;
  assert.ok(html.includes("5x"));
  assert.ok(html.indexOf("Hero t2") < html.indexOf("Hero t0") && html.indexOf("Hero t0") < html.indexOf("Hero t1"));
  assert.ok(html.includes("Hero t1") && html.includes("21"));
  assert.strictEqual(posted[0].speaker.alias, "Poker");
  await finished({ winner: "u1" });
  assert.strictEqual(posted.length, 0);
});

test("names in the results come from the session and are escaped; the game cannot add a player", async () => {
  tokens = {};
  await finished({ ranking: [{ tokenUuid: "t1", detail: "<script>x</script>", actorName: "Fake" }, { tokenUuid: "fake" }] });
  const html = posted[0].content;
  assert.ok(html.includes("&lt;script&gt;") && !html.includes("<script>"));
  assert.ok(!html.includes("Fake"));
});

test("whether a character holds an item is answered from the documents of the owner's client", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  queries.u1 = accept("t1");
  tokens.t0.actor.items = [{ name: "Cinknuté kostky", system: { quantity: 1 } }];
  const { id } = await challengeToGame(input);
  assert.strictEqual(await hasItem(id, "t0", "Cinknuté kostky"), true);
  assert.strictEqual(await hasItem(id, "t0", "Hrací karty"), false);
  let asked;
  queries.u1 = async (name, body) => { asked = [name, body]; return { has: true }; };
  assert.strictEqual(await hasItem(id, "t1", "Hrací karty"), true);
  assert.deepStrictEqual(asked[1], { challengeId: id, tokenUuid: "t1", name: "Hrací karty" });
  queries.u1 = async () => ({ has: "yes" });
  assert.strictEqual(await hasItem(id, "t1", "Hrací karty"), false);
  queries.u1 = async () => { throw new Error("gone"); };
  assert.strictEqual(await hasItem(id, "t1", "Hrací karty"), false);
  assert.strictEqual(await hasItem(id, "stranger", "Hrací karty"), false);
  assert.strictEqual(await hasItem(id, "t1", ""), false);
  assert.strictEqual(await hasItem("nope", "t1", "Hrací karty"), false);
  users[1].active = false;
  assert.strictEqual(await hasItem(id, "t1", "Hrací karty"), false);
  finishSession(id, null);
  assert.strictEqual(await hasItem(id, "t0", "Cinknuté kostky"), false);
});

test("the owner's client answers an item question only for the accepted challenger and its own character", async () => {
  globalThis.game.user = users[1];
  tokens.t1 = fakeToken("t1", ["u1"]);
  tokens.t1.actor.items = [{ name: "Hrací karty", system: { quantity: 2 } }];
  tokens.t9 = fakeToken("t9", ["u2"]);
  tokens.t9.actor.items = [{ name: "Hrací karty", system: { quantity: 2 } }];
  globalThis.foundry.applications.api.DialogV2.wait = async ({ buttons }) => buttons[0].callback(null, { form: { elements: {} } });
  await handleInvite(payload({ id: "h1" }), { user: { id: "u0" } });
  const question = { challengeId: "h1", tokenUuid: "t1", name: "Hrací karty" };
  assert.deepStrictEqual(await handleHas(question, { user: { id: "u0" } }), { has: true });
  assert.deepStrictEqual(await handleHas({ ...question, name: "Sada kostek" }, { user: { id: "u0" } }), { has: false });
  assert.deepStrictEqual(await handleHas(question, { user: { id: "u2" } }), {});
  assert.deepStrictEqual(await handleHas({ ...question, challengeId: "other" }, { user: { id: "u0" } }), {});
  assert.deepStrictEqual(await handleHas({ ...question, tokenUuid: "t9" }, { user: { id: "u0" } }), {});
  assert.deepStrictEqual(await handleHas({ ...question, name: 5 }, { user: { id: "u0" } }), {});
});

test("a row question may repeat its choices and its answer names the ticked positions", () => {
  const request = askRequest({ prompt: "x", choices: ["1", "3", "1"], multi: true, row: true });
  assert.deepStrictEqual(request.multi, { min: 0, max: 3 });
  assert.deepStrictEqual(answerOf(request, { choices: [2, 0] }), { values: ["1", "1"], indexes: [0, 2] });
  assert.strictEqual(askRequest({ prompt: "x", choices: ["1", "1"], row: true }), null);
});

test("roundOutcome: an answer, the withdraw choice and no answer", () => {
  assert.deepStrictEqual(roundOutcome({ ok: true, value: "Roll" }, "Out"), { status: "answered", value: "Roll" });
  assert.deepStrictEqual(roundOutcome({ ok: true, value: "Out" }, "Out"), { status: "withdrawn", value: "" });
  assert.deepStrictEqual(roundOutcome({ ok: false, reason: "withdrawn" }, "Out"), { status: "withdrawn", value: "" }, "the x of the question leaves the game");
  assert.deepStrictEqual(roundOutcome({ ok: false, reason: "noAnswer" }, "Out"), { status: "timeout", value: "" });
  for (const none of [null, undefined, { ok: false, reason: "noAnswer" }, { ok: true }]) assert.deepStrictEqual(roundOutcome(none, "Out"), { status: "timeout", value: "" });
});

test("a round asks every player at once, ends when all answered, withdrew or timed out, and a withdrawn player is out of the next one", async () => {
  globalThis.game.messages ??= { get: () => null };
  const input = setup({ t0: ["u0"], t1: ["u1"], t2: ["u2"] });
  queries.u1 = accept("t1");
  queries.u2 = accept("t2");
  const { id } = await challengeToGame(input);
  const asked = [];
  queries.u1 = async (name, payload) => { asked.push(["u1", payload.request.choices.length]); return { choice: payload.request.choices.length - 1 }; };
  queries.u2 = async (name, payload) => { asked.push(["u2", payload.request.choices.length]); return { choice: 0 }; };
  const request = { prompt: "Roll?", choices: ["Roll", "Pass"], seconds: 5 };
  const [first, concurrent] = await Promise.all([round(id, request), round(id, request)]);
  assert.deepStrictEqual(concurrent, { ok: false, reason: "busy" });
  assert.strictEqual(first.round, 1);
  assert.deepStrictEqual(first.results.filter(entry => entry.userId !== "u0").map(entry => [entry.userId, entry.status, entry.value]), [["u1", "withdrawn", ""], ["u2", "answered", "Roll"]]);
  assert.strictEqual(first.remaining, 2);
  asked.length = 0;
  const second = await round(id, request);
  assert.strictEqual(second.round, 2);
  assert.deepStrictEqual(asked.map(entry => entry[0]), ["u2"], "the withdrawn player is not asked again");
  finishSession(id, null);
  assert.deepStrictEqual(await round(id, request), { ok: false, reason: "refused" });
});

test("askRequest: a board has groups that cover all the choices, and only a single question may have them", () => {
  const base = { prompt: "Bet?", choices: ["a", "b", "c"] };
  assert.deepStrictEqual(askRequest({ ...base, groups: [{ title: "One", size: 1 }, { size: 2 }] }).groups, [{ title: "One", size: 1 }, { title: "", size: 2 }]);
  for (const groups of [[], [{ size: 2 }], [{ size: 4 }], [{ size: 0 }, { size: 3 }], [{ size: "x" }], "x"]) assert.strictEqual(askRequest({ ...base, groups }), null);
  assert.strictEqual(askRequest({ ...base, multi: true, groups: [{ size: 3 }] }), null);
  assert.ok(!("groups" in askRequest(base)));
});

test("roundOutcome: a ticked list is an answer with its values and indexes", () => {
  assert.deepStrictEqual(roundOutcome({ ok: true, values: ["2", "5"], indexes: [0, 3] }, "Out"), { status: "answered", value: "", values: ["2", "5"], indexes: [0, 3] });
  assert.deepStrictEqual(roundOutcome({ ok: true, values: [] }, "Out"), { status: "answered", value: "", values: [] });
});

test("roundRequests: one question for each player asked, with the own prompt and choices, the withdraw choice at the end of a single one", () => {
  const raw = { prompt: "Draw?", choices: ["Draw"], seconds: 30, per: { p2: { prompt: "Your hand: 9" } }, skip: ["p3"] };
  const asked = roundRequests(raw, ["p1", "p2", "p3"], "Stand");
  assert.deepStrictEqual([...asked.keys()], ["p1", "p2"]);
  assert.deepStrictEqual(asked.get("p1"), { prompt: "Draw?", choices: ["Draw", "Stand"], seconds: 30, leave: "Stand" }, "the withdraw choice is marked, its button stands at the far left");
  assert.strictEqual(asked.get("p2").prompt, "Your hand: 9");
});

test("roundRequests: a board gets the withdraw choice as a group of its own; a multiple question gets none and may differ by player", () => {
  const board = roundRequests({ prompt: "Bet", choices: ["a", "b"], groups: [{ title: "Bets", size: 2 }] }, ["p1"], "Out").get("p1");
  assert.deepStrictEqual(board.choices, ["a", "b", "Out"]);
  assert.deepStrictEqual(board.groups, [{ title: "Bets", size: 2 }, { title: "", size: 1 }]);
  const dice = roundRequests({ prompt: "Reroll?", multi: true, row: true, per: { p1: { choices: ["3", "3", "6"] }, p2: { choices: ["1"] } } }, ["p1", "p2"], "Out");
  assert.deepStrictEqual(dice.get("p1").choices, ["3", "3", "6"]);
  assert.deepStrictEqual(dice.get("p2").choices, ["1"]);
});

test("roundRequests: one bad question refuses the round whole", () => {
  assert.strictEqual(roundRequests({ prompt: "x", choices: ["a"], per: { p2: { choices: Array.from({ length: 12 }, (_, i) => `c${i}`) } } }, ["p1", "p2"], "Out"), null);
  assert.strictEqual(roundRequests({ prompt: "x", multi: true }, ["p1"], "Out"), null);
});

test("askRequest: a betting question lists the things to stake on with their odds", () => {
  const stakes = [{ title: "Lucky cup", note: "Seven", odds: 4 }, { title: "Small cup", odds: "1" }];
  const request = askRequest({ prompt: "Bet", stakes, seconds: 120, tokenUuid: "Scene.s.Token.t", pot: true });
  assert.deepStrictEqual(request, { prompt: "Bet", stakes: [{ title: "Lucky cup", note: "Seven", odds: 4 }, { title: "Small cup", note: "", odds: 1 }], seconds: 120, maxStake: 1000000, tokenUuid: "Scene.s.Token.t", pot: true });
  assert.ok(!("pot" in askRequest({ prompt: "Bet", stakes })) && !("tokenUuid" in askRequest({ prompt: "Bet", stakes })));
  assert.strictEqual(askRequest({ prompt: "Bet", stakes, maxStake: 50 }).maxStake, 50);
  for (const bad of [[], [{ title: "", odds: 1 }], [{ title: "a", odds: 0 }], [{ title: "a", odds: 1001 }], [{ title: "a" }], "x"]) assert.strictEqual(askRequest({ prompt: "Bet", stakes: bad }), null);
  assert.strictEqual(askRequest({ prompt: "Bet", stakes, choices: ["a"] }), null);
  assert.strictEqual(askRequest({ prompt: "Bet", stakes, maxStake: 0 }), null);
  assert.strictEqual(askRequest({ prompt: "Bet", stakes: Array.from({ length: 13 }, (_, i) => ({ title: `c${i}`, odds: 1 })) }), null);
});

test("answerOf: a betting question is answered with coins and items for each thing, or the player leaving; a stake may be larger than any purse", () => {
  const request = askRequest({ prompt: "Bet", stakes: [{ title: "a", odds: 1 }, { title: "b", odds: 2 }], maxStake: 1000 });
  const sword = { id: "i1", name: "Sword", value: 300 };
  assert.deepStrictEqual(answerOf(request, { stakes: [{ counts: [5, 0, 0], items: [sword] }, { counts: [0, 0, 0], items: [] }] }), { stakes: [{ counts: [5, 0, 0], coins: 5, items: [sword], value: 305 }, { counts: [0, 0, 0], coins: 0, items: [], value: 0 }] });
  assert.strictEqual(answerOf(request, { stakes: [{ counts: [1, 2, 3], items: [] }, { counts: [0, 0, 0], items: [] }] }).stakes[0].coins, 321);
  assert.deepStrictEqual(answerOf(request, { quit: true }), { quit: true });
  const none = { counts: [0, 0, 0], items: [] };
  const bad = [
    { stakes: [none] }, { stakes: [{ counts: [-1, 0, 0], items: [] }, none] }, { stakes: [{ counts: [1.5, 0, 0], items: [] }, none] }, { stakes: [{ counts: [1001, 0, 0], items: [] }, none] }, { stakes: [{ counts: [0, 0], items: [] }, none] }, { stakes: [{ coins: 5, items: [] }, none] },
    { stakes: [{ counts: [0, 0, 0] }, none] }, { stakes: [{ counts: [0, 0, 0], items: [{ id: "", name: "x", value: 1 }] }, none] }, { stakes: [{ counts: [0, 0, 0], items: [{ id: "i", name: "x", value: -1 }] }, none] },
    { stakes: [{ counts: [0, 0, 0], items: [sword] }, { counts: [0, 0, 0], items: [sword] }] }, { stakes: [{ counts: [800, 0, 0], items: [sword] }, none] }, { quit: "yes" }, null
  ];
  for (const reply of bad) assert.strictEqual(answerOf(request, reply), null);
});

test("roundOutcome: stakes are an answer and leaving a betting question is withdrawing", () => {
  assert.deepStrictEqual(roundOutcome({ ok: true, stakes: [{ counts: [5, 0, 0], coins: 5, items: [], value: 5 }] }, "Out"), { status: "answered", value: "", stakes: [{ counts: [5, 0, 0], coins: 5, items: [], value: 5 }] });
  assert.deepStrictEqual(roundOutcome({ ok: true, quit: true }, "Out"), { status: "withdrawn", value: "" });
});

test("roundRequests: a betting question gets no withdraw choice", () => {
  const asked = roundRequests({ prompt: "Bet", stakes: [{ title: "a", odds: 1 }], per: { p1: { prompt: "Round 1" } } }, ["p1", "p2"], "Out");
  assert.strictEqual(asked.get("p1").prompt, "Round 1");
  assert.ok(!("choices" in asked.get("p2")));
});

test("gameMacroPlan: make, leave, update what the system made, back up what somebody else made", () => {
  assert.strictEqual(gameMacroPlan(null, "text"), "create");
  assert.strictEqual(gameMacroPlan({ command: "text", managed: true }, "text"), "none");
  assert.strictEqual(gameMacroPlan({ command: "text", managed: false }, "text"), "update");
  assert.strictEqual(gameMacroPlan({ command: "old", managed: true }, "text"), "update");
  assert.strictEqual(gameMacroPlan({ command: "old", managed: false }, "text"), "backup");
});

test("askRequest and answerOf: a fixed bet takes exactly its coins, a game of items exactly one item of any value", () => {
  const stakes = [{ title: "Pot", odds: 1 }];
  const money = askRequest({ prompt: "Bet", stakes, mode: "money", ante: 120, pot: true });
  assert.strictEqual(money.mode, "money");
  assert.strictEqual(money.ante, 120);
  assert.strictEqual(askRequest({ prompt: "Bet", stakes, mode: "money", pot: true }), null);
  assert.strictEqual(askRequest({ prompt: "Bet", stakes, mode: "gold", pot: true }), null);
  assert.ok(answerOf(money, { stakes: [{ counts: [0, 2, 1], items: [] }] }));
  assert.strictEqual(answerOf(money, { stakes: [{ counts: [0, 1, 1], items: [] }] }), null);
  assert.strictEqual(answerOf(money, { stakes: [{ counts: [0, 0, 0], items: [{ id: "a", name: "Sword", value: 120 }] }] }), null);
  const items = askRequest({ prompt: "Bet", stakes, mode: "items", pot: true });
  assert.ok(!("ante" in items));
  assert.ok(answerOf(items, { stakes: [{ counts: [0, 0, 0], items: [{ id: "a", name: "Pebble", value: 1 }] }] }));
  assert.strictEqual(answerOf(items, { stakes: [{ counts: [0, 0, 0], items: [] }] }), null);
  assert.strictEqual(answerOf(items, { stakes: [{ counts: [5, 0, 0], items: [{ id: "a", name: "Pebble", value: 1 }] }] }), null);
  assert.strictEqual(answerOf(items, { stakes: [{ counts: [0, 0, 0], items: [{ id: "a", name: "A", value: 1 }, { id: "b", name: "B", value: 1 }] }] }), null);
});

/* -------------------------------------------- */
/*  The bet of a game, end to end               */
/* -------------------------------------------- */

/** Challenge u1 to a game played for `play` (money: `counts` is the bet), then let the game stake into the pot; what the players were asked and what went to the chat. */
async function stakeInto(play, counts = [0, 0, 0], reply = null, again = false) {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  for (const token of Object.values(tokens)) Object.assign(token.actor, { items: [], itemTypes: {} });
  const { DialogV2 } = globalThis.foundry.applications.api;
  const original = { prompt: DialogV2.prompt, wait: DialogV2.wait };
  const dialogs = [];
  const asked = [];
  DialogV2.prompt = async (config) => {
    const answer = await original.prompt(config);
    return config.content.includes('name="play"') ? { ...answer, play, counts } : answer;
  };
  DialogV2.wait = async (config) => {
    dialogs.push(config.content);
    return config.buttons.find(button => button.action === "confirm")?.callback() ?? null;
  };
  queries.u1 = async (name, payload) => {
    if (name.endsWith("challengeAsk")) {
      asked.push(payload.request);
      if (reply) return reply;
      return { stakes: [{ counts: payload.request.mode === "money" ? [0, 0, 5] : [0, 0, 0], items: [] }] };
    }
    return accept("t1")();
  };
  try {
    const session = await challengeToGame(input);
    posted.length = 0;
    let pot = await stake(session.id, { prompt: "Vklad?", seconds: 30 });
    if (again) pot = await stake(session.id, { prompt: "Vklad?", seconds: 30, repeat: true });
    return { pot, dialogs, asked, cards: posted.map(message => message.content) };
  } finally {
    Object.assign(DialogV2, original);
  }
}

test("a game played for money asks every player for the fixed bet, the challenger on this client, and posts one bet card", async () => {
  const { pot, dialogs, asked, cards } = await stakeInto("money", [0, 0, 5]);
  assert.deepStrictEqual(pot.entries.map(entry => [entry.tokenUuid, entry.status, entry.value]), [["t0", "answered", 500], ["t1", "answered", 500]]);
  assert.strictEqual(dialogs.length, 1, "the challenger is asked here");
  assert.deepStrictEqual(asked.map(request => [request.mode, request.ante, request.pot]), [["money", 500, true]], "the other player is asked on their client");
  assert.strictEqual(cards.length, 1);
  assert.ok(cards[0].includes("Hero t0") && cards[0].includes("Hero t1"));
});

test("a repeated fixed bet goes in without the dialog on the client that confirmed it", async () => {
  const { pot, dialogs, asked } = await stakeInto("money", [0, 0, 5], null, true);
  assert.deepStrictEqual(pot.entries.map(entry => entry.value), [500, 500]);
  assert.strictEqual(dialogs.length, 1, "confirmed once, not asked again");
  assert.deepStrictEqual(asked.map(request => request.repeat), [undefined, true]);
});

test("a player who quits instead of staking is withdrawn, not timed out, and listed once as withdrawn", async () => {
  const { pot } = await stakeInto("money", [0, 0, 5], { quit: true });
  assert.deepStrictEqual(pot.entries.map(entry => [entry.tokenUuid, entry.status]), [["t0", "answered"], ["t1", "withdrawn"]]);
});

test("a game played for honor asks nothing and posts no bet card: nothing is staked", async () => {
  const { pot, dialogs, asked, cards } = await stakeInto("honor");
  assert.ok(pot.ok);
  assert.deepStrictEqual(pot.entries.map(entry => [entry.status, entry.value]), [["answered", 0], ["answered", 0]]);
  assert.deepStrictEqual([dialogs.length, asked.length, cards.length], [0, 0, 0]);
});

test("payPot: a draw in a game of items moves no item and asks every player who staked to agree who takes what", async () => {
  const input = setup({ t0: ["u0"], t1: ["u1"] });
  const { DialogV2 } = globalThis.foundry.applications.api;
  const original = { prompt: DialogV2.prompt, wait: DialogV2.wait };
  const asked = [];
  DialogV2.prompt = async (config) => {
    const answer = await original.prompt(config);
    return config.content.includes('name="play"') ? { ...answer, play: "items" } : answer;
  };
  DialogV2.wait = async (config) => {
    asked.push(["u0", config.content]);
    return { choice: 0 };
  };
  queries.u1 = async (name, payload) => {
    if (name.endsWith("challengeAsk")) {
      asked.push(["u1", payload.request.prompt, payload.request.choices]);
      return { choice: 0 };
    }
    return accept("t1")();
  };
  try {
    const session = await challengeToGame(input);
    posted.length = 0;
    const item = (id, name) => ({ id, name, value: 5 });
    const entries = [
      { tokenUuid: "t0", userId: "u0", status: "answered", counts: [0, 0, 0], coins: 0, items: [item("i0", "Dagger")], value: 5 },
      { tokenUuid: "t1", userId: "u1", status: "answered", counts: [0, 0, 0], coins: 0, items: [item("i1", "Ring")], value: 5 }
    ];
    const result = await payPot(session.id, entries, [{ tokenUuid: "t0", place: 1 }, { tokenUuid: "t1", place: 1 }]);
    assert.deepStrictEqual(result, { ok: true, pot: 0 });
    assert.deepStrictEqual(asked.map(entry => entry[0]).sort(), ["u0", "u1"], "both players are asked");
    const prompt = asked.find(entry => entry[0] === "u1")[1];
    assert.ok(prompt.includes("Dagger") && prompt.includes("Ring"), prompt);
    assert.deepStrictEqual(asked.find(entry => entry[0] === "u1")[2], ["SCARMARK.Challenge.potDrawAgreed"]);
    assert.strictEqual(posted.length, 1, "one card: the items stay with their owners");
    assert.ok(posted[0].content.includes("SCARMARK.Challenge.potDrawItems"));
  } finally {
    Object.assign(DialogV2, original);
  }
});

/* -------------------------------------------- */
/*  A reload: what is kept and how a game goes on */
/* -------------------------------------------- */

const storedOf = (user) => JSON.parse(user.getFlag("scarmark", "challengesState") ?? "{}");

/** A running two-player session of u0 and u1 (the macro does not end it), with DialogV2.wait answered by `answer` during `body`. */
async function withRunningSession(answer, body) {
  queries.u1 = accept("t1");
  const { DialogV2 } = globalThis.foundry.applications.api;
  const original = DialogV2.wait;
  DialogV2.wait = answer;
  try {
    const session = await challengeToGame(setup({ t0: ["u0"], t1: ["u1"] }));
    await body(session);
  } finally {
    DialogV2.wait = original;
  }
}

test("a running session is kept on the challenger's own user and dropped when it ends; saveState keeps plain data only, within the cap", async () => {
  await withRunningSession(async () => null, async (session) => {
    await saveStored();
    assert.ok(storedOf(users[0]).sessions[session.id], "kept from the start");
    assert.strictEqual(await saveState(session.id, { round: 2 }), true);
    await saveStored();
    assert.deepStrictEqual(storedOf(users[0]).sessions[session.id].state, { round: 2 });
    const loop = {};
    loop.self = loop;
    assert.strictEqual(await saveState(session.id, loop), false, "not plain data");
    assert.strictEqual(await saveState(session.id, { text: "x".repeat(CHALLENGE_STATE_MAX_SIZE) }), false, "too large");
    assert.deepStrictEqual(getSession(session.id).state, { round: 2 }, "a refused state changes nothing");
    finishSession(session.id, {});
    await saveStored();
    assert.strictEqual(storedOf(users[0]).sessions[session.id], undefined, "dropped at the end");
  });
});

test("after a reload Continue runs the game again with resumed and its saved state; a player who is gone is withdrawn", async () => {
  await withRunningSession(async ({ buttons }) => buttons.find(button => button.action === "continue").callback(), async (session) => {
    await saveState(session.id, { round: 3 });
    users[1].active = false;
    executed = [];
    await resumeSessions();
    assert.deepStrictEqual(executed.map(entry => [entry.scope.sessionId, entry.scope.resumed]), [[session.id, true]]);
    const resumed = getSession(session.id);
    assert.deepStrictEqual(resumed.state, { round: 3 });
    assert.deepStrictEqual(resumed.withdrawn, ["t1"]);
    assert.ok(notes.some(note => note.includes("resumeInvalid")), "the dropped player is named");
  });
});

test("after a reload End (or the x) closes the game with a card, runs nothing and keeps it no more", async () => {
  await withRunningSession(async () => null, async (session) => {
    executed = [];
    posted.length = 0;
    await resumeSessions();
    await saveStored();
    assert.strictEqual(executed.length, 0);
    assert.strictEqual(storedOf(users[0]).sessions[session.id], undefined);
    assert.ok(posted.some(message => message.content.includes("resumeEnded")));
    assert.strictEqual(getSession(session.id).status, "cancelled");
  });
});
