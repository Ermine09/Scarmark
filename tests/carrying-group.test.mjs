// Carrying and groups (helpers/carrying.mjs, helpers/group.mjs): who may climb on whom, what a passenger weighs, and releasing a token from its group. Fake tokens and scenes only.
import "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { mayCarry, passengersOf, movedBy, ancestorsOf, ridersOf, getDownStack, setCarry } from "../module/helpers/carrying.mjs";
import { riderBoxes } from "../module/rules/carrying.mjs";
import { releaseToken, dissolveGroup, groupOf, registerGroups } from "../module/helpers/group.mjs";

/** A token with flags of the system and a scene it shares with others. */
function token(id, scene, { flags = {}, actor = null, x = 0, y = 0 } = {}) {
  const doc = { id, parent: scene, actor, x, y, width: 1, height: 1, flags: { scarmark: flags }, getFlag: (scope, key) => doc.flags[scope]?.[key] };
  scene.list.push(doc);
  return doc;
}

/** A scene whose tokens are a list that also answers get and filter like a collection. */
function makeScene() {
  const list = [];
  const scene = { list, grid: { size: 100 }, updates: [], tokens: { get: id => list.find(t => t.id === id), filter: fn => list.filter(fn), [Symbol.iterator]: () => list[Symbol.iterator]() } };
  scene.updateEmbeddedDocuments = async (name, updates) => { scene.updates.push(...updates); };
  return scene;
}

beforeEach(() => {
  globalThis.foundry.data ??= {};
  globalThis.foundry.data.operators ??= {};
  globalThis.foundry.data.operators.ForcedDeletion ??= class ForcedDeletion {};
});

test("mayCarry: two different tokens of one scene may; itself, another scene, a chain may, a loop may not", () => {
  const scene = makeScene();
  const a = token("a", scene);
  const b = token("b", scene);
  const c = token("c", scene);
  assert.strictEqual(mayCarry(a, b), true);
  assert.strictEqual(mayCarry(a, a), false);
  assert.strictEqual(mayCarry(a, null), false);
  assert.strictEqual(mayCarry(a, token("z", makeScene())), false, "another scene");
  b.flags.scarmark.carriedBy = "c";
  assert.strictEqual(mayCarry(a, b), true, "the carrier is itself carried: a chain");
  assert.strictEqual(mayCarry(b, a), false, "the rider is already carried");
  assert.strictEqual(mayCarry(c, a), true, "the rider carries somebody, who comes along");
  a.flags.scarmark.carriedBy = "b";
  assert.strictEqual(mayCarry(c, a), false, "a sits on b, which sits on c: a loop");
  assert.deepStrictEqual(ancestorsOf(a).map(t => t.id), ["b", "c"]);
});

test("movedBy: only a change of x or y moves a token", () => {
  assert.ok(movedBy({ x: 1 }));
  assert.ok(movedBy({ y: 1 }));
  assert.ok(!movedBy({ hidden: true }));
});

test("passengersOf: a passenger weighs its body plus the gear it carries, a bag it left behind counts for nothing", () => {
  const scene = makeScene();
  const items = [
    { id: "bag", type: "container", system: { carried: false, totalWeight: 500 } },
    { id: "in-bag", type: "gear", system: { carried: true, container: "bag", totalWeight: 400 } },
    { id: "sword", type: "weapon", system: { carried: true, totalWeight: 1000 } },
    { id: "rope", type: "gear", system: { carried: true, totalWeight: 500 } }
  ];
  items.get = id => items.find(item => item.id === id);
  const rider = { id: "r", name: "Rider", items, system: { weightOverride: 60 }, prototypeToken: {} };
  const carrier = token("carrier", scene, { actor: { id: "c" } });
  token("rider", scene, { flags: { carriedBy: "carrier", carryMode: "bag" }, actor: rider });
  carrier.actor.token = carrier;
  const [passenger] = passengersOf(carrier.actor, 1000);
  assert.deepStrictEqual([passenger.mode, passenger.kg], ["bag", 61.5], "60 kg body + (1000 + 500) / 1000 kg of carried gear");
});

test("releaseToken: a member of a group of three leaves; the other two stay chained", async () => {
  const scene = makeScene();
  const flags = { groupId: "g1" };
  const a = token("a", scene, { flags: { ...flags, groupLeader: "a" } });
  const b = token("b", scene, { flags: { ...flags, groupLeader: "a" } });
  token("c", scene, { flags: { ...flags, groupLeader: "a" } });
  await releaseToken(b);
  assert.deepStrictEqual(scene.updates.map(update => update._id), ["b", "a", "c"]);
  const own = scene.updates.find(update => update._id === "b");
  assert.ok("flags.scarmark.groupId" in own, "its group flag is deleted");
  const others = scene.updates.filter(update => update._id !== "b");
  assert.ok(others.every(update => !("flags.scarmark.groupId" in update)), "the others keep the group");
  assert.strictEqual(groupOf(a).length, 3, "the fake scene keeps its flags: only the updates were asked for");
});

test("releaseToken: with one other member left the group ends; dissolveGroup unchains everybody", async () => {
  const scene = makeScene();
  const flags = { groupId: "g1", groupLeader: "a" };
  const a = token("a", scene, { flags });
  const b = token("b", scene, { flags });
  await releaseToken(b);
  assert.deepStrictEqual(scene.updates.map(update => [update._id, "flags.scarmark.groupId" in update]), [["b", true], ["a", true]]);
  scene.updates.length = 0;
  await dissolveGroup(a);
  assert.deepStrictEqual(scene.updates.map(update => update._id).sort(), ["a", "b"]);
  assert.ok(scene.updates.every(update => "flags.scarmark.groupId" in update && "flags.scarmark.groupLeader" in update && "flags.scarmark.groupMerged" in update));
});

test("a chain: the one at the bottom carries everybody above, each rider drawn a quarter of the one it sits on", () => {
  const scene = makeScene();
  const actorOf = id => ({ id, items: Object.assign([], { get: () => undefined }), system: { weightOverride: 10 }, prototypeToken: {} });
  const z = token("z", scene, { actor: actorOf("z") });
  z.actor.token = z;
  token("y", scene, { flags: { carriedBy: "z" }, actor: actorOf("y") });
  token("x", scene, { flags: { carriedBy: "y" }, actor: actorOf("x") });
  assert.deepStrictEqual(passengersOf(z.actor, 1000).map(p => p.kg), [10, 10]);
  const boxes = riderBoxes({ x: 0, y: 0, w: 200, h: 200 }, z, ridersOf);
  assert.deepStrictEqual(boxes.map(({ rider, x, y, w }) => [rider.id, x, y, w]), [["y", 100, 0, 100], ["x", 150, 0, 50]]);
});

test("getting down takes the whole stack, in a row beside the bottom; taking one rider off takes only those on it", async () => {
  const scene = makeScene();
  const z = token("z", scene);
  const y = token("y", scene, { flags: { carriedBy: "z" } });
  token("other", scene, { flags: { carriedBy: "z" } });
  const x = token("x", scene, { flags: { carriedBy: "y" } });
  const before = globalThis.game;
  globalThis.game = { ...before, user: { isGM: true }, scenes: { get: () => scene } };
  try {
    await setCarry(y);
    assert.deepStrictEqual(scene.updates.map(u => u._id), ["y", "x"]);
    scene.updates.length = 0;
    await getDownStack(x);
    assert.deepStrictEqual(scene.updates.map(u => [u._id, u.x]), [["y", 100], ["x", 200], ["other", 300]]);
    assert.strictEqual(z.x, 0);
  } finally {
    globalThis.game = before;
  }
});

test("a chained follower is not moved by hand, but goes with its carrier", () => {
  const scene = makeScene();
  const follower = token("follower", scene, { flags: { groupId: "g", groupLeader: "lead" } });
  token("lead", scene, { flags: { groupId: "g", groupLeader: "lead" } });
  const hooks = {};
  const before = { hooks: globalThis.Hooks, game: globalThis.game };
  globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
  globalThis.game = { ...before.game, user: { isGM: true } };
  try {
    registerGroups();
    assert.strictEqual(hooks.preMoveToken(follower, {}, {}), false);
    assert.strictEqual(hooks.preMoveToken(follower, {}, { scarmarkCarry: true }), true);
  } finally {
    globalThis.Hooks = before.hooks;
    globalThis.game = before.game;
  }
});
