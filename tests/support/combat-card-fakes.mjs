// In-memory actors, a combat, a card element and the world globals the combat card tests need (chat-wiring, round, forced tests, maneuver answers).
import { stubState } from "./foundry-stub.mjs";

/** A combat actor: records every update, status toggle, flag and embedded update; `statuses` is a live Set. */
export function combatActor(uuid, o = {}) {
  const statuses = new Set(o.statuses ?? []);
  const flags = new Map();
  const calls = { updates: [], toggles: [], effectUpdates: [], embedded: [], unset: [], created: [] };
  const items = Object.assign([...(o.items ?? [])], { get(id) { return this.find(item => item.id === id); } });
  const fatigue = o.fatigue;
  const doc = {
    documentName: "Actor", uuid, id: uuid, name: o.name ?? uuid, type: o.type ?? "npc", isOwner: o.isOwner ?? true,
    statuses, effects: [], appliedEffects: o.appliedEffects ?? [], items, calls, flags,
    system: {
      attributes: { dex: { effective: o.dex ?? 10 }, agl: { effective: o.agl ?? 10 }, str: { effective: o.str ?? 10 } },
      ...(fatigue === undefined ? {} : { resources: { fatigue } }),
      ...(o.condition && { condition: o.condition }),
      ...(o.gender && { gender: o.gender })
    },
    _source: { system: fatigue === undefined ? {} : { resources: { fatigue } } },
    async update(changes) { calls.updates.push(changes); },
    async createEmbeddedDocuments(kind, datas) { calls.created.push({ kind, datas }); return datas.map((data, i) => ({ ...data, id: `new${i}` })); },
    async updateEmbeddedDocuments(kind, updates) { calls.embedded.push({ kind, updates }); },
    async toggleStatusEffect(id, { active }) {
      calls.toggles.push([id, active]);
      if (o.failToggle) throw new Error("toggle failed");
      if (active) statuses.add(id); else statuses.delete(id);
      return { update: async (data) => { calls.effectUpdates.push([id, data]); } };
    },
    getFlag: (scope, key) => flags.get(`${scope}.${key}`),
    async setFlag(scope, key, value) { flags.set(`${scope}.${key}`, value); },
    async unsetFlag(scope, key) { calls.unset.push([scope, key]); flags.delete(`${scope}.${key}`); }
  };
  return doc;
}

/** A combat with these combatants ({ actor, isDefeated }) at a round, with flags. */
export function fakeCombat(round, combatants) {
  const flags = new Map();
  return {
    round, id: "combat1", combatants, flags,
    getFlag: (scope, key) => flags.get(`${scope}.${key}`),
    async setFlag(scope, key, value) { flags.set(`${scope}.${key}`, value); }
  };
}

/** A button of a card: records its listeners; `click()` runs them and waits for what they return. */
export function fakeButton(dataset = {}, closestResult = null) {
  const listeners = [];
  return {
    dataset, disabled: false,
    addEventListener: (type, fn) => { if (type === "click") listeners.push(fn); },
    closest: () => closestResult,
    async click(event = {}) { await Promise.all(listeners.map(fn => fn(event))); }
  };
}

/** A rendered card element: querySelectorAll answers from a selector -> buttons table. */
export const fakeElement = (bySelector) => ({ querySelectorAll: (selector) => bySelector[selector] ?? [] });

/** Run `fn` with globalThis.game.user and globalThis.game.users set (and put back): who is the active GM decides who runs the round hooks and the card buttons. */
export async function withUser({ isGM = true, activeGM = true, id = "u1" } = {}, fn) {
  const saved = { user: globalThis.game.user, users: globalThis.game.users };
  globalThis.game.user = { id, isGM };
  globalThis.game.users = { activeGM: activeGM ? { id } : null };
  try { return await fn(); } finally { Object.assign(globalThis.game, saved); }
}

/** Let the promise chains that nothing returns (a click handler that runs `answer` in the background) finish: waits until `done()` or the turns run out. */
export async function settle(done = () => false) {
  for (let i = 0; i < 50 && !done(); i++) await new Promise(resolve => setTimeout(resolve, 0));
}

/** Script the next modifier / multiplier dialogs of the roll prompts: `answers` are what DialogV2.prompt returns in turn; the returned function puts the real one back. */
export function scriptDialogs(answers) {
  const api = globalThis.foundry.applications.api.DialogV2;
  const saved = api.prompt;
  const asked = [];
  api.prompt = async (config) => { asked.push(config); return answers.length ? answers.shift() : null; };
  return { asked, restore: () => { api.prompt = saved; } };
}

export const chatContents = () => stubState.chat.map(message => message.content);
