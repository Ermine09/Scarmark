// The weapon clash on a Block result (combat/clash.mjs resolveWeaponClash): who tests first, breaking, shield wear, body parts, the Opportunity of a broken weapon and what is posted.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { resolveWeaponClash } from "../module/helpers/combat/clash.mjs";
import { WQ_BREAK_MARGIN } from "../module/config/index.mjs";
import { combatActor, chatContents } from "./support/combat-card-fakes.mjs";

const saved = {};
let warnings;

beforeEach(() => {
  resetStubState();
  saved.warn = globalThis.ui.notifications.warn;
  saved.user = globalThis.game.user;
  saved.users = globalThis.game.users;
  warnings = [];
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { id: "u", isGM: true };
  globalThis.game.users = { activeGM: { id: "u" } };
});
afterEach(() => {
  globalThis.ui.notifications.warn = saved.warn;
  Object.assign(globalThis.game, { user: saved.user, users: saved.users });
});

/** A weapon whose updates are recorded; `isOwner: false` makes the clash ask the GM. */
const weapon = (name, quality, system = {}, isOwner = true) => ({
  name, uuid: `Item.${name}`, isOwner, updates: [],
  system: { quality, natural: false, isShield: false, ...system },
  async update(changes) { this.updates.push(changes); }
});
const shield = (name, quality) => weapon(name, quality, { isShield: true });
const fighters = () => ({ attacker: combatActor("Actor.att", { name: "Ann" }), defender: combatActor("Actor.def", { name: "Dan" }) });
const clash = (attackerWeapon, defenderWeapon, blockLevel = "ms") => {
  const { attacker, defender } = fighters();
  return { attacker, defender, run: () => resolveWeaponClash({ attacker, attackerWeapon, defender, defenderWeapon, blockLevel }) };
};

test("two weapons that hold: both test, nothing changes, one clash card with both dice", async () => {
  const sword = weapon("Sword", 8);
  const club = weapon("Club", 6);
  stubState.rolls.push(7, 8);
  await clash(sword, club).run();
  assert.deepEqual([sword.updates, club.updates], [[], []]);
  assert.equal(stubState.chat.length, 1);
  assert.equal(stubState.chat[0].rolls.length, 2);
  assert.deepEqual(stubState.rollFormulas, ["3d6", "3d6"]);
  const card = chatContents()[0];
  assert.match(card, /clash-card/);
  assert.equal(card.match(/wqSurvived/g).length, 2);
  assert.doesNotMatch(card, /Opportunity/);
});

test("the lower-WQ weapon tests first: its roll is the first die", async () => {
  const sword = weapon("Sword", 10);
  const club = weapon("Club", 5);
  stubState.rolls.push(5 + WQ_BREAK_MARGIN, 3);
  await clash(sword, club).run();
  assert.equal(club.updates.length, 1, "the club had the first die and broke");
  assert.deepEqual(club.updates[0], { "system.broken": true });
  assert.deepEqual(sword.updates, []);
});

test("on equal WQ the attacker tests first", async () => {
  const sword = weapon("Sword", 6);
  const club = weapon("Club", 6);
  stubState.rolls.push(6 + WQ_BREAK_MARGIN, 3);
  await clash(sword, club).run();
  assert.deepEqual(sword.updates, [{ "system.broken": true }]);
  assert.deepEqual(club.updates, []);
});

test("a broken weapon stops the cascade: the other does not test, and the other side gets the Opportunity", async () => {
  const sword = weapon("Sword", 10);
  const club = weapon("Club", 5);
  stubState.rolls.push(5 + WQ_BREAK_MARGIN, 18);
  const { run } = clash(sword, club);
  await run();
  assert.equal(stubState.rolls.length, 1, "the sword never rolled");
  assert.equal(stubState.chat[0].rolls.length, 1);
  const card = chatContents()[0];
  assert.match(card, /wqBroke/);
  assert.match(card, /brokenWeaponAttackersOpportunity/, "the defender's club broke: the attacker has the Opportunity");
  assert.match(card, /Ann/);
});

test("a broken attacker's weapon is the Defender's Opportunity", async () => {
  const sword = weapon("Sword", 2);
  const club = weapon("Club", 9);
  stubState.rolls.push(2 + WQ_BREAK_MARGIN);
  await clash(sword, club).run();
  assert.match(chatContents()[0], /brokenWeaponDefendersOpportunity.*Dan/);
});

test("a roll just under WQ + the margin does not break; exactly WQ + the margin does", async () => {
  const keep = weapon("Keeps", 6);
  stubState.rolls.push(6 + WQ_BREAK_MARGIN - 1);
  await clash(keep, null).run();
  assert.deepEqual(keep.updates, []);
  const snap = weapon("Snaps", 6);
  stubState.rolls.push(6 + WQ_BREAK_MARGIN);
  await clash(snap, null).run();
  assert.deepEqual(snap.updates, [{ "system.broken": true }]);
});

test("a weapon that rolled above its WQ but did not break is not worn; a shield is, by one", async () => {
  const sword = weapon("Sword", 6);
  const buckler = shield("Buckler", 6);
  stubState.rolls.push(8, 8);
  await clash(sword, buckler).run();
  assert.deepEqual(sword.updates, []);
  assert.deepEqual(buckler.updates, [{ "system.quality": 5 }]);
  assert.match(chatContents()[0], /wqShieldWorn/);
});

test("a shield that rolled exactly its WQ is not worn", async () => {
  const buckler = shield("Buckler", 6);
  stubState.rolls.push(6);
  await clash(null, buckler).run();
  assert.deepEqual(buckler.updates, []);
});

test("a worn shield never goes below WQ 1 (0 is the body-part sentinel)", async () => {
  const buckler = shield("Buckler", 1);
  stubState.rolls.push(3);
  await clash(null, buckler).run();
  assert.deepEqual(buckler.updates, [{ "system.quality": 1 }]);
});

test("a shield that breaks is marked broken, not worn", async () => {
  const buckler = shield("Buckler", 4);
  stubState.rolls.push(4 + WQ_BREAK_MARGIN);
  await clash(null, buckler).run();
  assert.deepEqual(buckler.updates, [{ "system.broken": true }]);
});

test("a missile block (no attacker weapon) tests only the shield", async () => {
  const buckler = shield("Buckler", 6);
  stubState.rolls.push(3);
  await clash(null, buckler).run();
  assert.equal(stubState.rolls.length, 0);
  assert.equal(stubState.chat[0].rolls.length, 1);
});

test("no weapon on either side posts nothing and rolls nothing", async () => {
  stubState.rolls.push(10);
  await clash(null, null).run();
  assert.equal(stubState.chat.length, 0);
  assert.equal(stubState.rolls.length, 1);
});

test("the effective quality counts (an effect that raises it), and the weapon names are escaped on the card", async () => {
  const sword = weapon("Sword <b>", 2, { effective: { quality: 12 } });
  stubState.rolls.push(2 + WQ_BREAK_MARGIN);
  await clash(sword, null).run();
  assert.deepEqual(sword.updates, [], "against WQ 12 that roll holds");
  assert.ok(chatContents()[0].includes("Sword &lt;b&gt;"));
  assert.ok(chatContents()[0].includes('"wq":12'));
});

test("the weapon of somebody else's side is changed through the GM: a client that is not the GM asks, and the weapon is not touched here", async () => {
  const queries = [];
  globalThis.game.user = { id: "player", isGM: false };
  globalThis.game.users = { activeGM: { id: "gm", query: async (name, payload) => { queries.push({ name, payload }); return true; } } };
  const club = weapon("Club", 5, {}, false);
  stubState.rolls.push(5 + WQ_BREAK_MARGIN);
  await clash(null, club).run();
  assert.deepEqual(club.updates, []);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].payload, { uuid: "Item.Club", changes: { "system.broken": true } });
});

test("a Critical Success block with a body part is a clean parry: one line, no dice, no strike", async () => {
  const fist = weapon("Fist", 0, { natural: true });
  const sword = weapon("Sword", 6);
  stubState.rolls.push(10);
  await clash(sword, fist, "cs").run();
  assert.equal(stubState.chat.length, 1);
  assert.match(chatContents()[0], /cleanParry/);
  assert.equal(stubState.rolls.length, 1);
  assert.deepEqual(sword.updates, []);
});

test("a body part that meets the blow takes a strike: the paw line first, then the strike lands on the blocking limb's owner", async () => {
  const fist = weapon("Fist", 0, { natural: true });
  const sword = weapon("Sword", 6);
  const { run } = clash(sword, fist, "ms");
  await run();
  assert.equal(stubState.chat.length, 2);
  assert.match(chatContents()[0], /pawStrike.*Dan/, "the defender's limb takes it");
  assert.match(chatContents()[1], /noLocations/, "a victim with no hit locations gets the notice");
  assert.equal(stubState.chat[1].speaker.actor, "Actor.def");
  assert.equal(stubState.rolls.length, 0, "no WQ test for a body part");
  assert.deepEqual(sword.updates, []);
});

test("when the attacker's weapon is the body part, the attacker's own limb takes the strike", async () => {
  const claw = weapon("Claw", 0, { natural: true });
  const sword = weapon("Sword", 6);
  await clash(claw, sword, "ms").run();
  assert.match(chatContents()[0], /pawStrike.*Ann/);
  assert.equal(stubState.chat[1].speaker.actor, "Actor.att");
});

test("a weapon with WQ 0 or less counts as a body part even when it is not flagged natural", async () => {
  const stump = weapon("Stump", 0);
  await clash(null, stump, "cs").run();
  assert.match(chatContents()[0], /cleanParry/);
});

test("the card does not say a weapon broke when nobody could mark it broken", async () => {
  globalThis.game.user = { id: "player", isGM: false };
  globalThis.game.users = { activeGM: null };
  const club = weapon("Club", 5, {}, false);
  stubState.rolls.push(5 + WQ_BREAK_MARGIN);
  await clash(null, club).run();
  assert.deepEqual(club.updates, []);
  assert.doesNotMatch(chatContents()[0], /wqBroke/);
});
