// Immediate effects and "of your choice" (helpers/rewrite.mjs, helpers/effect-picks.mjs): what is written into the stored values, and what the player is asked. Fake actors and a scripted pick dialog.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { rewriteDocument } from "../module/helpers/rewrite.mjs";
import { placeEffect } from "../module/helpers/effect-picks.mjs";

/** An actor that keeps its stored attributes and fatigue and records its updates. */
function fakeActor({ str = 10, fatigue = 0, attributes = ["str"] } = {}) {
  const source = { system: { attributes: Object.fromEntries(attributes.map(key => [key, { base: key === "str" ? str : 5 }])), resources: { fatigue }, skillList: [] } };
  const actor = { documentName: "Actor", name: "Mara", items: [], _source: source, system: { attributes: source.system.attributes }, updates: [], update: async (changes) => { actor.updates.push(changes); } };
  return actor;
}

test("rewriteDocument: a stored attribute and fatigue are rewritten once, a key that is not a stored value is skipped with a warning", async () => {
  const warned = [];
  const before = globalThis.ui.notifications.warn;
  globalThis.ui.notifications.warn = (text) => warned.push(text);
  const fmt = globalThis.game.i18n;
  globalThis.game.i18n = { localize: (key) => key, format: (key) => key, has: () => false };
  try {
    const actor = fakeActor({ str: 10, fatigue: 1 });
    const data = { changes: [{ key: "system.attributes.str.base", mode: 2, value: "5", priority: 0 }, { key: "system.resources.fatigue", mode: 2, value: "2", priority: 0 }, { key: "system.mods.attack", mode: 2, value: "1", priority: 0 }] };
    const written = await rewriteDocument(actor, data);
    assert.strictEqual(written, 2);
    assert.deepStrictEqual(actor.updates, [{ "system.attributes.str.base": 15, "system.resources.fatigue": 3 }]);
    assert.deepStrictEqual(warned, ["SCARMARK.Effect.cannotRewrite"]);
  } finally { globalThis.ui.notifications.warn = before; globalThis.game.i18n = fmt; }
});

test("placeEffect: an effect with no pick goes on the character as it is; an attribute of your choice is replaced by the one picked; a closed dialog puts nothing", async () => {
  const dialog = globalThis.foundry.applications.api.DialogV2;
  const realPrompt = dialog.prompt;
  const fmt = globalThis.game.i18n;
  globalThis.game.i18n = { localize: (key) => key, format: (key) => key, has: () => false };
  try {
    const actor = fakeActor({ attributes: ["str", "agl"] });
    const plain = { name: "Tonic", changes: [{ key: "system.resources.fatigue", mode: 2, value: "1" }] };
    assert.deepStrictEqual(await placeEffect(actor, plain), { document: actor, data: plain });

    const choice = { name: "Boon", changes: [{ key: "system.attributes.@pick.base", mode: 2, value: "2" }] };
    let asked = null;
    dialog.prompt = async (config) => { asked = config.content; return { value: "agl" }; };
    const placed = await placeEffect(actor, choice);
    assert.strictEqual(placed.document, actor);
    assert.strictEqual(placed.data.changes[0].key, "system.attributes.agl.base");
    assert.match(asked, /value="agl"/, "the attributes of the character are offered");

    dialog.prompt = async () => null;
    assert.strictEqual(await placeEffect(actor, choice), null);
  } finally { dialog.prompt = realPrompt; globalThis.game.i18n = fmt; }
});
