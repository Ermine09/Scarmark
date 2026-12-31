// The buttons of a combat chat card (combat/chat-wiring.mjs wireCombatCard): who may click, one resolution at a time, failures reported, the roll buttons that roll.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { wireCombatCard } from "../module/helpers/combat/chat-wiring.mjs";
import { CARD_BUTTONS } from "../module/helpers/combat/card-buttons.mjs";
import { combatActor, fakeButton, fakeElement, withUser, scriptDialogs, chatContents } from "./support/combat-card-fakes.mjs";

const saved = {};
let warnings;
let errors;
let dialogs;

beforeEach(() => {
  resetStubState();
  saved.notifications = { ...globalThis.ui.notifications };
  saved.errorLog = console.error;
  warnings = [];
  errors = [];
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.ui.notifications.error = (text) => errors.push(text);
  console.error = () => {};
  dialogs = null;
});
afterEach(() => {
  Object.assign(globalThis.ui.notifications, saved.notifications);
  console.error = saved.errorLog;
  dialogs?.restore();
});

/** A payload button as the card writes it: the JSON sits in the dataset key of the attribute CARD_BUTTONS names. */
const payloadButton = (kind, payload) => fakeButton({ [CARD_BUTTONS[kind]]: JSON.stringify(payload) });

/** Wire a card that holds `buttons` ({ selector: [button] }). */
const wired = (buttons) => wireCombatCard({}, fakeElement(buttons));

/** The selector the wiring uses for the buttons of a kind. */
const selectorOf = (kind) => `button[data-${CARD_BUTTONS[kind]}]`;

test("stun button: the owner rolls the Stun Test, the card is posted and a failure stuns", async () => {
  const victim = combatActor("Actor.v", { name: "Brom" });
  stubState.uuids.set(victim.uuid, victim);
  stubState.rolls.push(82);
  dialogs = scriptDialogs([0]);
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.equal(chatContents().length, 1);
  assert.match(chatContents()[0], /outcome-mf/);
  assert.deepEqual(victim.calls.toggles, [["stun", true]]);
  assert.deepEqual(errors, []);
});

test("stun button: somebody who does not own the victim gets a warning and no roll", async () => {
  const victim = combatActor("Actor.v", { isOwner: false });
  stubState.uuids.set(victim.uuid, victim);
  stubState.rolls.push(80);
  dialogs = scriptDialogs([0]);
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.deepEqual(warnings, ["SCARMARK.CombatAuto.notYours"]);
  assert.equal(stubState.chat.length, 0);
  assert.equal(stubState.rolls.length, 1, "no die was rolled");
  assert.equal(dialogs.asked.length, 0);
  assert.equal(button.disabled, false, "the button stays usable for the one who may");
});

test("stun button: a GM may roll for an actor he does not own", async () => {
  const victim = combatActor("Actor.v", { isOwner: false });
  stubState.uuids.set(victim.uuid, victim);
  stubState.rolls.push(10);
  dialogs = scriptDialogs([0]);
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: true }, () => button.click());
  assert.equal(chatContents().length, 1);
  assert.deepEqual(warnings, []);
});

test("a card button whose actor is gone says it is not the user's and does nothing", async () => {
  const button = payloadButton("stun", { victim: "Actor.gone" });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.deepEqual(warnings, ["SCARMARK.CombatAuto.notYours"]);
  assert.equal(stubState.chat.length, 0);
});

test("a double click runs the resolution once: the button is off while it runs", async () => {
  const victim = combatActor("Actor.v");
  stubState.uuids.set(victim.uuid, victim);
  stubState.rolls.push(10, 10);
  let release;
  dialogs = scriptDialogs([]);
  globalThis.foundry.applications.api.DialogV2.prompt = () => new Promise(resolve => { release = () => resolve(0); });
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: true }, async () => {
    const first = button.click();
    assert.equal(button.disabled, true);
    await button.click();
    release();
    await first;
  });
  assert.equal(stubState.chat.length, 1, "one card, not two");
  assert.equal(stubState.rolls.length, 1);
});

test("a resolution that throws is reported in a toast and the button comes back", async () => {
  const victim = combatActor("Actor.v");
  stubState.uuids.set(victim.uuid, victim);
  dialogs = scriptDialogs([]);
  globalThis.foundry.applications.api.DialogV2.prompt = async () => { throw new Error("dialog broke"); };
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: true }, () => button.click());
  assert.deepEqual(errors, ["dialog broke"]);
  assert.equal(button.disabled, false);
});

test("a cancelled modifier dialog rolls nothing and leaves the stun button usable", async () => {
  const victim = combatActor("Actor.v");
  stubState.uuids.set(victim.uuid, victim);
  dialogs = scriptDialogs([null]);
  const button = payloadButton("stun", { victim: victim.uuid });
  wired({ [selectorOf("stun")]: [button] });
  await withUser({ isGM: true }, () => button.click());
  assert.equal(stubState.chat.length, 0);
  assert.equal(button.disabled, false);
});

test("fumble/stumble button: a failed Stumble puts the victim prone, a passed Fumble drops nothing", async () => {
  const victim = combatActor("Actor.v", { agl: 6, dex: 12 });
  stubState.uuids.set(victim.uuid, victim);
  stubState.rolls.push(97, 22);
  const stumble = payloadButton("fumbleStumble", { victim: victim.uuid, kind: "stumble" });
  const fumble = payloadButton("fumbleStumble", { victim: victim.uuid, kind: "fumble" });
  wired({ [selectorOf("fumbleStumble")]: [stumble, fumble] });
  await withUser({ isGM: true }, async () => { await stumble.click(); await fumble.click(); });
  assert.deepEqual(victim.calls.toggles, [["prone", true]]);
  assert.match(chatContents()[0], /level\.mf.*stumbleFell/);
  assert.match(chatContents()[1], /level\.ms.*fumbleHeld/);
});

test("shock button: the owner of the actor named in the payload rolls the Shock Roll", async () => {
  const actor = combatActor("Actor.a", { condition: { pct: 20, value: 5 } });
  stubState.uuids.set(actor.uuid, actor);
  stubState.rolls.push(100);
  const button = payloadButton("shock", { actor: actor.uuid });
  wired({ [selectorOf("shock")]: [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.equal(chatContents().length, 1);
  assert.match(chatContents()[0], /level\.cf.*shockUnconscious/);
  assert.deepEqual(actor.calls.toggles, [["unconscious", true]]);
});

test("the Stun, Fumble/Stumble and Shock buttons are not rolled twice: after a roll the button stays off", async () => {
  const victim = combatActor("Actor.v", { condition: { pct: 20, value: 5 } });
  stubState.uuids.set(victim.uuid, victim);
  const buttons = {
    stun: payloadButton("stun", { victim: victim.uuid }),
    fumbleStumble: payloadButton("fumbleStumble", { victim: victim.uuid, kind: "fumble" }),
    shock: payloadButton("shock", { actor: victim.uuid })
  };
  wired(Object.fromEntries(Object.entries(buttons).map(([kind, button]) => [selectorOf(kind), [button]])));
  dialogs = scriptDialogs([0]);
  await withUser({ isGM: true }, async () => {
    for (const button of Object.values(buttons)) {
      stubState.rolls.push(52);
      await button.click();
    }
  });
  assert.equal(stubState.chat.length, 3, "each roll was made");
  for (const [kind, button] of Object.entries(buttons)) assert.equal(button.disabled, true, `${kind} stays off after its roll`);
});

test("add wound button: the injury is put on the struck target and a Condition 0 NPC is taken out", async () => {
  const target = combatActor("Actor.t", { name: "Orc", condition: { value: 0, pct: 0 } });
  stubState.uuids.set(target.uuid, target);
  const button = payloadButton("addWound", { target: target.uuid, name: "Cut", woundLevel: 3, heavyBleeding: true, notes: "n" });
  wired({ [selectorOf("addWound")]: [button] });
  await withUser({ isGM: true }, () => button.click());
  assert.equal(target.calls.created.length, 1);
  const [data] = target.calls.created[0].datas;
  assert.equal(data.type, "injury");
  assert.equal(data.system.woundLevel, 3);
  assert.equal(data.system.heavyBleeding, true);
  assert.deepEqual(target.calls.toggles, [["dead", true]], "an NPC at Condition 0 is dead");
  assert.equal(chatContents().length, 1);
});

test("add wound button: a wound that leaves Condition at 25 % or less asks for a Shock Roll, with a button that rolls it", async () => {
  const target = combatActor("Actor.t", { condition: { value: 5, pct: 20 } });
  stubState.uuids.set(target.uuid, target);
  const button = payloadButton("addWound", { target: target.uuid, name: "Cut", woundLevel: 1, heavyBleeding: false, notes: "" });
  wired({ [selectorOf("addWound")]: [button] });
  await withUser({ isGM: true }, () => button.click());
  assert.match(chatContents()[0], /data-shock=/);
  assert.ok(chatContents()[0].includes("Actor.t"));
});

test("the Add Wound button cannot add the same wound twice", async () => {
  const target = combatActor("Actor.t", { condition: { value: 50, pct: 80 } });
  stubState.uuids.set(target.uuid, target);
  const button = payloadButton("addWound", { target: target.uuid, name: "Cut", woundLevel: 1, heavyBleeding: false, notes: "" });
  wired({ [selectorOf("addWound")]: [button] });
  await withUser({ isGM: true }, async () => { await button.click(); await button.click(); });
  assert.equal(target.calls.created.length, 1);
});

/** The attack card around a defense button, with the declared attack on it. */
const attackCard = (target) => ({ dataset: { combat: JSON.stringify({ target: target.uuid, mode: "melee" }) } });

test("defense button: only the target's controller may pick a defense", async () => {
  const target = combatActor("Actor.t", { isOwner: false });
  stubState.uuids.set(target.uuid, target);
  const button = fakeButton({ defense: "dodge" }, attackCard(target));
  dialogs = scriptDialogs([{ modifier: 0 }]);
  wired({ ".attack-card button[data-defense]": [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.deepEqual(warnings, ["SCARMARK.CombatAuto.notYours"]);
  assert.equal(dialogs.asked.length, 0, "no defense dialog was opened");
  assert.equal(stubState.chat.length, 0);
});

test("defense button: closing the defense dialog resolves nothing and keeps the button", async () => {
  const target = combatActor("Actor.t");
  stubState.uuids.set(target.uuid, target);
  const button = fakeButton({ defense: "dodge" }, attackCard(target));
  dialogs = scriptDialogs([null]);
  wired({ ".attack-card button[data-defense]": [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.equal(dialogs.asked.length, 1);
  assert.equal(stubState.chat.length, 0);
  assert.equal(button.disabled, false);
});

test("defense button: a defense the target's status refuses (Dodge while grappled) warns and opens no dialog", async () => {
  const target = combatActor("Actor.t", { statuses: ["grappled"] });
  stubState.uuids.set(target.uuid, target);
  const button = fakeButton({ defense: "dodge" }, attackCard(target));
  dialogs = scriptDialogs([{ modifier: 0 }]);
  wired({ ".attack-card button[data-defense]": [button] });
  await withUser({ isGM: false }, () => button.click());
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /defenseRefused/);
  assert.equal(dialogs.asked.length, 0);
});

test("a card with none of the buttons wires nothing and throws nothing", () => {
  assert.doesNotThrow(() => wireCombatCard({}, fakeElement({})));
});
