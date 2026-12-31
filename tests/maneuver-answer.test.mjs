// The answer of a maneuver card (helpers/maneuvers.mjs wireManeuverCard, the answer flow): who may answer, the roll or giving in, who wins, what a win does, the result card, a stale or broken card, and answering twice.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { wireManeuverCard, attemptCardHtml } from "../module/helpers/maneuvers.mjs";
import { FLAGS } from "../module/constants.mjs";
import { combatActor, scriptDialogs, settle, chatContents } from "./support/combat-card-fakes.mjs";

class FakeHTMLElement {
  constructor(buttons) {
    this.buttons = buttons;
    this.listeners = [];
  }
  addEventListener(type, fn) { if (type === "click") this.listeners.push(fn); }
  querySelectorAll(selector) { return selector === "[data-sm-maneuver]" ? this.buttons : []; }
  /** Click a button of the card and wait for the answer that runs behind the click. */
  async click(button, done) {
    for (const fn of this.listeners) fn({ target: { closest: () => button }, preventDefault() {} });
    await settle(done);
  }
}
const answerButton = (id) => ({ dataset: { smManeuver: id }, disabled: false });

const saved = {};
let errors;
let warnings;
let dialogs;

beforeEach(() => {
  resetStubState();
  saved.HTMLElement = globalThis.HTMLElement;
  saved.document = globalThis.document;
  saved.error = globalThis.ui.notifications.error;
  saved.warn = globalThis.ui.notifications.warn;
  saved.log = console.error;
  globalThis.HTMLElement = FakeHTMLElement;
  globalThis.document = { querySelectorAll: () => [] };
  errors = [];
  warnings = [];
  globalThis.ui.notifications.error = (text) => errors.push(text);
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  console.error = () => {};
  dialogs = null;
});
afterEach(() => {
  globalThis.HTMLElement = saved.HTMLElement;
  if (saved.document === undefined) delete globalThis.document; else globalThis.document = saved.document;
  globalThis.ui.notifications.error = saved.error;
  globalThis.ui.notifications.warn = saved.warn;
  console.error = saved.log;
  dialogs?.restore();
});

/** An actor registered by uuid; `effects` are held like a Foundry collection (filter and has). */
function actorFor(uuid, options = {}) {
  const actor = combatActor(uuid, options);
  actor.effects = Object.assign([], { has(id) { return this.some(effect => effect.id === id); } });
  actor.deleted = [];
  actor.deleteEmbeddedDocuments = async (type, ids) => { actor.deleted.push([type, ids]); ids.forEach(id => actor.effects.splice(actor.effects.findIndex(effect => effect.id === id), 1)); };
  stubState.uuids.set(uuid, actor);
  return actor;
}

const attempt = (level = "ms", name = "Mara") => ({ name, title: "Strength Test", target: 60, roll: 41, level, note: "" });
const message = (flag) => ({ getFlag: (scope, key) => (scope === FLAGS.scope && key === FLAGS.maneuver ? flag : undefined) });
const cardFlag = (maneuver, extra = {}) => ({ maneuver, actorUuid: "Actor.att", targetUuid: "Actor.def", attempt: attempt(), ...extra });

/** Wire a card of a maneuver for `flag` with the buttons of its answers. */
function wired(flag, ids = ["resist", "giveIn"]) {
  const element = new FakeHTMLElement(ids.map(answerButton));
  wireManeuverCard(message(flag), element);
  return element;
}

test("giving in to a Grapple: the target is grappled, the card says who gave in and who won", async () => {
  const attacker = actorFor("Actor.att", { name: "Mara" });
  const target = actorFor("Actor.def", { name: "Orc" });
  const element = wired(cardFlag("grapple"), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => stubState.chat.length);
  assert.equal(stubState.chat.length, 1);
  const card = chatContents()[0];
  assert.match(card, /result-card/);
  assert.match(card, /gaveIn/);
  assert.match(card, /attackerWins/);
  assert.match(card, /statusNow/);
  assert.match(card, /Mara - Strength Test/, "the attacker's kept roll is on the card");
  assert.deepEqual(target.calls.toggles, [["grappled", true]]);
  assert.deepEqual(attacker.calls.toggles, []);
  assert.equal(stubState.chat[0].speaker.actor, "Actor.def");
  assert.deepEqual(stubState.chat[0].rolls, []);
  assert.deepEqual(errors, []);
});

test("a target that has the status already is not given it again", async () => {
  actorFor("Actor.att");
  const target = actorFor("Actor.def", { statuses: ["grappled"] });
  const element = wired(cardFlag("grapple"), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => stubState.chat.length);
  assert.deepEqual(target.calls.toggles, []);
  assert.doesNotMatch(chatContents()[0], /statusNow/);
});

test("a roll that loses to the attacker: both rolls on the card and the attacker wins", async () => {
  actorFor("Actor.att", { name: "Mara" });
  const target = actorFor("Actor.def", { name: "Orc", str: 10 });
  dialogs = scriptDialogs([{ multiplier: 5, modifier: 0 }]);
  stubState.rolls.push(82);
  const push = wired(cardFlag("push", { attempt: attempt("ms") }));
  await push.click(push.buttons[0], () => stubState.chat.length);
  const card = chatContents()[0];
  assert.match(card, /Orc - SCARMARK\.TestTitle/);
  assert.match(card, /Mara - Strength Test/);
  assert.match(card, /Roll: 82/);
  assert.match(card, /attackerWins/);
  assert.equal(stubState.chat[0].rolls.length, 1);
  assert.equal(dialogs.asked.length, 1);
  assert.deepEqual(target.calls.toggles, [], "a Push puts no status on the target");
});

test("a roll that ties the attacker's level is the defender's win: nothing happens to the target", async () => {
  actorFor("Actor.att", { name: "Mara" });
  const target = actorFor("Actor.def", { name: "Orc", str: 10 });
  dialogs = scriptDialogs([{ multiplier: 5, modifier: 0 }]);
  stubState.rolls.push(33);
  const element = wired(cardFlag("push", { attempt: attempt("ms") }));
  await element.click(element.buttons[0], () => stubState.chat.length);
  assert.match(chatContents()[0], /defenderWins/);
  assert.doesNotMatch(chatContents()[0], /attackerWins/);
  assert.deepEqual(target.calls.toggles, []);
});

test("a Push won with a Critical Success rolls the target's Stumble test; a plain win does not", async () => {
  actorFor("Actor.att", { name: "Mara" });
  const target = actorFor("Actor.def", { name: "Orc", agl: 10 });
  stubState.rolls.push(97, 20);
  const critical = wired(cardFlag("push", { attempt: attempt("cs") }));
  await critical.click(critical.buttons[1], () => stubState.chat.length >= 2);
  assert.equal(stubState.chat.length, 2);
  assert.match(chatContents()[0], /result-card/, "the result comes first");
  assert.match(chatContents()[0], /win\.pushed/);
  assert.match(chatContents()[1], /stumbleTest/, "then the Stumble test it causes");
  assert.deepEqual(target.calls.toggles, [["prone", true]]);
  const plain = wired(cardFlag("push", { attempt: attempt("ms") }));
  await plain.click(plain.buttons[1], () => stubState.chat.length >= 3);
  assert.equal(stubState.chat.length, 3, "only the result card");
  assert.equal(stubState.rolls.length, 1);
});

test("breaking free of a Grapple: a win takes the status off the attacker (the one who is held)", async () => {
  const attacker = actorFor("Actor.att", { name: "Mara", statuses: ["grappled"] });
  attacker.effects.push({ id: "fx1", statuses: new Set(["grappled"]) }, { id: "fx2", statuses: new Set(["prone"]) });
  actorFor("Actor.def", { name: "Orc" });
  const element = wired(cardFlag("escape"), ["resist", "giveIn"]);
  await element.click(element.buttons[1], () => stubState.chat.length);
  assert.deepEqual(attacker.deleted, [["ActiveEffect", ["fx1"]]]);
  assert.match(chatContents()[0], /released/);
});

test("a failed escape takes nothing off", async () => {
  const attacker = actorFor("Actor.att", { statuses: ["grappled"] });
  attacker.effects.push({ id: "fx1", statuses: new Set(["grappled"]) });
  actorFor("Actor.def");
  const element = wired(cardFlag("escape", { attempt: attempt("mf") }), ["resist", "giveIn"]);
  await element.click(element.buttons[1], () => stubState.chat.length);
  assert.deepEqual(attacker.deleted, []);
  assert.match(chatContents()[0], /defenderWins/);
});

test("the Opportunity of a Critical Success comes with the card, with the button that starts it", async () => {
  actorFor("Actor.att", { name: "Mara" });
  actorFor("Actor.def", { name: "Orc" });
  const element = wired(cardFlag("push", { attempt: attempt("cs") }), ["resist", "giveIn"]);
  stubState.rolls.push(50);
  await element.click(element.buttons[1], () => stubState.chat.length >= 2);
  assert.match(chatContents()[0], /data-ta="ata"/);
});

test("an older card that kept no attempt: the target's answer alone, the defender wins, no Opportunity", async () => {
  actorFor("Actor.att");
  const target = actorFor("Actor.def");
  const element = wired(cardFlag("grapple", { attempt: undefined }), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => stubState.chat.length);
  assert.match(chatContents()[0], /defenderWins/);
  assert.doesNotMatch(chatContents()[0], /data-ta/);
  assert.deepEqual(target.calls.toggles, []);
});

test("an attacker that is gone: the name kept on the card is used and the win still lands", async () => {
  const target = actorFor("Actor.def", { name: "Orc" });
  const element = wired(cardFlag("grapple", { actorUuid: "Actor.vanished" }), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => stubState.chat.length);
  assert.match(chatContents()[0], /Mara/);
  assert.deepEqual(target.calls.toggles, [["grappled", true]]);
});

test("a user who does not own the target gets the error and nothing is rolled or posted", async () => {
  actorFor("Actor.att");
  actorFor("Actor.def", { name: "Orc", isOwner: false });
  const element = wired(cardFlag("grapple"), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => errors.length);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /notPermitted/);
  assert.equal(stubState.chat.length, 0);
});

test("a card with no saved target, and one whose target is gone, each say so", async () => {
  const noTarget = wired(cardFlag("grapple", { targetUuid: null }), ["dodge", "breakFree", "giveIn"]);
  await noTarget.click(noTarget.buttons[2], () => errors.length);
  assert.match(errors[0], /noTargetSaved/);
  const gone = wired(cardFlag("grapple", { targetUuid: "Actor.nobody" }), ["dodge", "breakFree", "giveIn"]);
  await gone.click(gone.buttons[2], () => errors.length >= 2);
  assert.match(errors[1], /targetGone/);
  stubState.uuids.set("Item.x", { documentName: "Item", isOwner: true });
  const wrongKind = wired(cardFlag("grapple", { targetUuid: "Item.x" }), ["dodge", "breakFree", "giveIn"]);
  await wrongKind.click(wrongKind.buttons[2], () => errors.length >= 3);
  assert.match(errors[2], /targetGone/);
  assert.equal(stubState.chat.length, 0);
});

test("a button the maneuver has no answer for (a card from before the answers had ids) warns and leaves the buttons alone", async () => {
  actorFor("Actor.def");
  const element = wired(cardFlag("grapple"), ["0", "giveIn"]);
  await element.click(element.buttons[0], () => warnings.length);
  assert.deepEqual(warnings, ["SCARMARK.Maneuver.buttonGone"]);
  assert.deepEqual(element.buttons.map(button => button.disabled), [false, false]);
  assert.equal(stubState.chat.length, 0);
});

test("a click outside the answer buttons does nothing", async () => {
  actorFor("Actor.def");
  const element = wired(cardFlag("grapple"));
  await element.click(null, () => false);
  assert.equal(stubState.chat.length, 0);
  assert.deepEqual(errors.concat(warnings), []);
});

test("picking an answer switches every button of the card off on this client", async () => {
  actorFor("Actor.att");
  actorFor("Actor.def");
  const element = wired(cardFlag("grapple"), ["dodge", "breakFree", "giveIn"]);
  await element.click(element.buttons[2], () => stubState.chat.length);
  assert.deepEqual(element.buttons.map(button => button.disabled), [true, true, true]);
});

test("a card is wired once however often it is rendered, and one without the maneuver flag is not wired", () => {
  const element = new FakeHTMLElement([answerButton("giveIn")]);
  wireManeuverCard(message(cardFlag("grapple")), element);
  wireManeuverCard(message(cardFlag("grapple")), element);
  assert.equal(element.listeners.length, 1);
  const plain = new FakeHTMLElement([]);
  wireManeuverCard(message(undefined), plain);
  wireManeuverCard(message(cardFlag("grapple")), {});
  assert.equal(plain.listeners.length, 0);
});

test("the card of the old world macro (flags.world.smManeuver) is still answered", async () => {
  actorFor("Actor.att");
  const target = actorFor("Actor.def");
  const old = { getFlag: (scope, key) => (scope === "world" && key === "smManeuver" ? cardFlag("grapple") : undefined) };
  const element = new FakeHTMLElement(["giveIn"].map(answerButton));
  wireManeuverCard(old, element);
  await element.click(element.buttons[0], () => stubState.chat.length);
  assert.deepEqual(target.calls.toggles, [["grappled", true]]);
});

test("a maneuver the system no longer has: the click is reported, not thrown", async () => {
  actorFor("Actor.def");
  const element = wired(cardFlag("vanished"), ["giveIn"]);
  await element.click(element.buttons[0], () => warnings.length || errors.length);
  assert.deepEqual(warnings, ["SCARMARK.Maneuver.buttonGone"]);
  assert.equal(stubState.chat.length, 0);
});

test("closing the roll dialog posts nothing and leaves the card answerable", async () => {
  actorFor("Actor.att");
  actorFor("Actor.def", { str: 10 });
  dialogs = scriptDialogs([null]);
  const element = wired(cardFlag("push"), ["resist", "giveIn"]);
  await element.click(element.buttons[0], () => dialogs.asked.length);
  await settle();
  assert.equal(stubState.chat.length, 0);
  assert.deepEqual(element.buttons.map(button => button.disabled), [false, false]);
});

test("a maneuver card can be answered only once", { todo: "maneuvers.mjs answer: nothing is stored on the message once answered; the buttons are switched off only on the element that was clicked, so a re-render, a second client or a reload answers the same card again and posts a second result (and puts the status on again)" }, async () => {
  actorFor("Actor.att");
  const target = actorFor("Actor.def");
  const flag = cardFlag("grapple");
  const first = wired(flag, ["dodge", "breakFree", "giveIn"]);
  await first.click(first.buttons[2], () => stubState.chat.length);
  const rendered = wired(flag, ["dodge", "breakFree", "giveIn"]);
  await rendered.click(rendered.buttons[2], () => stubState.chat.length >= 2);
  await settle();
  assert.equal(stubState.chat.length, 1, "one result card");
  assert.equal(target.calls.toggles.length, 1);
});

test("the attempt card HTML keeps the answer buttons the flag later looks up by id", () => {
  const html = attemptCardHtml("Mara attempted to Push Orc", attempt(), '<button type="button" data-sm-maneuver="giveIn">x</button>');
  assert.ok(html.includes('data-sm-maneuver="giveIn"'));
});
