// Auto-cleanup of pile/placeable actors (module/foundry/drop-hooks.mjs): deleted when empty, and what a token leaving the map does to each kind. Fake documents only; the Hooks.on registration itself needs Foundry and is not tried here.
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { pileStart } from "../module/helpers/piles.mjs";
import { isDropActor, deleteIfEmpty, onEmbeddedDeleted, onTokenDeleted } from "../module/foundry/drop-hooks.mjs";

const registry = new Map();
let scene;

beforeEach(() => {
  resetStubState();
  scene = { tokens: [] };
  scene.deleteEmbeddedDocuments = async (kind, ids) => { for (const id of ids) scene.tokens.splice(scene.tokens.findIndex(token => token.id === id), 1); };
  globalThis.game.scenes = [scene];
  globalThis.game.user = { id: "gm", isGM: true };
  globalThis.game.users = { activeGM: { id: "gm" } };
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
  registry.clear();
});

/** A pile or placeable actor: id, which flag it carries, items/effects/actions counts, and whether it has a token on the fake scene. */
function actor({ id = "a1", flag = "pile", items = [], effects = [], actions = [], trap = null, withToken = true } = {}) {
  const flags = { scarmark: { [flag]: true, ...(trap ? { trap } : {}) } };
  const deleted = { value: false };
  const doc = {
    id, documentName: "Actor", flags, deleted,
    items: { contents: items },
    effects: { contents: effects },
    system: { actions },
    getFlag: (scopeKey, key) => flags[scopeKey]?.[key],
    unsetFlag: async (scopeKey, key) => { delete flags[scopeKey][key]; },
    delete: async () => { deleted.value = true; }
  };
  if (withToken) scene.tokens.push({ id: `${id}-token`, actorId: id, actor: doc });
  return doc;
}

test("isDropActor: a pile; nothing else, including an actor with no flag", () => {
  assert.ok(isDropActor(actor({ flag: "pile" })));
  assert.ok(!isDropActor(actor({ flag: "placeable" })), "the markers of the old traps are gone");
  assert.ok(!isDropActor({ documentName: "Actor", flags: {}, getFlag: () => undefined }));
  assert.ok(!isDropActor(null));
});

test("deleteIfEmpty: a pile with nothing left (no items, actions or effects) is deleted, its token with it; one with any of the three stays", () => {
  const empty = actor({ id: "empty", flag: "pile" });
  return (async () => {
    await deleteIfEmpty(empty);
    assert.ok(empty.deleted.value);
    assert.strictEqual(scene.tokens.length, 0);

    const withItem = actor({ id: "a2", flag: "pile", items: [{ id: "i1" }] });
    await deleteIfEmpty(withItem);
    assert.ok(!withItem.deleted.value);

    const withEffect = actor({ id: "a3", flag: "pile", effects: [{ id: "e1" }] });
    await deleteIfEmpty(withEffect);
    assert.ok(!withEffect.deleted.value);
  })();
});

test("deleteIfEmpty: an actor that is not a pile is left alone", async () => {
  const plain = actor({ id: "p2", flag: "none" });
  await deleteIfEmpty(plain);
  assert.ok(!plain.deleted.value);
});

test("onTokenDeleted: a pile loses its last token on the map and is deleted outright", async () => {
  const pile = actor({ id: "pile1", flag: "pile" });
  const [token] = scene.tokens;
  scene.tokens.length = 0; // the token is already gone from the scene by the time the hook runs
  await onTokenDeleted(token);
  assert.ok(pile.deleted.value);
});

test("onTokenDeleted: a pile that still has another token elsewhere stays; one that is not a drop actor at all is ignored", async () => {
  const pile = actor({ id: "pl2", flag: "pile" });
  const [token] = scene.tokens;
  scene.tokens.push({ id: "pl2-token-2", actorId: "pl2", actor: pile }); // still has a second token
  scene.tokens.splice(scene.tokens.indexOf(token), 1);
  await onTokenDeleted(token);
  assert.ok(!pile.deleted.value);

  const plain = { id: "plain1", actor: { documentName: "Actor", flags: {}, getFlag: () => undefined } };
  await onTokenDeleted(plain); // must not throw
});

test("onEmbeddedDeleted and onTokenDeleted do nothing when this client is not the active GM", async () => {
  globalThis.game.users.activeGM = { id: "someone-else" };
  const empty = actor({ id: "a4", flag: "pile" });
  onEmbeddedDeleted(empty);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(!empty.deleted.value, "a GM elsewhere handles it, not this client");

  const [token] = scene.tokens;
  scene.tokens.length = 0;
  await onTokenDeleted(token);
  assert.ok(!empty.deleted.value);
});

test("removing a pile (an empty one found by pileStart) deletes its actor once: the token-deleted hook that fires on the way leaves it to the removal", async () => {
  const pile = actor({ id: "pile2", flag: "pile" });
  pile.type = "container";
  pile.uuid = "Scene.s.Token.t";
  const [token] = scene.tokens;
  token.documentName = "Token";
  token.actor = pile;
  token.uuid = pile.uuid;
  registry.set(pile.uuid, token);
  let deletes = 0;
  const realDelete = pile.delete;
  pile.delete = async () => { deletes += 1; await realDelete(); };
  const hooked = [];
  scene.deleteEmbeddedDocuments = async (kind, ids) => {
    for (const id of ids) scene.tokens.splice(scene.tokens.findIndex(entry => entry.id === id), 1);
    hooked.push(onTokenDeleted(token)); // Foundry fires deleteToken while the delete runs
  };
  const answer = await pileStart({ tokenUuid: pile.uuid });
  await Promise.all(hooked);
  assert.deepStrictEqual(answer, { ok: false, reason: "gone" });
  assert.strictEqual(deletes, 1);
});
