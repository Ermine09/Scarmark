// Using a potion end to end (helpers/potion.mjs usePotion): the pickers, who puts the lines on, the toxicity, the card and the spent dose. Fake actors, tokens, dialogs and GM; the dialogs click the rows queued in `clicks`.
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { FLAGS, QUERIES } from "../module/constants.mjs";

const { DialogV2 } = globalThis.foundry.applications.api;
const clicks = [];
const shown = [];
const warnings = [];

/** A picker dialog: remember its rows, then click the next queued row (null closes it). */
DialogV2.wait = async ({ content, render }) => {
  shown.push([...content.matchAll(/sm-pick-name">([^<]*)</g)].map(m => m[1]));
  let onClick;
  render(null, { element: { querySelector: () => ({ addEventListener: (_, handler) => { onClick = handler; } }) }, close: () => {} });
  const pick = clicks.shift();
  if (pick !== null && pick !== undefined) onClick({ target: { closest: () => ({ dataset: { pick: String(pick) } }) } });
  return null;
};

globalThis.Actor ??= class Actor {};
const collection = (list) => Object.assign(list, { get: (id) => list.find(x => x.id === id), contents: list });

function fakeActor(name, { owned = true } = {}) {
  const actor = Object.create(globalThis.Actor.prototype);
  Object.assign(actor, { documentName: "Actor", type: "character", name, img: "", uuid: `Actor.${name}`, isOwner: owned, statuses: new Set(), system: {}, items: collection([]), effects: collection([]), made: [] });
  actor.testUserPermission = () => owned;
  actor.createEmbeddedDocuments = async (type, data) => { actor.made.push(...data.map(d => d.name)); return data; };
  return actor;
}

const token = (actor, col, row) => ({ actor, name: actor.name, visible: true, w: 100, h: 100, document: { x: col * 100, y: row * 100, hidden: false, texture: { src: "" } } });

const line = (name, target, changes, extra = {}) => ({ _id: name, name, disabled: false, transfer: false, duration: { value: 1800, units: "seconds" }, flags: { [FLAGS.scope]: { [FLAGS.potionTarget]: target, ...extra } }, system: { changes }, description: "" });
const toxicityLine = (value) => ({ _id: "tox", name: "zhoubnost", disabled: false, transfer: false, duration: { value: 10800, units: "seconds" }, flags: { [FLAGS.scope]: { toxicityEffect: true } }, system: { changes: [{ key: "system.mods.skill.Vitality", type: "add", value: -value }] } });

/** A potion of three doses carried by `owner`, with a creature line; with `weapon` a poison with a blade line too (only a poison may coat a blade). */
function fakePotion(owner, { toxicity = 20, weapon = false } = {}) {
  const lines = [toxicityLine(toxicity), line("Nesmrtelník", "creature", [{ key: "system.mods.injury", type: "add", value: -3 }])];
  if (weapon) lines.push(line("nese jed", "weapon", [], { onHit: true, charges: 1 }));
  const effects = lines.map(e => ({ ...e, id: e._id, toObject: () => structuredClone(e) }));
  const potion = { name: "Nesmrtelník", type: "potion", img: "", id: "p1", uuid: `${owner.uuid}.Item.p1`, parent: owner, documentName: "Item", effects: collection(effects), spent: 0, system: { kind: weapon ? "poison" : "potion", toxicity, quantity: 3, carried: true, container: "", personNote: "", targets: { creature: true, weapon, armor: false, wound: false } } };
  potion.update = async (data) => { if ("system.quantity" in data) potion.spent += potion.system.quantity - data["system.quantity"]; };
  potion.delete = async () => { potion.spent += 1; };
  return potion;
}

let mara, gobr, asked;
beforeEach(async () => {
  resetStubState();
  clicks.length = shown.length = warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.time = { worldTime: 1000 };
  globalThis.game.user = { id: "u1", isGM: false, character: null };
  mara = fakeActor("Mara");
  gobr = fakeActor("Gobr", { owned: false });
  globalThis.fromUuid = async (uuid) => [mara, gobr].find(a => a.uuid === uuid) ?? null;
  const { handlePotionApply } = await import("../module/helpers/potion.mjs");
  asked = [];
  globalThis.game.users = { find: () => null, activeGM: { id: "gm", query: async (query, payload) => { asked.push(query); return query === QUERIES.potionResist ? { fights: false } : handlePotionApply(payload); } } };
  globalThis.canvas = { grid: { size: 100 }, tokens: { controlled: [], placeables: [token(mara, 5, 5), token(gobr, 6, 5)] } };
});

const use = async (actor, potion, picks) => {
  clicks.push(...picks);
  const { usePotion } = await import("../module/helpers/potion.mjs");
  await usePotion(actor, potion);
};
const chatText = () => stubState.chat.map(m => m.content).join(" ");

test("drunk by yourself: the line and the toxicity go on you directly, the card asks for the Vitality test, one dose is spent", async () => {
  const potion = fakePotion(mara);
  await use(mara, potion, [0]);
  assert.deepStrictEqual(shown[0], ["Mara", "Gobr"], "yourself first, then who stands near");
  assert.deepStrictEqual(mara.made.sort(), ["Nesmrtelník", "zhoubnost"]);
  assert.deepStrictEqual(asked, [], "no GM asked for your own character");
  assert.strictEqual(stubState.chat.length, 1, "one card");
  assert.match(chatText(), /data-poison='\{"victim":"Actor.Mara"[^']*"potion":true\}'/, "a button for the test against the toxicity");
  assert.strictEqual(potion.spent, 1);
});

test("poured into a creature of somebody else: the GM puts the lines on it", async () => {
  const potion = fakePotion(mara);
  await use(mara, potion, [1]);
  assert.deepStrictEqual(gobr.made.sort(), ["Nesmrtelník", "zhoubnost"]);
  assert.deepStrictEqual(mara.made, []);
  assert.deepStrictEqual(asked, [QUERIES.potionResist, QUERIES.potionApply, QUERIES.potionApply], "its player may fight it, then the GM puts on the lines and the toxicity");
  assert.strictEqual(potion.spent, 1);
});

test("a creature of somebody else with no GM online: nothing is put on and nothing is spent", async () => {
  globalThis.game.users.activeGM = null;
  const potion = fakePotion(mara);
  await use(mara, potion, [1]);
  assert.deepStrictEqual(gobr.made, []);
  assert.strictEqual(stubState.chat.length, 0);
  assert.strictEqual(potion.spent, 0);
  assert.ok(warnings.length > 0, "the user is told");
});

test("closing the picker spends nothing", async () => {
  const potion = fakePotion(mara);
  await use(mara, potion, [null]);
  assert.deepStrictEqual(mara.made, []);
  assert.strictEqual(potion.spent, 0);
});

test("the creature list holds only who stands within reach", async () => {
  globalThis.canvas.tokens.placeables = [token(mara, 5, 5), token(gobr, 9, 9)];
  await use(mara, fakePotion(mara), [null]);
  assert.deepStrictEqual(shown[0], ["Mara"]);
});

test("a blade poison offers only the ready weapons that cut or stab", async () => {
  const impact = (edged, piercing) => ({ blunt: 3, edged, piercing });
  const weapon = (id, name, system = {}) => ({ id, name, img: "", type: "weapon", uuid: `${mara.uuid}.Item.${id}`, parent: mara, effects: collection([]), system: { carried: true, equipped: true, quality: 5, natural: false, container: "", impact: impact(4, -1), ...system } });
  mara.items.push(weapon("w1", "Meč"), weapon("w2", "Kyj", { impact: impact(-1, -1) }), weapon("w3", "Pěst", { natural: true }), weapon("w4", "Dýka v batohu", { equipped: false }));
  await use(mara, fakePotion(mara, { weapon: true }), [1, null]);
  assert.deepStrictEqual(shown[1], ["Meč"]);
});
