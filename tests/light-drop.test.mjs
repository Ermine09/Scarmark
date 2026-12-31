// The light macros (Light Picker, Drop a Torch) and the GM's side of dropping a light (helpers/light-drop.mjs): a burning torch is in the inventory only while it gives the light, and a player, who may not create tokens, can still put one down. The macros are run as they are, against a fake actor and token.
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resetStubState } from "./support/foundry-stub.mjs";
import { ROOT } from "./support/lang-rules.mjs";
import { dropLight } from "../module/helpers/light-drop.mjs";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
// A macro is an async function it calls itself: "return" in front of it makes the test wait for the end of it.
const macro = (name) => new AsyncFunction(readFileSync(join(ROOT, "scripts/macros", `${name}.js`), "utf8").replace(/^\(async/m, "return (async"));

let nextId = 0;
/** A fake actor whose items behave as far as the macros need: update, delete, create. */
function fakeActor(entries) {
  const list = [];
  const make = (data) => {
    const item = { flags: {}, ...data, system: { ...data.system }, id: `i${++nextId}` };
    item.delete = async () => { list.splice(list.indexOf(item), 1); };
    item.update = async (changes) => { item.system.quantity = changes["system.quantity"]; };
    return item;
  };
  list.push(...entries.map(make));
  const items = { find: (fn) => list.find(fn), filter: (fn) => list.filter(fn) };
  return {
    items,
    names: () => list.map(item => `${item.name}x${item.system.quantity ?? 1}`).sort(),
    createEmbeddedDocuments: async (type, data) => { list.push(...data.map(make)); },
    deleteEmbeddedDocuments: async (type, ids) => { for (const id of ids) list.splice(list.findIndex(item => item.id === id), 1); }
  };
}

let said, asked, light, choice;
const fakeToken = (actor) => ({ name: "Hráč", actor, document: { uuid: "Scene.s.Token.t", update: async (changes) => { light = changes.light; } } });
const litEntry = { name: "Pochodeň (hořící)", flags: { world: { smCsOriginal: [{ path: "name", text: "Torch (lit)" }] } }, system: {} };

beforeEach(() => {
  resetStubState();
  said = [];
  asked = [];
  light = undefined;
  globalThis.game.i18n.has = () => true;
  globalThis.ui.notifications = Object.fromEntries(["info", "warn", "error"].map(level => [level, (text) => said.push([level, text])]));
  globalThis.foundry.applications.api.DialogV2 = { wait: async () => choice };
  globalThis.CONFIG.Canvas = { lightAnimations: {} };
  globalThis.game.packs = Object.assign([{ documentName: "Item", getIndex: async () => [{ _id: "lit", ...litEntry }], getDocument: async () => ({ toObject: () => structuredClone(litEntry) }) }], { get: () => undefined });
  globalThis.game.scarmark = { dropLight: async (payload) => { asked.push(payload); return { ok: true, name: "x" }; } };
});

async function pick(actor, action) {
  choice = action;
  globalThis.canvas = { tokens: { controlled: [fakeToken(actor)] } };
  await macro("light-picker")();
}

test("Light Picker: a lit torch comes into the inventory and goes when it is put out", async () => {
  const actor = fakeActor([{ name: "Pochodeň", system: { quantity: 2 } }]);
  await pick(actor, "torch");
  assert.deepStrictEqual(actor.names(), ["Pochodeň (hořící)x1", "Pochodeňx1"]);
  await pick(actor, "torch");
  assert.deepStrictEqual(actor.names(), ["Pochodeň (hořící)x1"], "a second torch replaces the burning one");
  await pick(actor, "extinguish");
  assert.deepStrictEqual(actor.names(), []);
  assert.strictEqual(light.dim, 0);
});

test("Light Picker: taking a candle or a lantern puts the torch out, with Czech and with English items", async () => {
  for (const [kind, extra] of [["candle", [{ name: "Candle", system: { quantity: 1 } }]], ["lantern", [{ name: "Lucerna", system: {} }, { name: "Lamp Oil", system: { quantity: 1 } }]]]) {
    const actor = fakeActor([{ name: "Torch (Lit)", system: {} }, ...extra]);
    await pick(actor, kind);
    assert.ok(!actor.names().some(name => /Torch \(Lit\)|hořící/.test(name)), `${kind}: ${actor.names()}`);
  }
});

async function drop(actor) {
  globalThis.canvas = { tokens: { controlled: [fakeToken(actor)] } };
  await macro("drop-a-torch")();
}

test("Drop a Torch: the burning torch leaves the inventory, the unlit ones stay", async () => {
  const actor = fakeActor([{ name: "Pochodeň", system: { quantity: 3 } }, litEntry]);
  await drop(actor);
  assert.deepStrictEqual(asked, [{ tokenUuid: "Scene.s.Token.t", light: "torch" }]);
  assert.deepStrictEqual(actor.names(), ["Pochodeňx3"]);
  assert.strictEqual(light.dim, 0);
});

test("Drop a Torch: without a burning torch nothing is put on the map, and nothing is lost when no GM answers", async () => {
  await drop(fakeActor([{ name: "Pochodeň", system: { quantity: 1 } }]));
  assert.deepStrictEqual(asked, []);

  const actor = fakeActor([litEntry]);
  globalThis.game.scarmark.dropLight = async () => null;
  await drop(actor);
  assert.deepStrictEqual(actor.names(), ["Pochodeň (hořící)x1"]);
  assert.strictEqual(light, undefined);
});

/** The world of the GM's side: one carrier token and the container actor of the torch. */
function gmWorld(actorName) {
  const created = [];
  const scene = { grid: { size: 100 }, createEmbeddedDocuments: async (type, data) => { created.push(...data); } };
  const carrier = { documentName: "Token", x: 300, y: 500, width: 1, height: 1, parent: scene, actor: { testUserPermission: (user) => user.id === "owner" } };
  globalThis.fromUuid = async () => carrier;
  globalThis.game.actors = [{ name: actorName, type: "container", flags: {}, prototypeToken: { width: 1, height: 1 }, getTokenDocument: async (data) => ({ toObject: () => ({ name: actorName, ...data }) }) }];
  return created;
}

test("the GM's side puts the token where the carrier stands, for the Czech and the English actor", async () => {
  for (const name of ["Odhozená pochodeň", "Dropped Torch"]) {
    const created = gmWorld(name);
    const answer = await dropLight({ tokenUuid: "t", light: "torch" }, { user: { id: "owner" } });
    assert.deepStrictEqual(answer, { ok: true, name });
    assert.deepStrictEqual(created, [{ name, x: 300, y: 500 }]);
  }
});

test("the GM's side refuses somebody else's token, an unknown light and a missing actor", async () => {
  const created = gmWorld("Dropped Torch");
  assert.strictEqual((await dropLight({ tokenUuid: "t", light: "torch" }, { user: { id: "other" } })).reason, "notYours");
  assert.strictEqual((await dropLight({ tokenUuid: "t", light: "bonfire" }, { user: { id: "owner" } })).reason, "failed");
  globalThis.game.packs = [];
  assert.strictEqual((await dropLight({ tokenUuid: "t", light: "candle" }, { user: { id: "owner" } })).reason, "notFound");
  assert.deepStrictEqual(created, []);
});
