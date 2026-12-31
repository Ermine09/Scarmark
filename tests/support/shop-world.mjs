/** A small world for the tests of the shop flows (bargain, barter, open, failures): chat messages that are kept and can be updated, users, a shop and a customer, a currencies pack. Import after the foundry stub; call setupShopWorld() in beforeEach. */
import { resetStubState, stubState } from "./foundry-stub.mjs";
import { actor, good, coins } from "./fake-actors.mjs";

export const SHOP_DATA = { hours: { from: "", to: "" }, sellPercent: 100, buyPercent: 50, typePercents: [], speciesPercents: [], characterPercents: [], sells: {}, buys: { all: true }, services: [], keeper: { greeting: "Hello", haggle: 3 }, barter: false };

/** A chat message that keeps its content and flags; update writes dotted paths like Foundry. `failUpdate` makes update throw, `gate` (a promise) holds the update back and `onUpdate` is told when one starts. */
export class FakeMessage {
  constructor(id, data) {
    this.id = id;
    this.data = structuredClone({ content: "", flags: {}, whisper: [], ...data });
    this.failUpdate = false;
    this.gate = null;
    this.onUpdate = null;
    this.updates = 0;
  }
  get content() { return this.data.content; }
  get whisper() { return this.data.whisper; }
  getFlag(scope, key) { return this.data.flags?.[scope]?.[key]; }
  async update(changes) {
    this.onUpdate?.();
    if (this.gate) await this.gate;
    if (this.failUpdate) throw new Error("update failed");
    this.updates += 1;
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((o, k) => (o[k] ??= {}), this.data)[last] = structuredClone(value);
    }
  }
}

class Users extends Map {
  filter(fn) { return [...this.values()].filter(fn); }
}

export const GM = { id: "gm", isGM: true };
export const PLAYER = { id: "p1", isGM: false };
export const OTHER = { id: "p2", isGM: false };

/** The state of one test: `shop` and `character` (the customer p1 owns it), `messages` (game.messages), `warnings` (ui.notifications.warn calls), `registry` (fromUuid). */
export function setupShopWorld({ shopData = {}, shopItems, characterItems } = {}) {
  resetStubState();
  const world = { messages: new Map(), warnings: [], registry: new Map(), nextId: 0 };
  world.shop = actor("Actor.shop", "shop", shopItems ?? [good("torch", "Torch", 3, 10)], { ...structuredClone(SHOP_DATA), ...shopData });
  world.character = actor("Actor.hero", "character", characterItems ?? [coins("c1", 50), good("knife", "Knife", 2, 20)]);
  world.character.testUserPermission = (user) => user.id === PLAYER.id;
  [world.shop, world.character].forEach(doc => world.registry.set(doc.uuid, doc));
  globalThis.fromUuid = async (uuid) => world.registry.get(uuid) ?? null;
  globalThis.game.packs = { get: () => null };
  globalThis.game.time = { worldTime: 0, components: { year: 1, month: 0, dayOfMonth: 0, dayOfWeek: 0, hour: 12, minute: 0 } };
  globalThis.game.user = GM;
  globalThis.game.users = new Users([[GM.id, GM], [PLAYER.id, PLAYER], [OTHER.id, OTHER]]);
  globalThis.game.messages = world.messages;
  globalThis.ui = { notifications: { info() {}, warn: (text) => world.warnings.push(text), error() {} } };
  globalThis.ChatMessage.create = async (data) => {
    stubState.chat.push(data);
    const message = new FakeMessage(`m${++world.nextId}`, data);
    world.messages.set(message.id, message);
    return message;
  };
  console.warn = () => {};
  console.error = () => {};
  return world;
}

/** The answers of a user to a request: the option the query handler of a GM gets. */
export const asUser = (user) => ({ user });

/** The first chat message of the world (the card a proposal sent). */
export const firstMessage = (world) => [...world.messages.values()][0];

/** Put the marks of the shop ({ hidden, notForSale, infinite, price }) on an item of an actor. */
export function mark(doc, id, marks) {
  const item = doc.items.get(id);
  item.getFlag = (scope, key) => (key === "shop" ? marks : undefined);
  item.data.flags = { scarmark: { shop: marks } };
  return item;
}

/** A currencies pack that has a coin of each value (what giveCoins makes new stacks from). */
export function coinPack(values = [1, 10, 100]) {
  const docs = values.map(value => ({ system: { value, quantity: 1, tags: ["coin"] }, toObject: () => ({ name: `Coin ${value}`, type: "gear", system: { value, quantity: 1, container: "", tags: ["coin"] } }) }));
  globalThis.game.packs = { get: () => ({ index: [], getDocuments: async () => docs }) };
}

/** Hold the Nth call (1 based) of an async method of a document until the returned `release` is called; `reached` resolves when that call starts. */
export function holdCall(target, method, nth = 1) {
  let calls = 0;
  let release;
  let reached;
  const gate = new Promise(resolve => { release = resolve; });
  const arrived = new Promise(resolve => { reached = resolve; });
  const original = target[method].bind(target);
  target[method] = async (...args) => {
    calls += 1;
    if (calls === nth) { reached(); await gate; }
    return original(...args);
  };
  return { release, reached: arrived };
}

/** Make the Nth call (1 based) of an async method of a document throw. */
export function failCall(target, method, nth = 1) {
  let calls = 0;
  const original = target[method].bind(target);
  target[method] = async (...args) => {
    calls += 1;
    if (calls === nth) throw new Error(`${method} failed`);
    return original(...args);
  };
}

/** Let pending promises settle (a click handler that does not return its work). */
export const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise(resolve => setImmediate(resolve)); };
