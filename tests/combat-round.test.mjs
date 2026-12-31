// The round logic of combat/round.mjs: Fatigue every 5th round, bleeding of heavy wounds, who runs it, and the lost-turn notice and armor-catch reset on a new turn.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyCombatRoundFatigue, announceLostTurn } from "../module/helpers/combat/round.mjs";
import { noteBleedingStart } from "../module/helpers/bleeding.mjs";
import { FLAGS } from "../module/constants.mjs";
import { ROUND_FATIGUE, BLEEDING_WL_PER_ROUND } from "../module/config/index.mjs";
import { combatActor, fakeCombat, withUser, chatContents } from "./support/combat-card-fakes.mjs";

beforeEach(() => resetStubState());

const injury = (id, system = {}) => ({ id, type: "injury", name: id, system: { heavyBleeding: false, bleedWl: 0, ...system } });
const combatant = (actor, isDefeated = false) => ({ actor, isDefeated });
const asGM = (fn) => withUser({ isGM: true, activeGM: true }, fn);
const fatigueOf = (actor) => actor.calls.updates.map(update => update["system.resources.fatigue"]);

test("round 5: every living combatant with a Fatigue resource gains the Fatigue and one card names them", async () => {
  const a = combatActor("Actor.a", { name: "Ann", fatigue: 2 });
  const b = combatActor("Actor.b", { name: "Bob <i>", fatigue: 0 });
  const combat = fakeCombat(5, [combatant(a), combatant(b)]);
  await asGM(() => applyCombatRoundFatigue(combat, { round: 5 }));
  assert.deepEqual(fatigueOf(a), [2 + ROUND_FATIGUE]);
  assert.deepEqual(fatigueOf(b), [ROUND_FATIGUE]);
  assert.equal(combat.getFlag(FLAGS.scope, FLAGS.lastFatigueRound), 5);
  assert.equal(stubState.chat.length, 1);
  assert.match(chatContents()[0], /Ann, Bob &lt;i&gt;/, "the names are escaped");
  assert.equal(stubState.chat[0].speaker.alias, "SCARMARK.CombatAuto.fatigueRound");
});

test("rounds that are not a multiple of 5 and round 0 do nothing", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  for (const round of [0, 1, 4, 6, 9, 11]) {
    const combat = fakeCombat(round, [combatant(a)]);
    await asGM(() => applyCombatRoundFatigue(combat, { round }));
    assert.equal(combat.getFlag(FLAGS.scope, FLAGS.lastFatigueRound), undefined, `round ${round}`);
  }
  assert.deepEqual(a.calls.updates, []);
  assert.equal(stubState.chat.length, 0);
});

test("rounds 10 and 15 tick again", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  for (const round of [10, 15]) {
    await asGM(() => applyCombatRoundFatigue(fakeCombat(round, [combatant(a)]), { round }));
  }
  assert.equal(a.calls.updates.length, 2);
});

test("an update that changes no round (a turn change) does nothing", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { turn: 2 }));
  assert.deepEqual(a.calls.updates, []);
  assert.equal(stubState.chat.length, 0);
});

test("stepping back and forward across the boundary does not tick twice", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  const combat = fakeCombat(5, [combatant(a)]);
  await asGM(async () => {
    await applyCombatRoundFatigue(combat, { round: 5 });
    combat.round = 4;
    await applyCombatRoundFatigue(combat, { round: 4 });
    combat.round = 5;
    await applyCombatRoundFatigue(combat, { round: 5 });
  });
  assert.equal(a.calls.updates.length, 1);
  assert.equal(stubState.chat.length, 1);
});

test("only the active GM runs it: a player and a second GM do nothing", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  const combat = fakeCombat(5, [combatant(a)]);
  await withUser({ isGM: false, activeGM: false }, () => applyCombatRoundFatigue(combat, { round: 5 }));
  await withUser({ isGM: true, activeGM: false }, () => applyCombatRoundFatigue(combat, { round: 5 }));
  assert.deepEqual(a.calls.updates, []);
  assert.equal(combat.getFlag(FLAGS.scope, FLAGS.lastFatigueRound), undefined, "nothing is marked as done either");
  assert.equal(stubState.chat.length, 0);
});

test("a defeated combatant, one without an actor and one without a Fatigue resource are skipped", async () => {
  const dead = combatActor("Actor.dead", { fatigue: 0 });
  const plain = combatActor("Actor.plain");
  const alive = combatActor("Actor.alive", { fatigue: 1 });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(dead, true), combatant(null), combatant(plain), combatant(alive)]), { round: 5 }));
  assert.deepEqual(dead.calls.updates, []);
  assert.deepEqual(plain.calls.updates, []);
  assert.deepEqual(fatigueOf(alive), [2]);
  assert.match(chatContents()[0], /alive/);
  assert.doesNotMatch(chatContents()[0], /Actor\.dead|Actor\.plain/);
});

test("one actor on two combatants ticks once", async () => {
  const a = combatActor("Actor.a", { fatigue: 0 });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a), combatant(a)]), { round: 5 }));
  assert.equal(a.calls.updates.length, 1);
});

test("nobody to tick: no card, but the round is marked as handled", async () => {
  const combat = fakeCombat(5, [combatant(combatActor("Actor.plain"))]);
  await asGM(() => applyCombatRoundFatigue(combat, { round: 5 }));
  assert.equal(stubState.chat.length, 0);
  assert.equal(combat.getFlag(FLAGS.scope, FLAGS.lastFatigueRound), 5);
});

test("Fatigue is added to the stored value, not the effective one", async () => {
  const a = combatActor("Actor.a", { fatigue: 3 });
  a.system.resources.fatigue = 9;
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.deepEqual(fatigueOf(a), [3 + ROUND_FATIGUE]);
});

test("a wound with Heavy Bleeding gets temporary WL each tick, an ordinary wound and a non-injury item do not", async () => {
  const a = combatActor("Actor.a", { name: "Ann", fatigue: 0, items: [
    injury("bleeder", { heavyBleeding: true, bleedWl: 2 }),
    injury("fresh", { heavyBleeding: true }),
    injury("clean"),
    { id: "sword", type: "weapon", system: { heavyBleeding: true } }
  ] });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.equal(a.calls.embedded.length, 1);
  assert.equal(a.calls.embedded[0].kind, "Item");
  assert.deepEqual(a.calls.embedded[0].updates, [
    { _id: "bleeder", "system.bleedWl": 2 + BLEEDING_WL_PER_ROUND },
    { _id: "fresh", "system.bleedWl": BLEEDING_WL_PER_ROUND }
  ]);
  assert.match(chatContents()[0], /bleedingTick/);
  assert.ok(chatContents()[0].includes("bleedingWl{&quot;name&quot;:&quot;Ann&quot;,&quot;n&quot;:2}"), "the line says how many wounds bled");
});

test("a wound whose effect stopped the bleeding does not bleed", async () => {
  const stopped = injury("stopped", { heavyBleeding: true, effective: { heavyBleeding: false } });
  const a = combatActor("Actor.a", { fatigue: 0, items: [stopped] });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.deepEqual(a.calls.embedded, []);
  assert.doesNotMatch(chatContents()[0], /bleedingTick/);
});

test("a combatant bled down to Condition 0 is taken out after the card", async () => {
  const a = combatActor("Actor.a", { fatigue: 0, condition: { value: 0, pct: 0 }, items: [injury("w", { heavyBleeding: true })] });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.deepEqual(a.calls.toggles, [["dead", true]]);
  assert.equal(stubState.chat.length, 2, "the round card, then the Condition card");
  assert.match(chatContents()[0], /fatigueRound/);
  assert.match(chatContents()[1], /conditionOutNpc/);
});

test("a player character bled to Condition 0 falls unconscious, not dead", async () => {
  const a = combatActor("Actor.a", { type: "character", fatigue: 0, condition: { value: 0, pct: 0 }, items: [injury("w", { heavyBleeding: true })] });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.deepEqual(a.calls.toggles, [["unconscious", true]]);
});

test("an actor without a Fatigue resource still bleeds", async () => {
  const a = combatActor("Actor.a", { items: [injury("w", { heavyBleeding: true })] });
  await asGM(() => applyCombatRoundFatigue(fakeCombat(5, [combatant(a)]), { round: 5 }));
  assert.deepEqual(a.calls.updates, [], "no Fatigue without the resource");
  assert.deepEqual(a.calls.embedded[0]?.updates, [{ _id: "w", "system.bleedWl": BLEEDING_WL_PER_ROUND }]);
  assert.match(chatContents()[0], /bleedingTick/, "the card is posted when bleeding is all there is");
  assert.doesNotMatch(chatContents()[0], /Combat\.fatigue/, "no Fatigue line without anyone tired");
});

test("a GM who jumps from round 4 to round 6 still gets the tick of round 5", { todo: "round.mjs applyCombatRoundFatigue: only a round that is exactly a multiple of 5 ticks, so the boundary crossed by a jump (4 to 6) is skipped, and the bleeding with it" }, async () => {
  const a = combatActor("Actor.a", { fatigue: 0, items: [injury("w", { heavyBleeding: true })] });
  const combat = fakeCombat(6, [combatant(a)]);
  await asGM(() => applyCombatRoundFatigue(combat, { round: 6 }));
  assert.deepEqual(fatigueOf(a), [ROUND_FATIGUE]);
  assert.equal(a.calls.embedded.length, 1);
});

// ---------- announceLostTurn ----------

/** A combat whose current combatant is `actor`. */
const turnOf = (actor, isDefeated = false) => Object.assign(fakeCombat(1, []), { combatant: { actor, isDefeated } });

test("a new turn of a Stunned combatant says that it loses the turn, once", async () => {
  const actor = combatActor("Actor.a", { name: "Ann", statuses: ["stun"] });
  await asGM(() => announceLostTurn(turnOf(actor), { turn: 1 }));
  assert.equal(stubState.chat.length, 1);
  assert.match(chatContents()[0], /sm-lost-turn/);
  assert.match(chatContents()[0], /lostTurn/);
  assert.match(chatContents()[0], /Ann/);
});

test("an effect flagged loseAction costs the turn too and is named", async () => {
  const actor = combatActor("Actor.a", { appliedEffects: [{ name: "Panic", flags: { scarmark: { loseAction: true } } }] });
  await asGM(() => announceLostTurn(turnOf(actor), { round: 2 }));
  assert.match(chatContents()[0], /Panic/);
});

test("nothing costs the turn: no card; an update that is neither turn nor round: nothing at all", async () => {
  const actor = combatActor("Actor.a", { statuses: ["stun"] });
  await asGM(() => announceLostTurn(turnOf(combatActor("Actor.b")), { turn: 1 }));
  await asGM(() => announceLostTurn(turnOf(actor), { active: true }));
  assert.equal(stubState.chat.length, 0);
});

test("a defeated combatant and a combatant without an actor lose nothing to announce", async () => {
  const actor = combatActor("Actor.a", { statuses: ["stun"] });
  await asGM(async () => {
    await announceLostTurn(turnOf(actor, true), { turn: 1 });
    await announceLostTurn(turnOf(null), { turn: 1 });
    await announceLostTurn(Object.assign(fakeCombat(1, []), { combatant: undefined }), { turn: 1 });
  });
  assert.equal(stubState.chat.length, 0);
});

test("only the active GM announces it", async () => {
  const actor = combatActor("Actor.a", { statuses: ["stun"] });
  await withUser({ isGM: false, activeGM: false }, () => announceLostTurn(turnOf(actor), { turn: 1 }));
  assert.equal(stubState.chat.length, 0);
});

test("a new turn lets the character catch a wound on the armor again: the flag is cleared, and only when it is set", async () => {
  const actor = combatActor("Actor.a");
  await asGM(() => announceLostTurn(turnOf(actor), { turn: 1 }));
  assert.deepEqual(actor.calls.unset, []);
  await actor.setFlag(FLAGS.scope, FLAGS.armorCatch, true);
  await asGM(() => announceLostTurn(turnOf(actor), { turn: 2 }));
  assert.deepEqual(actor.calls.unset, [[FLAGS.scope, FLAGS.armorCatch]]);
});

test("the armor-catch flag is cleared even for a defeated combatant, before the lost-turn check", async () => {
  const actor = combatActor("Actor.a", { statuses: ["stun"] });
  await actor.setFlag(FLAGS.scope, FLAGS.armorCatch, true);
  await asGM(() => announceLostTurn(turnOf(actor, true), { turn: 1 }));
  assert.equal(actor.calls.unset.length, 1);
  assert.equal(stubState.chat.length, 0);
});

test("a latecomer tires on its own count, once, also after stepping back", async () => {
  const early = combatActor("Actor.a", { fatigue: 0 });
  const late = combatActor("Actor.b", { fatigue: 0 });
  const combat = fakeCombat(5, [combatant(early), { actor: late, getFlag: () => 4 }]);
  await asGM(async () => {
    for (const round of [5, 8, 7, 8]) {
      combat.round = round;
      await applyCombatRoundFatigue(combat, { round });
    }
  });
  assert.equal(early.calls.updates.length, 1);
  assert.equal(late.calls.updates.length, 1);
});

test("heavy bleeding is counted from the round of the wound", async () => {
  const cut = { ...injury("cut", { heavyBleeding: true }), getFlag: () => ({ combat: "combat1", round: 4 }) };
  const actor = combatActor("Actor.b", { items: [cut] });
  const combat = fakeCombat(5, [{ actor }]);
  await asGM(async () => {
    await applyCombatRoundFatigue(combat, { round: 5 });
    assert.deepEqual(actor.calls.embedded, []);
    combat.round = 8;
    await applyCombatRoundFatigue(combat, { round: 8 });
  });
  assert.equal(actor.calls.embedded.length, 1);
});

test("an edit that leaves the bleeding alone does not restart its count", async () => {
  let reads = 0;
  const item = { get type() { reads++; return "injury"; } };
  await asGM(() => noteBleedingStart(item, { system: { bleedWl: 1 } }));
  assert.equal(reads, 0);
});
