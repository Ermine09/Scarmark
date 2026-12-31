// What a trap does when a token meets it (helpers/trap-trigger.mjs handleTrapEvent): the spot roll, the avoid roll, the actions of each moment, what a trap does after it caught somebody, who it ignores. Real dice (scripted totals), real action runner, fake documents.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { ACTION_TRIGGER_GOES_OFF } from "../module/config/index.mjs";
import { buildRollMods, migrateTrapSettings } from "../module/rules/index.mjs";
import { handleTrapEvent, tryDisarm, inspectTrap } from "../module/helpers/trap-trigger.mjs";

const TOKEN_UUID = "Scene.s1.Token.trapToken";

/** A character who sets the trap off: Perception 10 and Agility 10, so the tests are 60 (x6) at tier 0. */
const character = (extra = {}) => ({ documentName: "Actor", id: "mara", uuid: "Actor.mara", name: "Mara", type: "character", hasPlayerOwner: true, appliedEffects: [], items: [], statuses: new Set(), isOwner: true, testUserPermission: () => true, getFlag: () => undefined, system: { attributes: { per: { effective: 10 }, agl: { effective: 10 }, dex: { effective: 10 } }, rollMods: buildRollMods() }, ...extra });

const message = (text, when = ACTION_TRIGGER_GOES_OFF) => ({ id: `m-${text}`, kind: "message", when, message: text, disabled: false, on: "", name: text });

/** A trap actor on the map with one behavior `r1`; `update` applies what the GM side writes. */
function trapWith({ row = {}, system = {} } = {}) {
  const { actions: rowActions = [message("Ouch")], ...rowRest } = row;
  const trap = {
    documentName: "Actor", type: "trap", id: "trap1", uuid: "Actor.trap1", name: "Pit", img: "", isOwner: true, effects: [], getFlag: () => undefined,
    updates: [],
    system: { tier: 0, disarmTier: 0, spotTier: 0, avoidModifier: 0, disarmModifier: 0, after: "stays", knownBy: [], behaviors: migrateTrapSettings({ behaviors: { r1: { when: "crossed", who: "everyone", pause: false, notice: { test: "", difficulty: 0 }, ...rowRest, actions: [...rowActions, message("You see it.", "noticed"), message("You dodge.", "avoided")] } } }).behaviors, ...system },
    toObject() { return { name: this.name, system: { source: {} } }; },
    async update(changes) {
      this.updates.push(changes);
      for (const [path, value] of Object.entries(changes)) {
        const keys = path.split(".").slice(1);
        const last = keys.pop();
        keys.reduce((o, k) => o[k], this.system)[last] = value;
      }
    }
  };
  const token = { documentName: "Token", uuid: TOKEN_UUID, actor: trap, parent: { id: "s1", tokens: [] }, delete: async () => { token.deleted = true; }, getFlag: () => undefined };
  stubState.uuids.set(TOKEN_UUID, token);
  globalThis.fromUuid = async uuid => stubState.uuids.get(uuid) ?? null;
  const behavior = { documentName: "RegionBehavior", parent: { getFlag: (scope, key) => (key === "trapToken" ? TOKEN_UUID : undefined) }, system: { row: "r1" } };
  return { trap, token, behavior };
}

/** The event of a token of `actor` that moves into the region. */
const stepIn = (actor, name = "tokenMoveIn") => ({ name, user: { isSelf: true }, data: { token: { id: "t9", actor, getFlag: () => undefined } } });

const chat = () => stubState.chat.map(message => message.content).join("\n");

beforeEach(() => {
  resetStubState();
  globalThis.game.user = { id: "u1", isGM: true, character: null };
  globalThis.game.users = { activeGM: { id: "u1" }, get: () => null };
  globalThis.game.i18n = { localize: key => key, format: (key, data = {}) => `${key} ${Object.values(data).join(" ")}` };
  globalThis.Hooks = { on() {}, once() {}, callAll: () => true };
  globalThis.foundry.utils.deepClone = structuredClone;
  globalThis.fromUuidSync = uuid => stubState.uuids.get(uuid) ?? null;
});

// Rolls are 1d100 against 60 (6 x 10): 47 passes and 93 misses, neither critical (a critical is a multiple of 5 here).
const PASS = 47;
const MISS = 93;

/** Let the GM side of "the character noticed the trap" find the user, so what the character knows can be read afterwards. */
const learnable = () => {
  globalThis.game.users = { activeGM: { id: "u1" }, get: id => (id === "u1" ? globalThis.game.user : null) };
  const who = character();
  stubState.uuids.set(who.uuid, who);
  return who;
};

// The flow (docs/TRAPS.md "The flow"): the spot roll first. A critical success avoids the trap; a success only notices it and the second roll follows; a miss catches the character (they see the trap), a critical miss catches them badly (they do not). Rolls here are scripted: PASS is a success, MISS a miss, 35 a critical success, 95 a critical failure.
test("a trap the character does not spot catches them at once, with no second roll, and they see it from then on", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith();
  stubState.rolls.push(MISS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Ouch/);
  assert.doesNotMatch(chat(), /You see it|You dodge/);
  assert.strictEqual(stubState.rolls.length, 0, "one roll, not two");
  assert.deepStrictEqual(trap.system.knownBy, ["Actor.mara"]);
});

test("a wound and an effect of a trap name the trap as their source, not the one it caught", async () => {
  const made = [];
  const who = learnable();
  who.effects = [];
  who.createEmbeddedDocuments = async (type, data) => { made.push(...data); return data.map(entry => ({ ...entry, id: "x", system: entry.system ?? {} })); };
  stubState.uuids.set("Effect.held", { name: "Held", toObject: () => ({ name: "Held", flags: {}, system: { changes: [] } }) });
  const hurt = { id: "i1", kind: "injury", when: "spotMf", injuryName: "Cut", woundLevel: 1, injuryNotes: "Pit", disabled: false, on: "" };
  const held = { id: "e1", kind: "effect", when: "spotMf", effect: "Effect.held", disabled: false, on: "" };
  const { behavior } = trapWith({ row: { actions: [hurt, held] } });
  stubState.rolls.push(MISS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.strictEqual(made.find(entry => entry.type === "injury").system.notes, "SCARMARK.InjuryNote.causedBy Pit");
  assert.strictEqual(made.find(entry => entry.name === "Held").flags.scarmark.trapSource, "Pit");
});

test("the card goes roll by roll: each test, then what it says, its wound and its effect", async () => {
  const who = learnable();
  who.effects = [];
  who.createEmbeddedDocuments = async (type, data) => data.map(entry => ({ ...entry, id: "x", system: entry.system ?? {} }));
  stubState.uuids.set("Effect.held", { name: "Held", toObject: () => ({ name: "Held", flags: {}, system: { changes: [] } }) });
  const at = (slot, fields) => ({ id: `${slot}-${fields.kind}`, when: slot, disabled: false, on: "", ...fields });
  const actions = [
    at("spotMs", { kind: "message", message: "SpotWords" }),
    at("avoidMf", { kind: "effect", effect: "Effect.held" }),
    at("avoidMf", { kind: "injury", injuryName: "Cut", woundLevel: 1 }),
    at("avoidMf", { kind: "message", message: "AvoidWords" })
  ];
  const { behavior } = trapWith({ row: { actions } });
  stubState.rolls.push(PASS, MISS);
  await handleTrapEvent(behavior, stepIn(who));
  const card = stubState.chat.find(entry => /TrapActor\.setOff/.test(entry.content)).content;
  const order = [/TrapActor\.setOff/, /test-block/, /SpotWords/, /test-block/, /AvoidWords/, /resultInjured/, /Held/];
  let from = 0;
  for (const pattern of order) {
    const found = card.slice(from).search(pattern);
    assert.ok(found >= 0, `${pattern} comes in its place`);
    from += found + 1;
  }
});

test("a critical miss of the spot roll catches the character badly, and they do not see the trap", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { actions: [message("Ouch"), { ...message("Badly"), when: "caughtCrit" }] } });
  stubState.rolls.push(95);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Ouch/);
  assert.match(chat(), /Badly/);
  assert.deepStrictEqual(trap.system.knownBy, [], "still unseen");
});

test("a success of the spot roll only notices the trap: its message, then the second roll decides; any success gets past it and they know the trap", async () => {
  const who = learnable();
  const passed = trapWith();
  stubState.rolls.push(PASS, PASS);
  await handleTrapEvent(passed.behavior, stepIn(who));
  assert.match(chat(), /You see it/);
  assert.match(chat(), /You dodge/);
  assert.doesNotMatch(chat(), /Ouch/);
  assert.deepStrictEqual(passed.trap.system.knownBy, ["Actor.mara"]);
  stubState.chat.length = 0;
  const missed = trapWith();
  stubState.rolls.push(PASS, MISS);
  await handleTrapEvent(missed.behavior, stepIn(who));
  assert.match(chat(), /Ouch/, "noticed, but not got past: caught");
  assert.deepStrictEqual(missed.trap.system.knownBy, ["Actor.mara"], "and they see it");
});

test("a critical miss of the second roll catches the character badly, and they do not see the trap", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { actions: [message("Ouch"), { ...message("Badly"), when: "caughtCrit" }] } });
  stubState.rolls.push(PASS, 95);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Badly/);
  assert.deepStrictEqual(trap.system.knownBy, []);
});

test("a critical success of the spot roll sees the trap in time: nothing happens, no second roll, and they know the trap", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { actions: [message("Ouch"), { ...message("Spotted"), when: "spottedCrit" }] } });
  stubState.rolls.push(35);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /You see it/);
  assert.match(chat(), /Spotted/);
  assert.doesNotMatch(chat(), /Ouch/);
  assert.strictEqual(stubState.rolls.length, 0);
  assert.deepStrictEqual(trap.system.knownBy, ["Actor.mara"]);
});

test("a character who knows the trap walks through it: no roll, no card", async () => {
  const { behavior } = trapWith({ system: { knownBy: ["Actor.mara"] } });
  await handleTrapEvent(behavior, stepIn(character()));
  assert.strictEqual(stubState.chat.length, 0);
  assert.strictEqual(stubState.rolls.length, 0);
});

test("a behavior for others does nothing", async () => {
  const { behavior } = trapWith({ row: { who: "npcs" } });
  await handleTrapEvent(behavior, stepIn(character()));
  assert.strictEqual(stubState.chat.length, 0);
});

test("a trap that caught somebody catches the next one too, and one that was avoided stays as it was", async () => {
  const { behavior, token } = trapWith();
  stubState.rolls.push(PASS, PASS);
  await handleTrapEvent(behavior, stepIn(character()));
  stubState.rolls.push(MISS);
  await handleTrapEvent(behavior, stepIn(character()));
  assert.strictEqual(token.deleted, undefined, "a trap that stays is still there");
  stubState.rolls.push(MISS);
  await handleTrapEvent(behavior, stepIn(character()));
  assert.strictEqual(stubState.chat.filter(card => /Ouch/.test(card.content)).length, 2, "caught twice");
});

test("what the trap does after it caught somebody: it stays, or it is spent and gone from the map", async () => {
  const spent = trapWith({ system: { after: "spent" } });
  stubState.rolls.push(MISS);
  await handleTrapEvent(spent.behavior, stepIn(character()));
  assert.strictEqual(spent.token.deleted, true);
  const stays = trapWith({ system: { after: "stays" } });
  stubState.rolls.push(MISS);
  await handleTrapEvent(stays.behavior, stepIn(character()));
  assert.strictEqual(stays.token.deleted, undefined);
  const seen = trapWith({ system: { after: "spent" } });
  stubState.rolls.push(35);
  await handleTrapEvent(seen.behavior, stepIn(character()));
  assert.strictEqual(seen.token.deleted, undefined, "seen in time: nobody was caught, it is not spent");
});

test("a trap token in the region of another trap does not set it off (a swinging log must not ring the bell wire)", async () => {
  const { behavior } = trapWith();
  const { trap: other } = trapWith();
  other.uuid = "Actor.trap2";
  stubState.rolls.push(MISS, MISS);
  await handleTrapEvent(behavior, stepIn(other));
  assert.equal(chat(), "", "nothing was posted");
});

test("only the single events of the row's `when` count: a trap that goes off on crossing ignores the end of a move", async () => {
  const { behavior } = trapWith();
  await handleTrapEvent(behavior, stepIn(character(), "tokenMoveOut"));
  assert.strictEqual(stubState.chat.length, 0);
});

// ---- movement: a trap that holds or hobbles the one it catches puts an effect on them (the library effects "vězí v pasti", "střepy v noze")
const MOVE_EFFECT_UUID = "Compendium.scarmark.character-effects.ActiveEffect.shards";
const effectAction = (when = ACTION_TRIGGER_GOES_OFF) => ({ id: "e1", kind: "effect", when, effect: MOVE_EFFECT_UUID, disabled: false, on: "", name: "Effect" });

/** A character that records the effects put on it. */
const withEffects = () => {
  const put = [];
  return { put, actor: character({ createEmbeddedDocuments: async (type, data) => { put.push(...data.map(entry => ({ type, ...entry }))); return data; } }) };
};

test("a trap whose action is an effect puts it on the one it caught (a foot injury, Move 0), and on nobody who got past it", async () => {
  const caught = trapWith({ row: { actions: [effectAction()] } });
  globalThis.fromUuid = async uuid => (uuid === MOVE_EFFECT_UUID ? { name: "Shards in the foot", toObject: () => ({ name: "Shards in the foot", changes: [{ key: "system.mods.move", mode: 2, value: "-3" }], flags: {} }) } : stubState.uuids.get(uuid) ?? null);
  const hurt = withEffects();
  stubState.rolls.push(MISS);
  await handleTrapEvent(caught.behavior, stepIn(hurt.actor));
  assert.strictEqual(hurt.put.length, 1, "the effect is on the character");
  assert.strictEqual(hurt.put[0].name, "Shards in the foot");
  assert.strictEqual(hurt.put[0].changes[0].key, "system.mods.move");
  const lucky = withEffects();
  stubState.rolls.push(PASS, PASS);
  await handleTrapEvent(caught.behavior, stepIn(lucky.actor));
  assert.strictEqual(lucky.put.length, 0, "one who got past it is not hurt");
  const noticing = withEffects();
  stubState.rolls.push(35);
  await handleTrapEvent(caught.behavior, stepIn(noticing.actor));
  assert.strictEqual(noticing.put.length, 0, "one who saw it in time is not hurt");
});

test("a critical miss runs the actions of the 'caught critically' trigger as well, and a critical success of the second roll those of 'avoided critically'", async () => {
  const row = { actions: [message("Plain"), { ...message("Badly"), when: "caughtCrit" }, { ...message("Nimbly"), when: "avoidedCrit" }] };
  const hurt = trapWith({ row });
  stubState.rolls.push(95);
  await handleTrapEvent(hurt.behavior, stepIn(character()));
  assert.match(chat(), /Plain/);
  assert.match(chat(), /Badly/, "95 is a critical failure");
  assert.doesNotMatch(chat(), /Nimbly/);
  stubState.chat.length = 0;
  const nimble = trapWith({ row });
  stubState.rolls.push(PASS, 50);
  await handleTrapEvent(nimble.behavior, stepIn(character()));
  assert.match(chat(), /Nimbly/, "50 is a critical success");
  assert.doesNotMatch(chat(), /Plain|Badly/);
});

// ---- disarming (a player double-clicks the trap token), and the trap going off when it goes wrong
/** What a trap actor looks like to `takeTrap`: its data, as the item it was made from. */
const trapData = () => ({ name: "Bear trap", img: "", system: { kind: "trap", shape: "circle", size: 1, tier: 2, behaviors: {}, source: { name: "Bear trap", type: "gear", system: { isTrap: true, trap: {}, quantity: 1, parts: [{ id: "p1", name: "Spring", quantity: 1 }] } } } });

/** A disarm attempt by `who` on a trap of `tier`: the harness answers "yes" to the question and hands the picked-up goods to `who`. */
function disarmSetup({ tier = 2, row = {}, placedBy = null, system = {} } = {}) {
  const { trap, token, behavior } = trapWith({ row, system: { tier, disarmTier: tier, ...system } });
  trap.toObject = () => trapData();
  if (placedBy) trap.getFlag = (scope, key) => (key === "placedBy" ? placedBy : undefined);
  const got = [];
  const who = character({ createEmbeddedDocuments: async (type, data) => { got.push(...data); return data.map(entry => ({ name: entry.name })); } });
  globalThis.foundry.applications.api.DialogV2 = { confirm: async () => true };
  globalThis.canvas = { tokens: { controlled: [{ actor: who }] } };
  globalThis.game.users = Object.assign(new Map([["u1", globalThis.game.user]]), { activeGM: { id: "u1" } });
  stubState.uuids.set(who.uuid, who);
  globalThis.fromUuid = async uuid => stubState.uuids.get(uuid) ?? null;
  return { trap, token, behavior, who, got, placeable: { actor: trap, document: token } };
}

test("the one who set the trap disarms it with no roll, and the trap goes into their inventory", async () => {
  const { token, got, placeable } = disarmSetup({ placedBy: "u1" });
  await tryDisarm(placeable);
  assert.strictEqual(stubState.rolls.length, 0);
  assert.strictEqual(got.length, 1, "the trap came back as a gear item");
  assert.strictEqual(got[0].name, "Bear trap");
  assert.strictEqual(token.deleted, true, "and its token is gone");
});

test("anybody else rolls the disarm test against the tier: a success gives the parts, a critical success the parts and how to make the trap", async () => {
  const plain = disarmSetup({ tier: 2 });
  stubState.rolls.push(37);
  await tryDisarm(plain.placeable);
  assert.strictEqual(plain.token.deleted, true);
  assert.deepStrictEqual(plain.got.map(item => item.name), ["Spring"], "the parts it was made of, not the trap");
  const perfect = disarmSetup({ tier: 2, row: { actions: [{ ...message("Clean"), when: "disarmedCrit" }] } });
  stubState.rolls.push(35);
  await tryDisarm(perfect.placeable);
  assert.strictEqual(perfect.token.deleted, true);
  assert.match(chat(), /Clean/, "a perfect disarm does the actions of 'disarmed critically'");
  assert.deepStrictEqual(perfect.got.map(item => item.type ?? "gear"), ["gear", "formula"], "the parts and the blueprint, not the trap itself");
  const blueprint = perfect.got.find(item => item.type === "formula");
  assert.deepStrictEqual(blueprint.system.ingredients.map(row => row.item), ["Spring"], "its ingredients are the parts");
  assert.strictEqual(blueprint.system.result.name, "Bear trap", "it makes the trap");
  assert.strictEqual(blueprint.system.resultData.system.isTrap, true);
});

test("the disarm test is the one the trap names (Dexterity when it names none)", async () => {
  const named = disarmSetup({ tier: 2, system: { disarmTest: "attribute:per" } });
  stubState.rolls.push(37);
  await tryDisarm(named.placeable);
  assert.match(stubState.chat.map(message => message.content).join(""), /Attribute\.per/);
});

test("a failed disarm hurts the character at once (no second roll), and the trap stays; a critical failure hurts badly", async () => {
  const failed = disarmSetup({ tier: 2 });
  stubState.rolls.push(MISS);
  await tryDisarm(failed.placeable);
  assert.strictEqual(failed.token.deleted, undefined, "the token stays");
  assert.match(chat(), /Ouch/, "hurt");
  assert.strictEqual(stubState.rolls.length, 0);
  stubState.chat.length = 0;
  const worse = disarmSetup({ tier: 2, row: { actions: [message("Ouch"), { ...message("Badly"), when: "caughtCrit" }] } });
  stubState.rolls.push(95);
  await tryDisarm(worse.placeable);
  assert.match(chat(), /Ouch/);
  assert.match(chat(), /Badly/);
});

test("a trap with no behavior is picked up with no roll", async () => {
  const empty = disarmSetup({ tier: 4 });
  empty.trap.system.behaviors = {};
  await tryDisarm(empty.placeable);
  assert.strictEqual(stubState.rolls.length, 0);
  assert.strictEqual(empty.token.deleted, true);
});

// ---- a rigged container: opening it sets its behaviors off on the character who opened it, once
function riggedChest({ after = "stays", row = {}, tier = 0 } = {}) {
  const calls = [];
  const chest = { documentName: "Actor", type: "container", uuid: "Actor.chest", name: "Chest", img: "", id: "chest", isOwner: false, effects: [], getFlag: () => undefined, system: { isTrap: true, trap: { tier, disarmTier: tier, spotTier: 0, avoidModifier: 0, after, behaviors: migrateTrapSettings({ behaviors: { r1: { when: "inspected", who: "everyone", pause: false, notice: { test: "", difficulty: 0 }, actions: [message("Needle")], ...row } } }).behaviors } } };
  const flags = {};
  const who = character({ getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } });
  globalThis.game.user = { id: "u2", isGM: false, character: who };
  globalThis.game.users = { activeGM: { id: "u1" }, get: () => null };
  return { chest, who, calls };
}

/** The dialog answers "go" or "disarm" to a question about a rigged item. */
const choose = (way) => { globalThis.foundry.applications.api.DialogV2 = { wait: async () => way, confirm: async () => true }; };

test("opening a rigged chest: the one who opens it rolls the spot roll, a miss catches them once, and they see the chest is rigged", async () => {
  choose("go");
  const { chest, who } = riggedChest();
  stubState.rolls.push(MISS);
  await inspectTrap(chest);
  assert.match(chat(), /Needle/);
  assert.match(chat(), /opens/);
  assert.deepStrictEqual(who.getFlag("scarmark", "knownTraps"), ["Actor.chest"]);
  const cards = stubState.chat.length;
  await inspectTrap(chest);
  assert.strictEqual(stubState.chat.length, cards, "they know it now: asked, and 'open it' does not catch them again");
});

test("a critical miss when opening a rigged chest does not show them the trap", async () => {
  choose("go");
  const { chest, who } = riggedChest();
  stubState.rolls.push(95);
  await inspectTrap(chest);
  assert.match(chat(), /Needle/);
  assert.strictEqual(who.getFlag("scarmark", "knownTraps"), undefined);
  stubState.chat.length = 0;
  await inspectTrap(chest);
  assert.strictEqual(stubState.chat.length, 0, "gone through once, and they do not know it: nothing more");
});

test("a rigged chest that is noticed asks what to do: 'open it' goes on to the second roll, 'disarm it' to the disarm roll", async () => {
  choose("go");
  const opened = riggedChest();
  stubState.rolls.push(PASS, PASS);
  await inspectTrap(opened.chest);
  assert.doesNotMatch(chat(), /Needle/, "noticed and got past it");
  assert.deepStrictEqual(opened.who.getFlag("scarmark", "knownTraps"), ["Actor.chest"]);
  stubState.chat.length = 0;
  choose("disarm");
  const disarmed = riggedChest({ tier: 2 });
  stubState.rolls.push(PASS, MISS);
  await inspectTrap(disarmed.chest);
  assert.match(chat(), /Needle/, "the disarm roll missed: hurt");
  assert.match(chat(), /disarmFailed/);
});

test("a rigged chest that is seen in time catches nobody, and the GM opening it for editing is left alone", async () => {
  choose("go");
  const seen = riggedChest();
  stubState.rolls.push(35);
  await inspectTrap(seen.chest);
  assert.doesNotMatch(chat(), /Needle/);
  stubState.chat.length = 0;
  const gm = riggedChest();
  globalThis.game.user = { id: "u1", isGM: true, character: gm.who };
  await inspectTrap(gm.chest);
  assert.strictEqual(stubState.chat.length, 0);
  assert.strictEqual(stubState.rolls.length, 0);
});

// ---- a rigged item on the map: taken, or disarmed
/** The cards that say what the trap did (not the roll card of the disarm attempt). */
const trapCards = (pattern) => stubState.chat.filter(message => pattern.test(message.content)).length;

test("a failed disarm is one card: what the character did and the trap going off together, not two", async () => {
  const failed = disarmSetup({ tier: 2 });
  stubState.rolls.push(MISS);
  await tryDisarm(failed.placeable);
  assert.strictEqual(trapCards(/disarmFailed/), 1);
  assert.match(stubState.chat.find(message => /disarmFailed/.test(message.content)).content, /Ouch/);
  assert.doesNotMatch(chat(), /TrapActor\.setOff/, "the card does not say it twice");
  stubState.chat.length = 0;
  const bungled = disarmSetup({ tier: 2 });
  stubState.rolls.push(95);
  await tryDisarm(bungled.placeable);
  assert.strictEqual(trapCards(/disarmSprung/), 1);
  assert.doesNotMatch(chat(), /TrapActor\.setOff/);
});


/** A rigged item on the map, taken by a character who answers the question with `way` ("go" or "disarm"); `known` makes the character one who knows the trap. */
function riggedSetup({ way = "go", row = {}, system = {}, known = false } = {}) {
  const setup = disarmSetup({ tier: 2, row: { when: "pickedUp", ...row } });
  setup.trap.system.kind = "rigged";
  Object.assign(setup.trap.system, system);
  if (known) setup.trap.system.knownBy = ["Actor.mara"];
  choose(way);
  return setup;
}

test("taking a rigged item nobody knows is rigged: the spot roll, a miss hurts them, and they have the item", async () => {
  const taken = riggedSetup();
  stubState.rolls.push(MISS);
  await tryDisarm(taken.placeable);
  assert.match(chat(), /Ouch/);
  assert.match(chat(), /TrapActor\.takes/);
  assert.strictEqual(taken.token.deleted, true);
  assert.strictEqual(taken.got.length, 1, "they have the item");
  assert.strictEqual(taken.got[0].system.isTrap, true, "with its trap still on it, a trap that stays armed");
});

test("a rigged item whose trap the spot roll shows: asked, 'take it' goes on to the second roll (Dexterity), 'disarm it' to the disarm roll", async () => {
  const taken = riggedSetup({ way: "go" });
  stubState.rolls.push(PASS, 37);
  await tryDisarm(taken.placeable);
  assert.match(chat(), /You see it/);
  assert.match(chat(), /Attribute\.dex/, "Dexterity, not Agility, for a rigged item");
  assert.doesNotMatch(chat(), /Ouch/);
  assert.strictEqual(taken.got.length, 1);
  stubState.chat.length = 0;
  const disarmed = riggedSetup({ way: "disarm" });
  stubState.rolls.push(PASS, 37);
  await tryDisarm(disarmed.placeable);
  assert.doesNotMatch(chat(), /Ouch/);
  assert.strictEqual(disarmed.got[0].system.isTrap, false, "a disarmed rigged item comes without its trap");
});

test("one who knows a rigged item is rigged is asked at once, with no spot roll; 'take it' still has them get past it", async () => {
  const careful = riggedSetup({ known: true });
  stubState.rolls.push(MISS);
  await tryDisarm(careful.placeable);
  assert.match(chat(), /Ouch/, "they knew, but their hands slipped");
  assert.strictEqual(stubState.rolls.length, 0, "one roll, the second one");
  stubState.chat.length = 0;
  const lucky = riggedSetup({ known: true });
  stubState.rolls.push(37);
  await tryDisarm(lucky.placeable);
  assert.doesNotMatch(chat(), /Ouch/);
  assert.strictEqual(lucky.got.length, 1);
});

test("a rigged item that went off and does not stay armed comes without its trap", async () => {
  const spent = riggedSetup({ system: { after: "spent" } });
  stubState.rolls.push(MISS);
  await tryDisarm(spent.placeable);
  assert.strictEqual(spent.got[0].system.isTrap, false, "the trap went off and is used up");
});

test("taking a rigged item sets off only what waits for it to be picked up; the one who set it takes it safely", async () => {
  const opened = riggedSetup({ row: { when: "inspected" } });
  await tryDisarm(opened.placeable);
  assert.strictEqual(stubState.rolls.length, 0, "no roll: an 'is inspected' behavior does not go off when taken");
  assert.strictEqual(opened.got.length, 1);
  const own = riggedSetup();
  own.trap.getFlag = (scope, key) => (key === "placedBy" ? "u1" : undefined);
  await tryDisarm(own.placeable);
  assert.doesNotMatch(chat(), /Ouch/);
  assert.strictEqual(stubState.rolls.length, 0);
});

test("a rigged item is visible to every player, a true trap only to those who know it", async () => {
  const { userSeesTrap } = await import("../module/helpers/trap-knowledge.mjs");
  globalThis.fromUuidSync = () => null;
  const player = { id: "u2", isGM: false };
  assert.strictEqual(userSeesTrap({ system: { kind: "rigged", knownBy: [] } }, player), true);
  assert.strictEqual(userSeesTrap({ system: { kind: "trap", knownBy: [] } }, player), false);
});

test("closing the question about a rigged item leaves it where it is: nothing taken, the trap still on it", async () => {
  const closed = riggedSetup({ way: null });
  stubState.rolls.push(PASS);
  await tryDisarm(closed.placeable);
  assert.strictEqual(closed.got.length, 0, "not taken");
  assert.strictEqual(closed.token.deleted, undefined);
});

// The twelve results (docs/TRAPS.md "The results"): each roll has four results with a route of its own, a message and any actions.
test("a result can end the flow: a success of the spot roll set to 'nothing else happens' has no second roll", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { actions: [{ ...message("Seen it"), when: "spotMs" }], results: { spotMs: { then: "end", learn: true } } } });
  stubState.rolls.push(PASS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Seen it/);
  assert.strictEqual(stubState.rolls.length, 0);
  assert.deepStrictEqual(trap.system.knownBy, ["Actor.mara"]);
});

test("a miss of the spot roll set to 'nothing else happens' catches nobody, and a result that does not learn leaves the trap unknown", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { actions: [{ ...message("Missed it"), when: "spotMf" }, { ...message("Ouch"), when: "avoidMf" }], results: { spotMf: { then: "end", learn: false } } } });
  stubState.rolls.push(MISS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Missed it/);
  assert.doesNotMatch(chat(), /Ouch/, "the actions of 'caught' did not run");
  assert.deepStrictEqual(trap.system.knownBy, []);
});

test("a result of the second roll sends on to the disarm roll, and its own results follow", async () => {
  const who = learnable();
  const { behavior } = trapWith({ system: { disarmTier: 1 }, row: { actions: [{ ...message("Defused"), when: "disarmCs" }, { ...message("Failed"), when: "disarmMf" }], results: { spotMs: { then: "disarm", learn: true } } } });
  stubState.rolls.push(PASS, MISS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.match(chat(), /Failed/);
  assert.doesNotMatch(chat(), /Defused/);
  assert.strictEqual(stubState.rolls.length, 0, "the spot roll, then the disarm roll, and no avoid roll between");
});

test("after the trap caught somebody it can stay unarmed: it does nothing until the GM arms it again", async () => {
  const unarmed = trapWith({ system: { after: "unarmed" } });
  stubState.rolls.push(MISS);
  await handleTrapEvent(unarmed.behavior, stepIn(character()));
  assert.strictEqual(unarmed.token.deleted, undefined, "the trap stays on the map");
  assert.strictEqual(unarmed.trap.system.unarmed, true);
  stubState.chat.length = 0;
  stubState.rolls.push(MISS);
  await handleTrapEvent(unarmed.behavior, stepIn(character()));
  assert.strictEqual(chat(), "", "an unarmed trap goes off for nobody");
});

// ---- results with a route of their own, on every way into the flow
test("a result that learns the trap and leads on teaches it, whatever the next roll comes to", async () => {
  const who = learnable();
  const { behavior, trap } = trapWith({ row: { results: { spotMs: { then: "avoid", learn: true } } } });
  stubState.rolls.push(PASS, 95);
  await handleTrapEvent(behavior, stepIn(who));
  assert.deepStrictEqual(trap.system.knownBy, ["Actor.mara"], "the critical miss of the avoid roll does not take it back");
});

test("a result that leads to disarming at disarm tier 0 makes no disarm roll: the trap comes back whole, and a card says so", async () => {
  const { behavior, token, who, got } = disarmSetup({ tier: 0, row: { results: { spotMs: { then: "disarm", learn: true } } } });
  stubState.rolls.push(PASS);
  await handleTrapEvent(behavior, stepIn(who));
  assert.strictEqual(token.deleted, true);
  assert.deepStrictEqual(got.map(item => item.name), ["Bear trap"]);
  assert.match(chat(), /TrapActor\.disarmed /);
});

test("a rigged chest disarmed on the way (a result that leads to disarming) loses its trap", async () => {
  choose("go");
  const { chest, who, calls } = riggedChest({ tier: 1, row: { results: { spotMs: { then: "disarm", learn: true } } } });
  globalThis.game.users.activeGM.query = async (query, payload) => { calls.push(payload); };
  stubState.rolls.push(PASS, 37);
  await inspectTrap(chest);
  assert.deepStrictEqual(calls.map(call => [call.uuid, call.unarm]), [["Actor.chest", false]], "the GM is asked to take the trap off");
  assert.match(chat(), /TrapActor\.defused/);
  assert.ok(who.getFlag("scarmark", "inspectedTraps").includes("Actor.chest"));
});

test("a rigged item disarmed on the way is taken without its trap, once", async () => {
  const taken = riggedSetup({ row: { results: { spotMs: { then: "disarm", learn: true } } } });
  stubState.rolls.push(PASS, 37);
  await tryDisarm(taken.placeable);
  assert.strictEqual(taken.got.length, 1);
  assert.strictEqual(taken.got[0].system.isTrap, false);
});

test("closing the question about a rigged chest is no way past it: opening it later still has the avoid roll", async () => {
  const { chest } = riggedChest();
  choose(null);
  stubState.rolls.push(PASS);
  await inspectTrap(chest);
  assert.doesNotMatch(chat(), /Needle/);
  choose("go");
  stubState.rolls.push(MISS);
  await inspectTrap(chest);
  assert.match(chat(), /Needle/);
  assert.strictEqual(stubState.rolls.length, 0);
});

test("a rigged item that caught the one who took it and stays unarmed is unarmed in their inventory", async () => {
  const taken = riggedSetup({ system: { after: "unarmed" } });
  taken.trap.toObject = () => ({ ...trapData(), system: { ...trapData().system, kind: "rigged", unarmed: taken.trap.system.unarmed } });
  stubState.rolls.push(MISS);
  await tryDisarm(taken.placeable);
  assert.deepStrictEqual([taken.got[0].system.isTrap, taken.got[0].system.trap.unarmed], [true, true]);
});
