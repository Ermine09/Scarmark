// The tests a wound forces (combat/forced-tests.mjs rollStunTest, rollFumbleStumble) and the Shock Roll (dice/wounds.mjs rollShock): targets, outcomes, the statuses they apply, their cards, cancelled dialogs and statuses that cannot be applied.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { rollStunTest, rollFumbleStumble } from "../module/helpers/combat/forced-tests.mjs";
import { rollShock } from "../module/helpers/dice/wounds.mjs";
import { FLAGS } from "../module/constants.mjs";
import { STUN_TARGET, STUN_RIGID_BONUS, STUN_SOFT_BONUS, STUNNED_DURATION, ROLL_OUTCOME_KEY_PREFIX } from "../module/config/index.mjs";
import { combatActor, scriptDialogs, chatContents } from "./support/combat-card-fakes.mjs";

const saved = {};
let infos;
let warnLog;
let dialogs;

beforeEach(() => {
  resetStubState();
  saved.info = globalThis.ui.notifications.info;
  saved.warn = console.warn;
  saved.combat = globalThis.game.combat;
  infos = [];
  warnLog = [];
  globalThis.ui.notifications.info = (text) => infos.push(text);
  console.warn = (...args) => warnLog.push(args);
  dialogs = null;
});
afterEach(() => {
  globalThis.ui.notifications.info = saved.info;
  console.warn = saved.warn;
  globalThis.game.combat = saved.combat;
  dialogs?.restore();
});

const helm = (system = {}) => ({ id: "helm", type: "armor", name: "Helm", system: { carried: true, worn: true, container: "", layer: 2, quality: 5, coverage: [{ type: "head", side: "", wear: 0 }], ...system } });
const targetOf = (html) => Number(/Target: (\d+)/.exec(html)[1]);
const always = (outcome, scope) => ({ name: "Fate", system: { changes: [{ key: `${ROLL_OUTCOME_KEY_PREFIX}${outcome}.${scope}`, type: "add", value: 1 }] } });

// ---------- Stun Test ----------

test("Stun Test: d100 against 50 plus the modifier; the card names the cause, the target and the roll", async () => {
  const victim = combatActor("Actor.v", { name: "Brom" });
  stubState.rolls.push(33);
  await rollStunTest(victim, { modifier: 10 });
  const card = chatContents()[0];
  assert.equal(targetOf(card), STUN_TARGET + 10);
  assert.match(card, /Roll: 33/);
  assert.match(card, /Brom - SCARMARK\.CombatAuto\.stunTest/);
  assert.match(card, /stun\.blow/);
  assert.match(card, /outcome-ms/);
  assert.deepEqual(victim.calls.toggles, [], "a success applies nothing");
  assert.equal(stubState.chat[0].rolls.length, 1, "the die goes with the card");
});

test("Stun Test: a rigid helm adds the rigid bonus, other armor of layer 2 the soft one, clothing and a piece not worn nothing; the sum is shown", async () => {
  const cases = [
    [helm({ rigid: true }), STUN_RIGID_BONUS],
    [helm(), STUN_SOFT_BONUS],
    [helm({ layer: 1 }), 0],
    [helm({ rigid: true, worn: false }), 0],
    [helm({ rigid: true, carried: false }), 0],
    [helm({ rigid: true, coverage: [{ type: "torso", side: "", wear: 0 }] }), 0]
  ];
  for (const [piece, bonus] of cases) {
    const victim = combatActor("Actor.v", { items: [piece] });
    stubState.rolls.push(44);
    await rollStunTest(victim, { modifier: 0 });
    const card = chatContents().at(-1);
    assert.equal(targetOf(card), STUN_TARGET + bonus, JSON.stringify(piece.system));
    assert.equal(card.includes("stun.protection"), bonus > 0);
  }
});

test("Stun Test: an electric shock gets no help from a helm", async () => {
  const victim = combatActor("Actor.v", { items: [helm({ rigid: true })] });
  stubState.rolls.push(44);
  await rollStunTest(victim, { cause: "electric", modifier: 0 });
  assert.equal(targetOf(chatContents()[0]), STUN_TARGET);
  assert.match(chatContents()[0], /stun\.electric/);
});

test("Stun Test: the roll bonus of an effect for stun counts, the target is capped at 95 and floored at 0", async () => {
  const victim = combatActor("Actor.v");
  victim.system.rollMods = { stun: 15 };
  stubState.rolls.push(44, 44, 44);
  await rollStunTest(victim, { modifier: 0 });
  await rollStunTest(victim, { modifier: 200 });
  await rollStunTest(victim, { modifier: -200 });
  assert.deepEqual(chatContents().map(targetOf), [65, 95, 0]);
});

test("Stun Test: a failure stuns for one round, once", async () => {
  const victim = combatActor("Actor.v");
  stubState.rolls.push(97);
  await rollStunTest(victim, { modifier: 0 });
  assert.deepEqual(victim.calls.toggles, [["stun", true]]);
  assert.deepEqual(victim.calls.effectUpdates, [["stun", { duration: STUNNED_DURATION }]]);
  assert.match(chatContents()[0], /outcome-mf/);
  assert.match(chatContents()[0], /stun\.applied/);
});

test("Stun Test: a victim that is stunned already keeps its status and its running duration", async () => {
  const victim = combatActor("Actor.v", { statuses: ["stun"] });
  victim.effects.push({ statuses: new Set(["stun"]) });
  stubState.rolls.push(97);
  await rollStunTest(victim, { modifier: 0 });
  assert.deepEqual(victim.calls.effectUpdates, [], "the duration is not reset");
});

test("Stun Test: a critical failure knocks the victim out and says so; a critical success applies nothing", async () => {
  const victim = combatActor("Actor.v");
  stubState.rolls.push(100, 5);
  await rollStunTest(victim, { modifier: 0 });
  assert.deepEqual(victim.calls.toggles, [["unconscious", true]]);
  assert.match(chatContents()[0], /outcome-cf/);
  assert.match(chatContents()[0], /stun\.unconscious/);
  await rollStunTest(victim, { modifier: 0 });
  assert.match(chatContents()[1], /outcome-cs/);
  assert.equal(victim.calls.toggles.length, 1);
});

test("Stun Test: a woman gets the female text on a success or a failure, not on a critical", async () => {
  const woman = combatActor("Actor.w", { gender: "female" });
  const man = combatActor("Actor.m");
  stubState.rolls.push(33, 97, 5, 33);
  await rollStunTest(woman, { modifier: 0 });
  await rollStunTest(woman, { modifier: 0 });
  await rollStunTest(woman, { modifier: 0 });
  await rollStunTest(man, { modifier: 0 });
  const texts = chatContents().map(card => [...card.matchAll(/SCARMARK\.CombatAuto\.stun\.(cs|ms|mf|cf)F?<\/div>/g)].at(-1)[0].replace(/.*stun\.|<.*/g, ""));
  assert.deepEqual(texts, ["msF", "mfF", "cs", "ms"]);
});

test("Stun Test: when the status cannot be applied the roll card still comes, with a note", async () => {
  const victim = combatActor("Actor.v", { failToggle: true });
  stubState.rolls.push(97);
  await rollStunTest(victim, { modifier: 0 });
  assert.equal(stubState.chat.length, 1);
  assert.match(chatContents()[0], /stun\.notApplied/);
  assert.equal(warnLog.length, 1);
});

test("Stun Test: without a modifier the dialog asks; closing it rolls nothing; the answer is used", async () => {
  const victim = combatActor("Actor.v");
  dialogs = scriptDialogs([null, -20]);
  stubState.rolls.push(33);
  await rollStunTest(victim);
  assert.equal(stubState.chat.length, 0);
  assert.equal(stubState.rolls.length, 1, "no die rolled");
  await rollStunTest(victim);
  assert.equal(targetOf(chatContents()[0]), STUN_TARGET - 20);
  assert.match(chatContents()[0], /50 &minus; 20/);
  assert.equal(dialogs.asked.length, 2);
});

test("Stun Test: no victim, nothing happens", async () => {
  await rollStunTest(undefined);
  assert.equal(stubState.chat.length, 0);
});

test("Stun Test: an effect that forces a failure on stun turns a success into a stun and the card says why", async () => {
  const victim = combatActor("Actor.v", { appliedEffects: [always("failure", "stun")] });
  stubState.rolls.push(33);
  await rollStunTest(victim, { modifier: 0 });
  assert.match(chatContents()[0], /outcome-mf/);
  assert.match(chatContents()[0], /forced-outcome/);
  assert.deepEqual(victim.calls.toggles, [["stun", true]]);
});

// ---------- Fumble and Stumble ----------

test("Fumble test: DEX x 5, a pass holds the weapon", async () => {
  const victim = combatActor("Actor.v", { dex: 12, agl: 4 });
  stubState.rolls.push(44);
  await rollFumbleStumble(victim, "fumble");
  assert.equal(targetOf(chatContents()[0]), 60);
  assert.match(chatContents()[0], /fumbleTest/);
  assert.match(chatContents()[0], /fumbleHeld/);
  assert.deepEqual(victim.calls.toggles, []);
});

test("Fumble test: a failure drops the weapon in the text only, no status is applied", async () => {
  const victim = combatActor("Actor.v", { dex: 12 });
  stubState.rolls.push(98);
  await rollFumbleStumble(victim, "fumble");
  assert.match(chatContents()[0], /fumbleDropped/);
  assert.deepEqual(victim.calls.toggles, []);
});

test("Stumble test: AGL x 5; a failure knocks the victim down (Prone), a pass does not", async () => {
  const victim = combatActor("Actor.v", { dex: 18, agl: 10 });
  stubState.rolls.push(51, 49);
  await rollFumbleStumble(victim, "stumble");
  assert.equal(targetOf(chatContents()[0]), 50);
  assert.match(chatContents()[0], /stumbleFell/);
  assert.deepEqual(victim.calls.toggles, [["prone", true]]);
  const other = combatActor("Actor.o", { agl: 10 });
  stubState.rolls.push(49);
  await rollFumbleStumble(other, "stumble");
  assert.match(chatContents()[1], /stumbleStayed/);
  assert.deepEqual(other.calls.toggles, []);
});

test("Stumble test: a victim that is Prone already makes no test, only a notice", async () => {
  const victim = combatActor("Actor.v", { name: "Brom", statuses: ["prone"] });
  stubState.rolls.push(51);
  await rollFumbleStumble(victim, "stumble");
  assert.equal(stubState.chat.length, 0);
  assert.equal(stubState.rolls.length, 1, "no die rolled");
  assert.equal(infos.length, 1);
  assert.match(infos[0], /noStumble/);
  assert.match(infos[0], /Brom/);
});

test("Fumble test: a Prone victim does make the Fumble test, with the body-state penalty on DEX", async () => {
  const victim = combatActor("Actor.v", { dex: 12, statuses: ["prone"] });
  stubState.rolls.push(44);
  await rollFumbleStumble(victim, "fumble");
  assert.equal(targetOf(chatContents()[0]), 60 - 20);
});

test("Stumble and Fumble: the roll bonus of the kind and of the attribute count", async () => {
  const victim = combatActor("Actor.v", { dex: 10, agl: 10 });
  victim.system.rollMods = { stumble: 10, attribute: { agl: 5 }, fumble: -10 };
  stubState.rolls.push(44, 44);
  await rollFumbleStumble(victim, "stumble");
  await rollFumbleStumble(victim, "fumble");
  assert.deepEqual(chatContents().map(targetOf), [65, 40]);
});

test("Stumble test: if Prone cannot be applied after the fall, the card stays and a warning is logged", async () => {
  const victim = combatActor("Actor.v", { failToggle: true });
  stubState.rolls.push(97);
  await rollFumbleStumble(victim, "stumble");
  assert.equal(stubState.chat.length, 1);
  assert.equal(warnLog.length, 1);
});

test("Fumble and Stumble: no victim, nothing happens", async () => {
  await rollFumbleStumble(undefined, "fumble");
  await rollFumbleStumble(null, "stumble");
  assert.equal(stubState.chat.length, 0);
});

test("Stumble test: an effect that forces a pass keeps a failed roll standing", async () => {
  const victim = combatActor("Actor.v", { appliedEffects: [always("success", "stumble")] });
  stubState.rolls.push(97);
  await rollFumbleStumble(victim, "stumble");
  assert.match(chatContents()[0], /stumbleStayed/);
  assert.deepEqual(victim.calls.toggles, []);
});

test("the cards of the Fumble, Stumble and Shock tests colour their outcome like the other test cards", async () => {
  const victim = combatActor("Actor.v", { condition: { pct: 30 } });
  stubState.rolls.push(97, 97, 97);
  await rollFumbleStumble(victim, "fumble");
  await rollFumbleStumble(victim, "stumble");
  await rollShock(victim);
  for (const card of chatContents()) assert.match(card, /test-outcome outcome-(cs|ms|mf|cf)"/);
});

// ---------- Shock Roll ----------

test("Shock Roll: d100 against twice the Condition %; a pass stands and applies nothing", async () => {
  const actor = combatActor("Actor.a", { condition: { pct: 20, value: 5 } });
  stubState.rolls.push(33);
  await rollShock(actor);
  assert.equal(targetOf(chatContents()[0]), 40);
  assert.match(chatContents()[0], /Condition 20 %/);
  assert.match(chatContents()[0], /shockStands/);
  assert.deepEqual(actor.calls.toggles, []);
});

test("Shock Roll: a failure puts the victim Prone (the female text for a woman), a critical failure knocks out", async () => {
  const man = combatActor("Actor.m", { condition: { pct: 20 } });
  const woman = combatActor("Actor.w", { condition: { pct: 20 }, gender: "female" });
  const out = combatActor("Actor.o", { condition: { pct: 20 } });
  stubState.rolls.push(97, 97, 100);
  await rollShock(man);
  await rollShock(woman);
  await rollShock(out);
  assert.deepEqual(man.calls.toggles, [["prone", true]]);
  assert.deepEqual(woman.calls.toggles, [["prone", true]]);
  assert.deepEqual(out.calls.toggles, [["unconscious", true]]);
  const [a, b, c] = chatContents();
  assert.match(a, /shockDowned</);
  assert.match(b, /shockDownedF/);
  assert.match(c, /shockUnconscious/);
});

test("Shock Roll: a critical success in a running combat waives the Shock Rolls of that combat, outside combat it sets no flag", async () => {
  const actor = combatActor("Actor.a", { condition: { pct: 20 } });
  stubState.rolls.push(5, 5);
  await rollShock(actor);
  assert.equal(actor.getFlag(FLAGS.scope, FLAGS.shockGrit), undefined, "no combat");
  globalThis.game.combat = { id: "combat9" };
  await rollShock(actor);
  assert.equal(actor.getFlag(FLAGS.scope, FLAGS.shockGrit), "combat9");
  assert.match(chatContents()[1], /shockGrit/);
});

test("Shock Roll: an actor without a Condition uses the fallback percentage; no actor, nothing", async () => {
  const actor = combatActor("Actor.a");
  stubState.rolls.push(33);
  await rollShock(actor);
  assert.ok(targetOf(chatContents()[0]) > 0);
  await rollShock(undefined);
  assert.equal(stubState.chat.length, 1);
});

test("Shock Roll: a status that cannot be applied is logged, the card stays", async () => {
  const actor = combatActor("Actor.a", { condition: { pct: 20 }, failToggle: true });
  stubState.rolls.push(97);
  await rollShock(actor);
  assert.equal(stubState.chat.length, 1);
  assert.equal(warnLog.length, 1);
});

test("Shock Roll: a roll bonus for shock counts and the target is capped", async () => {
  const actor = combatActor("Actor.a", { condition: { pct: 90 } });
  actor.system.rollMods = { shock: 20 };
  stubState.rolls.push(33);
  await rollShock(actor);
  assert.equal(targetOf(chatContents()[0]), 95);
});
