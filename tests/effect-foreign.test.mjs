// An effect put on a creature the user does not own (helpers/effect-library.mjs applyEffect): an item used on another player's character asks the active GM (query potionApply); an item effect is refused, because the user cannot pick an item of somebody else.
import "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { FLAGS, QUERIES } from "../module/constants.mjs";
import { applyEffect } from "../module/helpers/effect-library.mjs";

const asked = [];
const warnings = [];
beforeEach(() => {
  asked.length = 0;
  warnings.length = 0;
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  globalThis.game.user = { isGM: false };
  globalThis.game.users = { activeGM: { query: async (query, payload) => { asked.push([query, payload]); return true; } } };
});

const stranger = () => ({ documentName: "Actor", uuid: "Actor.Brom", name: "Brom", isOwner: false, items: [], createEmbeddedDocuments: async () => { throw new Error("a player cannot write on somebody else's actor"); } });
const combed = { name: "Combed", changes: [{ key: "system.attributes.app.mod", type: "add", value: "1" }], duration: {}, flags: {} };

test("applyEffect: a creature the user does not own gets the effect from the GM", async () => {
  assert.strictEqual(await applyEffect(stranger(), combed), true);
  assert.deepStrictEqual(asked.map(([query, payload]) => [query, payload.uuid, payload.effects.map(effect => effect.name)]), [[QUERIES.potionApply, "Actor.Brom", ["Combed"]]]);
});

test("applyEffect: no GM online, nothing is applied and the user is told", async () => {
  globalThis.game.users = { activeGM: null };
  assert.strictEqual(await applyEffect(stranger(), combed), false);
  assert.match(warnings.join(" "), /needGM/);
});

test("applyEffect: an item effect on somebody else's creature is refused, nothing is asked", async () => {
  const sharpened = { ...combed, name: "Sharpened", flags: { [FLAGS.scope]: { [FLAGS.effectType]: "weapon" } } };
  assert.strictEqual(await applyEffect(stranger(), sharpened), false);
  assert.deepStrictEqual(asked, []);
  assert.match(warnings.join(" "), /noPermission/);
});
