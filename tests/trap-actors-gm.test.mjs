// The GM side of a trap (helpers/trap-actors.mjs): putting one on the map (who knows it, who owns what), and who may spend it, take its token away or pick it up. Fake documents only.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { setTrap, spendTrap, unarmTrap, takeTrap, spendRiggedTrap, registerTrapHooks } from "../module/helpers/trap-actors.mjs";

const GM = { id: "gm", isGM: true, character: null };
const PLAYER = { id: "p1", isGM: false, character: null };
const STRANGER = { id: "p2", isGM: false, character: null };

let created;
let tokensMade;
let actorUpdates;

/** A gear item with Trap ticked, carried by `owner` (or in the sidebar when null). */
function trapItem(owner = null) {
  return { documentName: "Item", type: "gear", name: "Bear trap", img: "", uuid: "Item.bt", parent: owner, system: { isTrap: true, quantity: 2, description: "", trap: { shape: "circle", size: 1, tier: 2, spotTier: 1, behaviors: { r1: { name: "", actions: [] } } } }, toObject() { return { name: this.name, type: "gear", system: structuredClone(this.system), _id: "x" }; }, update: async () => {} };
}

beforeEach(() => {
  resetStubState();
  created = [];
  tokensMade = [];
  actorUpdates = [];
  const scene = { id: "s1", grid: { size: 100 }, levels: undefined, tokens: [], createEmbeddedDocuments: async (type, data) => { tokensMade.push(...data); return data; } };
  globalThis.game.users = new Map([[GM.id, GM], [PLAYER.id, PLAYER], [STRANGER.id, STRANGER]]);
  globalThis.game.scenes = { get: id => (id === "s1" ? scene : null) };
  globalThis.game.folders = [{ id: "f1", type: "Actor", name: "Traps" }];
  globalThis.game.actors = [];
  globalThis.foundry.documents = { Folder: { implementation: { create: async () => ({ id: "f1" }) } } };
  globalThis.Actor = { implementation: { create: async data => { created.push(data); return { ...data, getTokenDocument: async data => ({ toObject: () => data }) }; } } };
});

const payload = (extra = {}) => ({ sourceUuid: "Item.bt", sceneId: "s1", x: 250, y: 250, ...extra });
const sidebar = (item) => { globalThis.fromUuid = async () => item; };

test("a trap a GM puts down is known by nobody: the monsters and the guards are caught by it, like the players", async () => {
  sidebar(trapItem());
  const answer = await setTrap(payload({ userId: "gm" }), { user: GM });
  assert.strictEqual(answer.ok, true);
  assert.deepStrictEqual(created[0].system.knownBy, []);
  assert.strictEqual(created[0].flags.scarmark.placedBy, "gm", "the placer is still recorded: they disarm it with no roll");
  assert.strictEqual(tokensMade.length, 1);
  assert.notStrictEqual(tokensMade[0].hidden, true, "the token is not hidden for Foundry: it is drawn per user");
});

test("a trap whose token could not be made leaves no actor behind", async () => {
  sidebar(trapItem());
  let deleted = 0;
  globalThis.Actor.implementation.create = async data => ({ ...data, getTokenDocument: async () => { throw new Error("no token"); }, delete: async () => { deleted++; } });
  await assert.rejects(setTrap(payload({ userId: "gm" }), { user: GM }), /no token/);
  assert.strictEqual(deleted, 1);
});

test("a trap a player puts down is known by that player and their character", async () => {
  const mara = { documentName: "Actor", uuid: "Actor.mara", type: "character", testUserPermission: (user) => user.id === "p1" };
  const item = trapItem(mara);
  sidebar(item);
  const answer = await setTrap(payload({ userId: "p1" }), { user: PLAYER });
  assert.strictEqual(answer.ok, true);
  assert.deepStrictEqual(created[0].system.knownBy.sort(), ["Actor.mara", "User.p1"].sort());
});

test("a player cannot put down a trap that is not theirs, nor one from the sidebar", async () => {
  const mara = { documentName: "Actor", uuid: "Actor.mara", type: "character", testUserPermission: (user) => user.id === "p1" };
  sidebar(trapItem(mara));
  assert.deepStrictEqual(await setTrap(payload({ userId: "p2" }), { user: STRANGER }), { ok: false, reason: "notYours" });
  sidebar(trapItem(null));
  assert.deepStrictEqual(await setTrap(payload({ userId: "p1" }), { user: PLAYER }), { ok: false, reason: "notYours" });
  assert.strictEqual(created.length, 0);
});

// ---- who may touch a trap that is on the map
function onMap(ownerOf = []) {
  const trap = { documentName: "Actor", type: "trap", id: "trap1", update: async changes => { actorUpdates.push(changes); } };
  const scene = { id: "s1", tokens: [{ actor: { testUserPermission: user => ownerOf.includes(user.id) } }] };
  const token = { documentName: "Token", uuid: "Scene.s1.Token.t", actor: trap, parent: scene, deleted: false, delete: async function () { this.deleted = true; } };
  globalThis.fromUuid = async () => token;
  return token;
}

test("spending a trap takes its token away: the GM may, a player with a creature on that scene may, a stranger may not", async () => {
  const token = onMap(["p1"]);
  token.actor.toObject = () => ({ system: { source: {} } });
  await spendTrap({ tokenUuid: token.uuid, userId: "p2" });
  assert.strictEqual(token.deleted, false, "a player with no creature on the scene changed nothing");
  await spendTrap({ tokenUuid: token.uuid }, { user: STRANGER });
  assert.strictEqual(token.deleted, false);
  await spendTrap({ tokenUuid: token.uuid, userId: "p1" });
  assert.strictEqual(token.deleted, true);
});

test("unarming a trap keeps its token and only ticks it unarmed: the GM and a player with a creature on that scene may, a stranger may not", async () => {
  const token = onMap(["p1"]);
  await unarmTrap({ tokenUuid: token.uuid, userId: "p2" });
  assert.strictEqual(actorUpdates.length, 0);
  await unarmTrap({ tokenUuid: token.uuid, userId: "p1" });
  assert.deepStrictEqual(actorUpdates.at(-1), { "system.unarmed": true });
  assert.strictEqual(token.deleted, false);
});

test("a rigged container or item loses its trap through a player who has a character, not by one who has none", async () => {
  const container = { documentName: "Actor", type: "container", system: { isTrap: true }, update: async changes => { actorUpdates.push(changes); } };
  globalThis.fromUuid = async () => container;
  const makesCharacter = userId => ({ type: "character", testUserPermission: user => user.id === userId });
  globalThis.game.actors = [makesCharacter("p1")];
  await spendRiggedTrap({ uuid: "Actor.c", userId: "p1" });
  assert.deepStrictEqual(actorUpdates.at(-1), { "system.isTrap": false });
  assert.strictEqual(actorUpdates.length, 1);
  await spendRiggedTrap({ uuid: "Actor.c", userId: "p1", unarm: true });
  assert.deepStrictEqual(actorUpdates.at(-1), { "system.trap.unarmed": true }, "unarmed: the trap stays on it and does nothing");
  actorUpdates.pop();
  await spendRiggedTrap({ uuid: "Actor.c", userId: "p2" });
  assert.strictEqual(actorUpdates.length, 1, "no character, no spending");
});

test("picking a trap up: an unknown mode is refused, and so is a character the user does not own", async () => {
  const token = onMap(["p1"]);
  token.actor.toObject = () => ({ name: "Pit", img: "", system: { source: {}, kind: "trap" } });
  const target = { documentName: "Actor", type: "character", uuid: "Actor.mara", testUserPermission: user => user.id === "p1", createEmbeddedDocuments: async () => [{ name: "Pit" }] };
  globalThis.fromUuid = async uuid => (uuid === token.uuid ? token : target);
  assert.deepStrictEqual(await takeTrap({ tokenUuid: token.uuid, targetUuid: "Actor.mara", mode: "everything", userId: "p1" }, { user: PLAYER }), { ok: false, reason: "failed" });
  assert.deepStrictEqual(await takeTrap({ tokenUuid: token.uuid, targetUuid: "Actor.mara", mode: "item", userId: "p2" }, { user: STRANGER }), { ok: false, reason: "badTarget" });
  assert.strictEqual(token.deleted, false);
});

test("the region of a trap is made again when its shape or its behavior changes, not for an edit inside the behavior", async () => {
  const hooks = {};
  globalThis.Hooks = { on: (name, fn) => { (hooks[name] ??= []).push(fn); }, once() {} };
  registerTrapHooks();
  const made = [];
  const actor = { documentName: "Actor", type: "trap", id: "trap1", name: "Pit", system: { shape: "circle", size: 1, behaviors: { a: { when: "crossed" } } } };
  const scene = { grid: { size: 100 }, tokens: [], regions: [], createEmbeddedDocuments: async (type, data) => { made.push(...data); }, deleteEmbeddedDocuments: async () => {} };
  const token = { uuid: "Scene.s1.Token.t", actorId: "trap1", actor, parent: scene, x: 0, y: 0, width: 1, height: 1 };
  // As Foundry does: an update of the token changes it and calls the hook.
  token.update = async changes => { Object.assign(token, changes); for (const fn of hooks.updateToken) fn(token, changes); };
  scene.tokens.push(token);
  scene.regions.push({ id: "r", getFlag: () => token.uuid, behaviors: [{ system: { row: "a" } }] });
  globalThis.game.scenes = [scene];
  globalThis.game.user = GM;
  globalThis.game.users.activeGM = GM;
  const update = async (changes) => { for (const fn of hooks.updateActor) fn(actor, changes); await new Promise(resolve => setTimeout(resolve)); };
  await update({ system: { behaviors: { a: { actions: [] } } } });
  assert.strictEqual(made.length, 0, "a message was edited");
  await update({ system: { size: 2 } });
  assert.strictEqual(made.length, 1);
  actor.system.size = 2;
  await update({ system: { size: 2 } });
  assert.deepStrictEqual([token.x, token.y, token.width, token.height], [-50, -50, 2, 2], "the token grows around its centre");
  assert.strictEqual(made.length, 2);
  made.pop();
  actor.system.behaviors = { b: { when: "crossed" } };
  await update({ system: { behaviors: { b: {} } } });
  assert.strictEqual(made.length, 2, "the region named a behavior that is gone");
});
