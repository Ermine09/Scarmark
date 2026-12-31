// Artifact use: the item used is handed back, so the combat helper can go on to the attack of an artifact weapon (helpers/combat-helper.mjs start).
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { artifactRuneUse } from "../module/helpers/artifact-use.mjs";

const api = globalThis.foundry.applications.api;
const realPrompt = api.DialogV2.prompt;
let realHandlebars;

beforeEach(() => {
  resetStubState();
  realHandlebars = globalThis.foundry.applications.handlebars;
  globalThis.foundry.applications.handlebars = { renderTemplate: async () => "" };
});
afterEach(() => {
  api.DialogV2.prompt = realPrompt;
  globalThis.foundry.applications.handlebars = realHandlebars;
  globalThis.canvas = undefined;
});

/** A character with one ready artifact weapon, controlled on the canvas; `answer` is what the dialog hands back. */
function setUp(answer) {
  const sword = { id: "w1", name: "Moon blade", type: "weapon", system: { carried: true, artifact: { active: true, attuned: true, class: 2 } } };
  const updates = [];
  const actor = { id: "a", uuid: "Actor.a", name: "Mara", isOwner: true, items: Object.assign([sword], { get: id => (id === sword.id ? sword : undefined) }), _source: { system: { resources: { spiritCapacity: 5 } } }, system: { attributes: { spi: { effective: 10 } }, resources: { spiritCapacity: 5 } }, update: async (data) => updates.push(data) };
  globalThis.canvas = { tokens: { controlled: [{ actor }] } };
  api.DialogV2.prompt = async () => answer(sword);
  return { actor, sword, updates };
}

test("using an artifact pays its Class and hands the item back", async () => {
  const { sword, updates } = setUp(item => item.id);
  assert.strictEqual(await artifactRuneUse({ preselect: "w1" }), sword);
  assert.deepStrictEqual(updates, [{ "system.resources.spiritCapacity": 3 }]);
  assert.strictEqual(stubState.chat.length, 1, "the capacity card");
});

test("closing the dialog uses nothing and hands nothing back", async () => {
  const { updates } = setUp(() => null);
  assert.strictEqual(await artifactRuneUse({ preselect: "w1" }), undefined);
  assert.deepStrictEqual(updates, []);
});
