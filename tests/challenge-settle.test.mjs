// settleFor, the owner's side of a bet: only for a character this user owns, only within what the player pledged in the dialog, one settling per pledge.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { iouItem, restorePledges, setPledge, settleFor } from "../module/helpers/challenge-purse.mjs";
import { saveStored } from "../module/helpers/challenge-store.mjs";
import { actor, good, coins, withFlags } from "./support/fake-actors.mjs";

const registry = new Map();
let hero;
beforeEach(() => {
  resetStubState();
  setPledge("Token.t1", undefined);
  registry.clear();
  hero = actor("Actor.hero", "character", [coins("c1", 50), good("gem", "Gem", 1, 40)]);
  registry.set("Token.t1", { documentName: "Token", actor: hero });
  globalThis.game.packs = { get: () => null };
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
  globalThis.game.user = withFlags({ id: "u1", isGM: false });
  globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
  console.warn = () => {};
  console.error = () => {};
});

const settle = (extra = {}) => settleFor({ tokenUuid: "Token.t1", take: 0, items: [], give: 0, receive: [], ...extra });

test("settleFor: nothing happens for a character the user does not own", async () => {
  hero.testUserPermission = () => false;
  setPledge("Token.t1", { coins: 50, items: [], value: 50 });
  assert.deepStrictEqual(await settle({ take: 10 }), { ok: false, reason: "refused" });
  assert.strictEqual(hero.items.get("c1").system.quantity, 50);
  assert.deepStrictEqual(await settleFor({ tokenUuid: "Token.none" }), { ok: false, reason: "refused" });
});

test("settleFor: without a pledge from the dialog it refuses, and a pledge is used up by one settling", async () => {
  assert.deepStrictEqual((await settle({ take: 10 })).reason, "nopledge");
  setPledge("Token.t1", { coins: 50, items: [], value: 50 });
  assert.strictEqual((await settle({ take: 10 })).taken, 10);
  assert.strictEqual((await settle({ take: 10 })).reason, "nopledge");
  assert.strictEqual(hero.items.get("c1").system.quantity, 40);
});

test("settleFor: the coins and the items lost are taken, what is won is paid, all within the pledge", async () => {
  setPledge("Token.t1", { coins: 20, items: ["gem"], value: 60 });
  const out = await settle({ take: 500, items: ["gem", "unknown"], give: 7 });
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.taken, 20, "no more than pledged is taken");
  assert.deepStrictEqual(out.lost, ["Gem"], "an item that was not pledged is left alone");
  assert.strictEqual(out.given, 7);
  assert.strictEqual(hero.items.get("c1").system.quantity, 37);
  assert.ok(!hero.items.has("gem"), "the staked unit was the last one");
});

test("settleFor: what the character cannot pay becomes a promissory note", async () => {
  hero.items.get("c1").data.system.quantity = 5;
  setPledge("Token.t1", { coins: 30, items: [], value: 30 });
  const out = await settle({ take: 30 });
  assert.deepStrictEqual([out.taken, out.debt, out.iou], [5, 25, true]);
  assert.ok(hero.items.contents.some(item => item.name === "SCARMARK.Challenge.iouDebtor"));
  assert.ok(!hero.items.has("c1") || hero.items.get("c1").system.quantity === 0, "all the coins it had are gone");
});

test("settleFor: the debt is shared among the creditors, one note of the debtor for each, with their names in the note", async () => {
  hero.items.get("c1").data.system.quantity = 5;
  setPledge("Token.t1", { coins: 30, items: [], value: 30 });
  const out = await settle({ take: 30, creditors: ["Anna", "Bruno"] });
  assert.deepStrictEqual([out.taken, out.debt], [5, 25]);
  const notes = hero.items.contents.filter(item => item.name === "SCARMARK.Challenge.iouDebtor");
  assert.strictEqual(notes.length, 2);
  assert.ok(notes[0].system.notes.includes('"creditor":"Anna"') && notes[0].system.notes.includes('"sum":"'), "the first creditor is named in the note");
  assert.ok(notes[1].system.notes.includes('"creditor":"Bruno"'));
});

test("settleFor: a woman owes in the feminine form of the note", async () => {
  hero.items.get("c1").data.system.quantity = 0;
  hero.system.gender = "female";
  setPledge("Token.t1", { coins: 10, items: [], value: 10 });
  await settle({ take: 10, creditors: ["Anna"] });
  assert.ok(hero.items.contents.find(item => item.name === "SCARMARK.Challenge.iouDebtor").system.notes.startsWith("SCARMARK.Challenge.iouNoteF"));
});

test("settleFor: a character that has the money it lost gets no promissory note", async () => {
  setPledge("Token.t1", { coins: 30, items: [], value: 30 });
  const out = await settle({ take: 30 });
  assert.deepStrictEqual([out.taken, out.debt, out.iou], [30, 0, false]);
  assert.ok(!hero.items.contents.some(item => item.name === "SCARMARK.Challenge.iouDebtor"));
  assert.strictEqual(hero.items.get("c1").system.quantity, 20);
});

test("settleFor: only what the character lacks is owed, and a loss to the table is a note without a name", async () => {
  hero.items.get("c1").data.system.quantity = 12;
  setPledge("Token.t1", { coins: 30, items: [], value: 30 });
  const out = await settle({ take: 30 });
  assert.deepStrictEqual([out.taken, out.debt], [12, 18]);
  const notes = hero.items.contents.filter(item => item.name === "SCARMARK.Challenge.iouDebtor");
  assert.strictEqual(notes.length, 1);
  assert.ok(notes[0].system.notes.startsWith("SCARMARK.Challenge.iouNoteOpen"), "no creditor: the debt is to the table");
});

test("settleFor: what is won in the same settling is paid first, so it covers the loss before anything is owed", async () => {
  hero.items.get("c1").data.system.quantity = 0;
  setPledge("Token.t1", { coins: 7, items: [], value: 7 });
  const covered = await settle({ take: 7, give: 7 });
  assert.deepStrictEqual([covered.given, covered.taken, covered.debt, covered.iou], [7, 7, 0, false]);
  assert.ok(!hero.items.contents.some(item => item.name === "SCARMARK.Challenge.iouDebtor"));
  hero = actor("Actor.hero", "character", [coins("c1", 0)]);
  registry.set("Token.t1", { documentName: "Token", actor: hero });
  setPledge("Token.t1", { coins: 7, items: [], value: 7 });
  const partly = await settle({ take: 7, give: 4 });
  assert.deepStrictEqual([partly.given, partly.taken, partly.debt, partly.iou], [4, 4, 3, true]);
});

test("settleFor: a win alone takes nothing and leaves the stake with the character (1 to 1 pays the stake once more)", async () => {
  setPledge("Token.t1", { coins: 7, items: [], value: 7 });
  const out = await settle({ give: 7 });
  assert.deepStrictEqual([out.taken, out.given, out.debt, out.iou], [0, 7, 0, false]);
  assert.strictEqual(hero.items.get("c1").system.quantity, 57, "the stake (50) stays and the win (7) is added on top");
});

test("iouItem: the creditor's note is worth the debt, the debtor's nothing", () => {
  const debtor = iouItem("debtor", { debtor: "A", female: false, sum: 140, creditor: "B" });
  const creditor = iouItem("creditor", { debtor: "A", female: false, sum: 140, creditor: "B" });
  assert.strictEqual(debtor.system.value, 0);
  assert.strictEqual(creditor.system.value, 140);
});

test("a pledge survives a reload: it is stored on the user and restored from there, and still used up by one settling", async () => {
  setPledge("Token.t1", { coins: 50, items: [], value: 50 });
  await saveStored();
  const kept = globalThis.game.user.getFlag("scarmark", "challengesState");
  setPledge("Token.t1", undefined);
  await saveStored();
  await globalThis.game.user.setFlag("scarmark", "challengesState", kept);
  restorePledges();
  assert.strictEqual((await settle({ take: 10 })).taken, 10);
  await saveStored();
  assert.deepStrictEqual(JSON.parse(globalThis.game.user.getFlag("scarmark", "challengesState")).pledges, {}, "used up, also in the store");
});
