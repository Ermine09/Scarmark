// Dropped items on the map: the pure rules and the GM's side (drop, list, take) against fake actors and a fake scene. The window and the drop hook are not run here (they need Foundry).
import { resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { DROP_ITEM_TYPES, PILE_BAG_IMG } from "../module/config/index.mjs";
import { isDroppable, pileLook } from "../module/rules/index.mjs";
import { isEmptyDropActor } from "../module/rules/index.mjs";
import { regionConfigOf, regionCenter, regionSystemOf } from "../module/rules/index.mjs";
import { dropItem, pileStart, containerTake, leaveParts } from "../module/helpers/piles.mjs";
import { runTaken } from "../module/helpers/taken.mjs";
import { chestTake } from "../module/helpers/chests.mjs";
import { ACTION_DEFAULTS } from "../module/config/index.mjs";
import { stubState } from "./support/foundry-stub.mjs";

// ---- the rules
test("isDroppable: what a character carries, not skills or injuries", () => {
  assert.deepStrictEqual(["gear", "weapon", "missile", "armor", "container", "skill", "injury", "spell"].map(type => isDroppable({ type }, DROP_ITEM_TYPES)), [true, true, true, true, true, false, false, false]);
});

test("pileLook: one thing shows as itself, several as the bag, nothing as null", () => {
  const bag = { name: "Dropped items", img: PILE_BAG_IMG };
  assert.strictEqual(pileLook([], bag), null);
  assert.deepStrictEqual(pileLook([{ name: "Rope", img: "rope.png" }], bag), { name: "Rope", img: "rope.png" });
  assert.deepStrictEqual(pileLook([{ name: "Rope", img: "" }], bag), { name: "Rope", img: PILE_BAG_IMG }, "no picture of its own: the bag");
  assert.deepStrictEqual(pileLook([{ name: "Rope", img: "r.png" }, { name: "Axe", img: "a.png" }], bag), bag);
});

// ---- the GM's side
// The stub localizes to the key itself.
const BAG = "SCARMARK.Pile.name";
const registry = new Map();
const regions = [];
const scene = { id: "s1", grid: { size: 100 }, levels: null, tokens: [] };
let counter;
const users = { u1: { id: "u1" }, u2: { id: "u2" } };

beforeEach(() => {
  resetStubState();
  registry.clear();
  regions.length = 0;
  scene.tokens.length = 0;
  counter = 0;
  globalThis.game.users = new Map(Object.entries(users));
  globalThis.game.scenes = Object.assign([scene], { get: (id) => (id === "s1" ? scene : undefined) });
  globalThis.game.folders = [];
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 } };
  globalThis.foundry.documents = { Folder: { implementation: { create: async (data) => { const folder = { id: "f1", ...data }; globalThis.game.folders.push(folder); return folder; } } } };
  globalThis.foundry.utils.randomID = () => `r${++counter}`;
  globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;
  globalThis.Actor = { implementation: { create: async (data) => makeActor(`pile${++counter}`, data) } };
  scene.tokens.find = Array.prototype.find;
  scene.createEmbeddedDocuments = async (kind, list) => kind === "Region" ? list.map(data => {
    const region = { documentName: "Region", uuid: `Scene.s1.Region.r${++counter}`, data, delete: async () => { regions.splice(regions.indexOf(region), 1); } };
    regions.push(region);
    registry.set(region.uuid, region);
    return region;
  }) : list.map(data => {
    const token = { documentName: "Token", id: `t${++counter}`, uuid: `Scene.s1.Token.t${counter}`, name: data.name, x: data.x, y: data.y, actorId: data.actorId, get actor() { return registry.get(`Actor.${this.actorId}`); }, texture: { src: data.texture?.src } };
    scene.tokens.push(token);
    registry.set(token.uuid, token);
    return token;
  });
  scene.updateEmbeddedDocuments = async (kind, list) => list.forEach(change => { const token = scene.tokens.find(entry => entry.id === change._id); token.name = change.name; token.texture.src = change["texture.src"]; });
  scene.deleteEmbeddedDocuments = async (kind, ids) => { for (const id of ids) scene.tokens.splice(scene.tokens.findIndex(entry => entry.id === id), 1); };
  console.warn = () => {};
});

const LEVELS = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };

/** An actor with items; `owners` are the user ids that own it. Created from data (a pile) or by hand (a character). */
function makeActor(id, { name = id, type = "character", img = "", items = [], owners = [], flags = {}, prototypeToken = {}, ownership, system = {} } = {}) {
  const store = new Map();
  const doc = {
    documentName: "Actor", id, uuid: `Actor.${id}`, name, img, type, isOwner: true, flags, prototypeToken, ownership, system, isToken: false,
    items: Object.defineProperties(store, { contents: { get: () => [...store.values()] }, map: { value: (fn) => [...store.values()].map(fn) } }),
    // As Foundry: an owner passes every level, anybody else what the default ownership grants (a pile is made OBSERVER for all).
    testUserPermission: (user, level = "OWNER") => owners.includes(user.id) || (ownership?.default ?? 0) >= LEVELS[level],
    getFlag: (scope, key) => doc.flags[scope]?.[key],
    update: async (changes) => {
      Object.assign(doc, { name: changes.name ?? doc.name, img: changes.img ?? doc.img });
      if (changes["system.actions"]) doc.system = { ...doc.system, actions: changes["system.actions"] };
    },
    setFlag: async (scope, key, value) => { (doc.flags[scope] ??= {})[key] = value; },
    get _source() { return { system: doc.system }; },
    delete: async () => { registry.delete(doc.uuid); },
    getTokenDocument: async (data) => ({ toObject: () => ({ ...data, name: doc.prototypeToken.name, actorId: id, texture: { src: doc.img } }) }),
    createEmbeddedDocuments: async (kind, data) => data.map(entry => addItem(doc, { ...entry, _id: entry._id ?? entry.id ?? `n${++counter}` })),
    deleteEmbeddedDocuments: async (kind, ids) => ids.forEach(item => store.delete(item))
  };
  items.forEach(item => addItem(doc, item));
  registry.set(doc.uuid, doc);
  return doc;
}
function addItem(actor, data) {
  const id = data._id ?? data.id;
  const item = { documentName: "Item", id, _id: id, uuid: `${actor.uuid}.Item.${id}`, parent: actor, name: data.name, type: data.type, img: data.img ?? "", system: data.system ?? {}, toObject: () => structuredClone({ _id: id, name: data.name, type: data.type, img: data.img ?? "", system: data.system ?? {} }) };
  actor.items.set(id, item);
  registry.set(item.uuid, item);
  return item;
}
const hero = (extra) => makeActor("mara", { owners: ["u1"], items: [{ id: "rope", name: "Rope", type: "gear", img: "rope.png", system: { quantity: 2 } }, { id: "axe", name: "Axe", type: "weapon", img: "axe.png" }, { id: "sneak", name: "Sneak", type: "skill" }, { id: "bag", name: "Bag", type: "container" }, { id: "coin", name: "Coin", type: "gear", system: { container: "bag", quantity: 9 } }], ...extra });
/** The GM is handed the centre of the grid square (the drop hook works it out). */
const drop = (item, x = 150, y = 250, userId = "u1") => dropItem({ itemUuid: item.uuid, sceneId: "s1", x, y, userId });
const pileActors = () => [...registry.values()].filter(doc => doc.documentName === "Actor" && doc.getFlag("scarmark", "pile"));
const names = (actor) => actor.items.contents.map(item => item.name).sort();

test("drop: the item leaves its owner and becomes a pile with a token of its own on the grid square", async () => {
  const mara = hero();
  const result = await drop(mara.items.get("rope"));
  assert.deepStrictEqual(result, { ok: true, name: "Rope" });
  const [pile] = pileActors();
  assert.deepStrictEqual([pile.type, pile.name, pile.img, names(pile), mara.items.has("rope")], ["container", "Rope", "rope.png", ["Rope"], false]);
  assert.strictEqual(pile.items.contents[0].system.quantity, 2, "the whole stack goes");
  assert.deepStrictEqual([scene.tokens.length, scene.tokens[0].x, scene.tokens[0].y, scene.tokens[0].name], [1, 100, 200, "Rope"], "on the grid square of the drop point");
  assert.strictEqual(globalThis.game.folders[0].name, "Dropped items");
});

test("drop: an item dropped on a square with a pile joins it, and the pile shows as the bag; another square makes another pile", async () => {
  const mara = hero();
  await drop(mara.items.get("rope"));
  await drop(mara.items.get("axe"));
  assert.deepStrictEqual([pileActors().length, scene.tokens.length, names(pileActors()[0])], [1, 1, ["Axe", "Rope"]]);
  assert.deepStrictEqual([pileActors()[0].name, pileActors()[0].img, scene.tokens[0].name, scene.tokens[0].texture.src], [BAG, PILE_BAG_IMG, BAG, PILE_BAG_IMG]);
  await drop(hero({ items: [{ id: "lamp", name: "Lamp", type: "gear" }] }).items.get("lamp"), 450, 450);
  assert.strictEqual(pileActors().length, 2);
});

test("drop: a container goes with its contents; what is not carried, not owned or not on a scene is refused", async () => {
  const mara = hero();
  await drop(mara.items.get("bag"));
  assert.deepStrictEqual([names(pileActors()[0]), mara.items.has("coin")], [["Bag", "Coin"], false]);
  await assert.rejects(drop(mara.items.get("sneak")), "a skill is not an object");
  assert.deepStrictEqual(await drop(hero().items.get("axe"), 150, 250, "u2"), { ok: false, reason: "notYours" });
  assert.deepStrictEqual(await dropItem({ itemUuid: mara.items.get("axe") ? "Actor.mara.Item.axe" : "", sceneId: "nowhere", x: 1, y: 1, userId: "u1" }), { ok: false, reason: "cannotDrop" });
});

test("drop: a protected item (a natural weapon) is refused for a player and for a GM, and stays with its owner", async () => {
  const mara = hero({ items: [{ id: "claws", name: "Claws", type: "weapon", system: { natural: true, quality: 0 } }] });
  assert.deepStrictEqual(await drop(mara.items.get("claws")), { ok: false, reason: "notYours" });
  globalThis.game.users.get("u1").isGM = true;
  assert.deepStrictEqual(await drop(mara.items.get("claws")), { ok: false, reason: "cannotDrop" });
  assert.deepStrictEqual([mara.items.has("claws"), pileActors().length], [true, 0]);
});

test("leaveParts: the parts of a spent trap lie on its square as a pile, join the pile that is there, and nothing is made for no parts", async () => {
  const part = (id, name) => ({ _id: id, name, type: "gear", img: `${id}.png`, system: { quantity: 1, container: "", carried: true } });
  await leaveParts({ scene, corner: { x: 100, y: 200 }, items: [] });
  assert.deepStrictEqual([pileActors().length, scene.tokens.length], [0, 0]);
  await leaveParts({ scene, corner: { x: 100, y: 200 }, items: [part("sp", "Spring")] });
  assert.deepStrictEqual([pileActors().length, names(pileActors()[0]), pileActors()[0].name, scene.tokens.length], [1, ["Spring"], "Spring", 1]);
  await leaveParts({ scene, corner: { x: 100, y: 200 }, items: [part("ja", "Jaws")] });
  assert.deepStrictEqual([pileActors().length, names(pileActors()[0]), pileActors()[0].name, scene.tokens.length], [1, ["Jaws", "Spring"], BAG, 1], "the pile that lay there shows as the bag now");
});

test("drop: a drop that fails on a new square leaves no pile behind and the item with its owner", async () => {
  const mara = hero();
  const original = globalThis.Actor.implementation.create;
  globalThis.Actor.implementation.create = async (data) => { const pile = await original(data); pile.createEmbeddedDocuments = async () => { throw new Error("boom"); }; return pile; };
  const result = await drop(mara.items.get("axe"));
  assert.deepStrictEqual([result, pileActors().length, scene.tokens.length, mara.items.has("axe")], [{ ok: false, reason: "failed" }, 0, 0, true]);
});

const take = (pile, itemId, target = "Actor.mara", userId = "u1") => containerTake({ tokenUuid: scene.tokens[0].uuid, itemId, targetUuid: target, userId });

test("pile: it lists what lies there, a take moves one thing at once and the pile looks like what is left, the last take removes it", async () => {
  const mara = hero();
  await drop(mara.items.get("rope"));
  await drop(mara.items.get("axe"));
  const listing = await pileStart({ tokenUuid: scene.tokens[0].uuid });
  assert.deepStrictEqual([listing.ok, listing.name, listing.items.map(entry => entry.name).sort()], [true, BAG, ["Axe", "Rope"]]);
  const pile = pileActors()[0];
  const axe = listing.items.find(entry => entry.name === "Axe");
  const first = await take(pile, axe.id);
  assert.ok(registry.get(first.copyUuid)?.parent === mara && registry.get(first.copyUuid).name === "Axe", "the answer names the new copy in the character's inventory");
  assert.deepStrictEqual([first.ok, first.taken, first.items.map(entry => entry.name), pile.name, scene.tokens[0].name], [true, "Axe", ["Rope"], "Rope", "Rope"]);
  assert.ok(mara.items.contents.some(item => item.name === "Axe"), "in the character's inventory");
  const last = await take(pile, first.items[0].id);
  assert.deepStrictEqual([last.ok, last.items, pileActors().length, scene.tokens.length], [true, [], 0, 0]);
});

test("pile: an item that is not there and a character that is not theirs are refused; an emptied pile is gone", async () => {
  const mara = hero();
  makeActor("tom", { owners: ["u2"] });
  await drop(mara.items.get("rope"));
  const pile = pileActors()[0];
  const id = pile.items.contents[0].id;
  assert.deepStrictEqual(await take(pile, "nothing"), { ok: false, reason: "gone" });
  assert.deepStrictEqual(await take(pile, id, "Actor.tom"), { ok: false, reason: "badTarget" });
  assert.deepStrictEqual(await take(pile, id, "Actor.mara", "u2"), { ok: false, reason: "badTarget" });
  assert.strictEqual(pile.items.size, 1, "nothing moved");
});

test("pile: two players taking the same thing at once, one gets it and the other is told it is gone", async () => {
  const mara = hero();
  makeActor("tom", { owners: ["u2"] });
  await drop(mara.items.get("rope"));
  const pile = pileActors()[0];
  const id = pile.items.contents[0].id;
  const [a, b] = await Promise.all([take(pile, id), take(pile, id, "Actor.tom", "u2")]);
  assert.deepStrictEqual([a.ok, b.ok, b.reason], [true, false, "gone"]);
});

test("runTaken: the taken actions of the item run as the character that took it; an item without them, or none, does nothing", async () => {
  const mara = hero({ items: [{ id: "idol", name: "Idol", type: "gear", system: { quantity: 1, actions: [{ ...ACTION_DEFAULTS, id: "a1", kind: "message", when: "taken", message: "The idol hums, {character}." }] } }, { id: "plain", name: "Plain", type: "gear", system: { actions: [] } }] });
  assert.strictEqual(await runTaken(null, mara.uuid), 0);
  assert.strictEqual(await runTaken(mara.items.get("plain").uuid, mara.uuid), 0);
  assert.ok(await runTaken(mara.items.get("idol").uuid, mara.uuid) > 0);
  assert.match(stubState.chat.map(entry => entry.content).join(" "), /The idol hums, mara/);
});

// ---- movable chests
/** A chest on the map: a container actor with items and a token; `movable` is the box the GM ticks. */
function chest(extra = {}) {
  const actor = makeActor("chest", { type: "container", name: "Oak chest", img: "chest.png", owners: ["u1"], system: { movable: true, maxCapacity: 40 }, items: [{ id: "gold", name: "Gold", type: "gear", system: { quantity: 30 } }, { id: "sack", name: "Sack", type: "container" }, { id: "gem", name: "Gem", type: "gear", system: { container: "sack" } }], ...extra });
  scene.createEmbeddedDocuments("Token", [{ name: "Oak chest", x: 0, y: 0, actorId: "chest", texture: { src: "chest.png" } }]);
  return actor;
}
const takeChest = (userId = "u1", target = "Actor.mara") => chestTake({ actorUuid: "Actor.chest", targetUuid: target, userId });

test("chest: a movable chest becomes a container item holding what it held, a container in it goes in with its own contents, and the chest leaves the map", async () => {
  const mara = hero({ items: [] });
  chest();
  const result = await takeChest();
  assert.deepStrictEqual([result.ok, result.name], [true, "Oak chest"]);
  const box = registry.get(result.copyUuid);
  assert.deepStrictEqual([box.type, box.name, box.img, box.system.maxCapacity, box.parent === mara], ["container", "Oak chest", "chest.png", 40, true]);
  const inBox = mara.items.contents.filter(item => item.system.container === box.id).map(item => item.name);
  assert.deepStrictEqual(inBox.sort(), ["Gold", "Sack"]);
  const sack = mara.items.contents.find(item => item.name === "Sack");
  assert.strictEqual(sack?.system.container, box.id, "a sack with no container in it goes into the new container (a pouch in a backpack)");
  assert.strictEqual(mara.items.contents.find(item => item.name === "Gem").system.container, sack.id, "with its own contents");
  assert.deepStrictEqual([scene.tokens.length, registry.has("Actor.chest")], [0, false]);
});

test("chest: a chest that is not movable, a pile, one off the map, one the user cannot see and a character that is not theirs are refused and nothing moves", async () => {
  const mara = hero({ items: [] });
  makeActor("tom", { owners: ["u2"] });
  const closed = chest({ system: { movable: false } });
  assert.deepStrictEqual(await takeChest(), { ok: false, reason: "notMovable" });
  closed.system.movable = true;
  assert.deepStrictEqual(await takeChest("u2"), { ok: false, reason: "noAccess" });
  assert.deepStrictEqual(await takeChest("u1", "Actor.tom"), { ok: false, reason: "badTarget" });
  closed.flags = { scarmark: { pile: true } };
  assert.deepStrictEqual(await takeChest(), { ok: false, reason: "notMovable" });
  closed.flags = {};
  scene.tokens.length = 0;
  assert.deepStrictEqual(await takeChest(), { ok: false, reason: "notOnMap" });
  assert.deepStrictEqual([mara.items.size, closed.items.size, registry.has("Actor.chest")], [0, 3, true]);
});

test("chest: a take that fails part way is undone: what moved goes back into the chest, the new container is gone, and the chest can be taken again", async () => {
  const mara = hero({ items: [] });
  const closed = chest();
  const original = mara.createEmbeddedDocuments;
  let calls = 0;
  mara.createEmbeddedDocuments = async (kind, data) => { if (++calls > 2) throw new Error("boom"); return original(kind, data); };
  const result = await takeChest();
  assert.deepStrictEqual([result.ok, result.reason, registry.has("Actor.chest"), scene.tokens.length], [false, "failed", true, 1]);
  assert.deepStrictEqual(mara.items.size, 0, "no half-filled container is left in the inventory");
  assert.deepStrictEqual(names(closed), ["Gem", "Gold", "Sack"], "everything is back in the chest");
  assert.strictEqual(closed.items.get("gem").system.container, "sack", "the gem is still in the sack");
  mara.createEmbeddedDocuments = original;
  const again = await takeChest();
  assert.strictEqual(again.ok, true);
  assert.deepStrictEqual(names(mara), ["Gem", "Gold", "Oak chest", "Sack"]);
});

test("chest: when the chest cannot be removed after everything moved, the take still counts", async () => {
  const mara = hero({ items: [] });
  const closed = chest();
  closed.delete = async () => { throw new Error("delete failed"); };
  const result = await takeChest();
  assert.deepStrictEqual([result.ok, closed.items.size, names(mara)], [true, 0, ["Gem", "Gold", "Oak chest", "Sack"]]);
});

// ---- the Take button of a container actor sheet
const strongbox = (extra, id = "chest1") => makeActor(id, { type: "container", owners: ["u1"], items: [{ id: "gem", name: "Gem", type: "gear" }, { id: "pouch", name: "Pouch", type: "container" }, { id: "gold", name: "Gold", type: "gear", system: { container: "pouch", quantity: 4 } }], ...extra });
const takeFrom = (actor, itemId, target = "Actor.mara", userId = "u1") => containerTake({ actorUuid: actor.uuid, itemId, targetUuid: target, userId });

test("containerTake: an item of a chest moves into the character, and the chest stays (it is not a pile)", async () => {
  const mara = hero();
  const box = strongbox();
  const result = await takeFrom(box, "gem");
  assert.deepStrictEqual([result.ok, result.taken, box.items.has("gem"), mara.items.contents.some(item => item.name === "Gem")], [true, "Gem", false, true]);
  assert.match(result.copyUuid, /^Actor\.mara\.Item\./);
  assert.ok(registry.has(box.uuid), "the chest is still there");
});

test("containerTake: a container item comes with what it holds", async () => {
  const mara = hero();
  const box = strongbox();
  const result = await takeFrom(box, "pouch");
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual([box.items.has("pouch"), box.items.has("gold")], [false, false]);
  const moved = mara.items.contents.find(item => item.name === "Pouch");
  assert.strictEqual(mara.items.contents.find(item => item.name === "Gold").system.container, moved.id);
});

test("containerTake: refused for a character that is not the user's, a user who cannot see the chest, and an item that is not there", async () => {
  hero();
  const box = strongbox();
  makeActor("stranger", { owners: ["u2"] });
  assert.deepStrictEqual(await takeFrom(box, "gem", "Actor.stranger"), { ok: false, reason: "badTarget" });
  assert.deepStrictEqual(await takeFrom(strongbox({ owners: [] }, "chest2"), "gem"), { ok: false, reason: "noAccess" });
  assert.deepStrictEqual(await takeFrom(box, "nothing"), { ok: false, reason: "gone" });
  assert.ok(box.items.has("gem"), "nothing moved");
});

test("containerTake: the last item of a pile removes the pile, as the loot window does", async () => {
  const mara = hero();
  await drop(mara.items.get("rope"));
  const [pile] = pileActors();
  pile.testUserPermission = () => true;
  const result = await takeFrom(pile, pile.items.contents[0].id);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual([pileActors().length, scene.tokens.length], [0, 0]);
});

// ---- an item dropped with "placed" actions (saved regions) and an item from outside an inventory
const GLADE = "Compendium.world.regions.Item.e1";
const saveGlade = () => registry.set(GLADE, { documentName: "Item", type: "region", uuid: GLADE, name: "Glade", system: regionSystemOf(regionConfigOf({ name: "Glade", shapes: [{ type: "rectangle", x: 0, y: 0, width: 300, height: 100 }], behaviors: [] }, 100)) });
const stoneActions = () => [{ ...ACTION_DEFAULTS, id: "src1", kind: "addRegion", when: "placed", regionEntry: GLADE }];
const asGM = () => {
  globalThis.game.user = { isGM: true, id: "u1" };
  globalThis.game.users.filter = (test) => [...globalThis.game.users.values()].filter(test);
};
const withStone = (actions = stoneActions()) => (asGM(), makeActor("mara", { owners: ["u1"], items: [{ id: "stone", name: "Glade stone", type: "gear", img: "stone.png", system: { actions } }, { id: "rope", name: "Rope", type: "gear" }, { id: "axe", name: "Axe", type: "weapon" }] }));
const containers = () => pileActors();
const withActions = () => containers().find(actor => actor.system.actions?.length);

test("drop with a saved region: the item gets a container of its own, the placed actions are copied to it, and the region is made around its token and belongs to it", async () => {
  saveGlade();
  const mara = withStone();
  assert.deepStrictEqual(await drop(mara.items.get("stone")), { ok: true, name: "Glade stone" });
  const box = withActions();
  assert.deepStrictEqual([containers().length, names(box), mara.items.has("stone")], [1, ["Glade stone"], false]);
  assert.deepStrictEqual(box.system.actions.map(action => [action.kind, action.when, action.regionEntry]), [["addRegion", "placed", GLADE]]);
  assert.notStrictEqual(box.system.actions[0].id, "src1", "a copy with an id of its own");
  assert.strictEqual(regions.length, 1);
  assert.deepStrictEqual(regionCenter(regions[0].data.shapes), { x: 150, y: 250 }, "the middle of the grid square it was dropped on");
  assert.deepStrictEqual(box.flags.scarmark.regions, [regions[0].uuid], "the container remembers its region");
  assert.deepStrictEqual([scene.tokens.length, scene.tokens[0].x, scene.tokens[0].y], [1, 100, 200]);
});

test("drop with a saved region: it never joins a pile, and nothing joins it", async () => {
  saveGlade();
  const mara = withStone();
  await drop(mara.items.get("rope"));
  await drop(mara.items.get("stone"));
  assert.strictEqual(containers().length, 2, "the stone did not join the rope's pile");
  await drop(mara.items.get("axe"));
  assert.strictEqual(containers().length, 2, "the axe joined a pile, not a third container");
  assert.deepStrictEqual(names(containers().find(actor => !actor.system.actions?.length)), ["Axe", "Rope"]);
  assert.deepStrictEqual(names(withActions()), ["Glade stone"], "the container with a region holds only its own item");
});

test("drop with a saved region that is no longer in the compendium: the item is still dropped, nothing is made, and the user is told", async () => {
  const warnings = [];
  globalThis.ui.notifications.warn = (text) => warnings.push(text);
  const mara = withStone();
  assert.strictEqual((await drop(mara.items.get("stone"))).ok, true);
  assert.strictEqual(regions.length, 0);
  assert.match(warnings.join(" "), /Region\.entryMissing/);
  assert.strictEqual(withActions().system.actions.length, 1, "the action is still on the container");
});

test("an item from the sidebar or a compendium: a GM drops a copy into a container and the original stays; a player is refused", async () => {
  const lamp = { documentName: "Item", id: "lampdoc", uuid: "Compendium.scarmark.gear.Item.lamp", parent: null, name: "Lamp", type: "gear", img: "lamp.png", system: { quantity: 1, container: "x", carried: false }, toObject: () => ({ _id: "lampdoc", name: "Lamp", type: "gear", img: "lamp.png", folder: "f", ownership: { default: 3 }, _stats: {}, system: { quantity: 1, container: "x", carried: false } }) };
  registry.set(lamp.uuid, lamp);
  globalThis.game.users.set("gm", { id: "gm", isGM: true });
  const answer = await dropItem({ itemUuid: lamp.uuid, sceneId: "s1", x: 150, y: 250, userId: "gm" });
  assert.deepStrictEqual(answer, { ok: true, name: "Lamp" });
  const [box] = containers();
  assert.deepStrictEqual([names(box), box.items.contents[0].system.container, box.items.contents[0].system.carried], [["Lamp"], "", true]);
  assert.ok(registry.has(lamp.uuid), "the compendium entry is untouched");
  globalThis.game.users.set("player", { id: "player", isGM: false });
  await assert.rejects(dropItem({ itemUuid: lamp.uuid, sceneId: "s1", x: 450, y: 450, userId: "player" }), undefined, "a player cannot make items out of nothing");
});

test("isEmptyDropActor: a pile with only its placed actions left counts as empty", () => {
  const placed = [{ when: "placed" }];
  assert.strictEqual(isEmptyDropActor([], placed, []), true);
  assert.strictEqual(isEmptyDropActor([], [{ when: "placed" }, { when: "inspected" }], []), false, "any other action keeps it");
  assert.strictEqual(isEmptyDropActor([{}], placed, []), false, "an item keeps it");
});

test("drop with a placed message: the container says it, as the one who dropped the item (not only regions are made)", async () => {
  const mara = withStone([{ ...ACTION_DEFAULTS, id: "m1", kind: "message", when: "placed", message: "{character} sets down {item}." }]);
  assert.strictEqual((await drop(mara.items.get("stone"))).ok, true);
  assert.strictEqual(stubState.chat.length, 1, "one card for the run");
  assert.match(stubState.chat[0].content, /sets down/);
  assert.strictEqual(regions.length, 0, "no region: it had none");
  assert.strictEqual(withActions().system.actions[0].kind, "message", "the action is on the container");
});

