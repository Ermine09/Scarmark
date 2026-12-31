/**
 * Dropped items on the map, the GM's side: an item dragged from an inventory onto the map becomes a token of its own, without any module for piles. It is a container actor in the Actors folder "Dropped items" (a pile) with a token on the grid square; an item dropped on a square that has a pile joins it. The GM's client does everything (the player owns neither the pile nor the scene), so a player asks through user queries (helpers/gm-relay.mjs): dropItem puts an item down, pileStart lists what lies there, containerTake moves one thing into the player's character, instantly. A pile that is empty is removed. Every answer is { ok: true, ... } or { ok: false, reason }. The same window that loots a corpse shows a pile (sheets/loot-window.mjs, with no search and no delay).
 */
import { FLAGS, QUERIES } from "../constants.mjs";
import { DROP_ITEM_TYPES, PILE_FOLDER_NAME, PILE_BAG_IMG, ACTION_TRIGGER_PLACED } from "../config/index.mjs";
import { lootEntries, isDroppable, isProtectedItem, pileLook, markerCorner, actionsFor, actionsFromEntry } from "../rules/index.mjs";
import { runActions } from "./item-actions.mjs";
import { documentFor, deleteWithTokens, tokensOf, inTurn, askerOf, refusal, transferFailed, ownedCharacter, asPlayer } from "./gm-relay.mjs";
import { ensureFolder } from "./folders.mjs";
import { containerTransfer, locked, stackCopyOf } from "./inventory.mjs";

/** All the pile operations wait for each other (they are rare and quick): two drops on one square make one pile, a take never meets a drop. */
const QUEUE = "piles";

/** The actors a pile operation is moving things between: the cleanup hook (foundry/drop-hooks.mjs) leaves them alone until the operation is done, because the operation removes an emptied pile itself and an early delete would pull the actor out from under it. */
const quiet = new Set();
export const isQuiet = (actor) => quiet.has(actor?.id);
async function whileQuiet(actors, fn) {
  actors.forEach(actor => quiet.add(actor.id));
  try {
    return await fn();
  } finally {
    actors.forEach(actor => quiet.delete(actor.id));
  }
}

/** Whether an actor is a pile of dropped items (a container actor with the pile flag). */
export const isPile = (actor) => actor?.type === "container" && actor.getFlag(FLAGS.scope, FLAGS.pile) === true;
const entriesOf = (actor) => lootEntries(actor.items.contents, DROP_ITEM_TYPES);
const bag = () => ({ name: game.i18n.localize("SCARMARK.Pile.name"), img: PILE_BAG_IMG });

/** The Actors folder of the piles, made the first time. */
const pileFolder = () => ensureFolder("Actor", PILE_FOLDER_NAME);

/** Remove a pile: its tokens on every scene and its actor. Quiet while it runs: deleting the last token would otherwise make the cleanup hook (foundry/drop-hooks.mjs onTokenDeleted) delete the actor at the same moment. */
const removePile = (actor) => whileQuiet([actor], () => deleteWithTokens(actor));

/** Make the pile look like what is in it (name and picture of the actor, its prototype token and the tokens on the map), or remove it when it is empty. Returns the lines left. */
async function refreshPile(actor) {
  const entries = entriesOf(actor);
  const look = pileLook(entries, bag());
  if (!look) {
    await removePile(actor);
    return entries;
  }
  await actor.update({ name: look.name, img: look.img, "prototypeToken.name": look.name, "prototypeToken.texture.src": look.img });
  for (const { scene, token } of tokensOf(actor)) await scene.updateEmbeddedDocuments("Token", [{ _id: token.id, name: look.name, "texture.src": look.img }]);
  return entries;
}

/** The pile that lies on a grid square of a scene and that more can be put in, or undefined. A container with actions of its own (an item dropped with a saved region) is its own thing: nothing joins it. */
const pileAt = (scene, corner) => scene.tokens.find(token => token.x === corner.x && token.y === corner.y && isPile(token.actor) && !token.actor.system?.actions?.length)?.actor;

/** Make a new pile with its token on a grid square. */
async function createPile(scene, corner, level, item) {
  const look = pileLook([item], bag());
  const actor = await Actor.implementation.create({
    name: look.name,
    type: "container",
    img: look.img,
    folder: (await pileFolder()).id,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
    flags: { [FLAGS.scope]: { [FLAGS.pile]: true } },
    prototypeToken: { name: look.name, actorLink: true, texture: { src: look.img } }
  });
  const tokenData = (await actor.getTokenDocument({ ...corner, width: 1, height: 1, ...(level ? { level } : {}) })).toObject();
  await scene.createEmbeddedDocuments("Token", [tokenData]);
  return actor;
}

/** A copy of an item that is not on an actor (from the sidebar or a compendium) as the item of a pile: a new item, carried, not in any container. */
async function copyInto(pile, item) {
  const data = stackCopyOf(item, item.system.quantity);
  data.system = { ...data.system, container: "", carried: true };
  await pile.createEmbeddedDocuments("Item", [data]);
}

/**
 * What an item dropped with "placed" actions leaves with its container: the actions are copied to the container (so the GM sees them on its sheet) and set off, as the one who dropped it (the container itself when that user has no character): a message is said, a saved region is made around the token of the container and belongs to it (helpers/actions/regions.mjs).
 */
async function carryPlaced(pile, placed, item, scene, corner, level, user) {
  const half = scene.grid.size / 2;
  const actions = actionsFromEntry(placed, item.name, () => foundry.utils.randomID());
  await pile.update({ "system.actions": [...(pile._source?.system?.actions ?? []), ...actions] });
  await runActions(pile, ACTION_TRIGGER_PLACED, { actor: user.character ?? pile, place: { sceneId: scene.id, x: corner.x + half, y: corner.y + half, level } });
}

/**
 * Put an item down (GM side): a carried object from an actor (the whole stack, a container with its contents) moves to the pile on the grid square, which is made when none lies there; an item from the sidebar or a compendium (the GM's own) is copied into one. An item with "placed" actions always gets a container of its own, with those actions copied to it and its placed actions copied to it and set off (carryPlaced). Refused: an item that is not a carried object, one the user does not own, an item from outside an inventory dropped by a player, a scene or point that does not exist.
 */
export async function dropItem(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const item = await documentFor(payload.itemUuid, document => document?.documentName === "Item" && isDroppable(document, DROP_ITEM_TYPES) && (document.parent?.documentName === "Actor" || user.isGM === true));
  const source = item.parent?.documentName === "Actor" ? item.parent : null;
  if (source && (!source.testUserPermission(user, "OWNER") || (isProtectedItem(item) && !user.isGM))) return refusal("notYours");
  // A protected item is never listed in a pile (lootEntries), so a pile made of it would count as empty and take the item with it, even for a GM.
  if (isProtectedItem(item)) return refusal("cannotDrop");
  const scene = game.scenes.get(payload.sceneId);
  if (!scene || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return refusal("cannotDrop");
  const corner = markerCorner({ x: payload.x, y: payload.y }, scene.grid.size);
  const level = payload.level && scene.levels?.get?.(payload.level) ? payload.level : null;
  const placed = actionsFor(item.system?.actions, ACTION_TRIGGER_PLACED);
  const name = item.name;
  return inTurn(QUEUE, async () => {
    const existing = placed.length ? undefined : pileAt(scene, corner);
    const pile = existing ?? await createPile(scene, corner, level, item);
    try {
      await whileQuiet([source, pile].filter(Boolean), () => (source ? locked([source, pile], () => containerTransfer(source, pile, item.id)) : copyInto(pile, item)));
    } catch (error) {
      console.warn("Scarmark | dropping an item failed", error);
      if (!existing) await removePile(pile).catch(() => {});
      return transferFailed(error);
    }
    if (placed.length) await carryPlaced(pile, placed, item, scene, corner, level, user);
    await refreshPile(pile);
    return { ok: true, name };
  });
}

/**
 * Leave items on a grid square as a pile (GM side): the parts of a trap that is spent. They join the pile that lies there, or a new one is made. Nothing happens for no items.
 *
 * @param {{scene: Scene, corner: {x: number, y: number}, level?: string|null, items: object[]}} o `items`: the data of the items, carried and not in a container
 */
export async function leaveParts({ scene, corner, level = null, items }) {
  if (!items.length) return;
  await inTurn(QUEUE, async () => {
    const existing = pileAt(scene, corner);
    const pile = existing ?? await createPile(scene, corner, level, items[0]);
    try {
      await whileQuiet([pile], () => pile.createEmbeddedDocuments("Item", items));
    } catch (error) {
      console.warn("Scarmark | leaving the parts of a trap failed", error);
      if (!existing) await removePile(pile).catch(() => {});
      return;
    }
    await refreshPile(pile);
  });
}

/** Move one item from a container actor into a character, quietly and locked. Gives the new item that is not inside a container (what it held came along inside it), or a failure answer. */
async function moveToCharacter(actor, target, itemId, what) {
  const before = new Set(target.items.map(item => item.id));
  try {
    await whileQuiet([actor, target], () => locked([actor, target], () => containerTransfer(actor, target, itemId)));
  } catch (error) {
    console.warn(`Scarmark | taking an item from ${what} failed`, error);
    return { failure: transferFailed(error) };
  }
  return { copy: target.items.contents.find(item => !before.has(item.id) && !item.system?.container) };
}

/** The pile a request names, from the uuid of one of its tokens. */
const pileOf = async (tokenUuid) => (await documentFor(tokenUuid, document => document?.documentName === "Token" && isPile(document.actor))).actor;

/** List what lies in a pile (GM side). A pile with nothing in it is removed and "gone". */
export async function pileStart(payload = {}) {
  const actor = await pileOf(payload.tokenUuid);
  return inTurn(QUEUE, async () => {
    const items = entriesOf(actor);
    if (!items.length) {
      await removePile(actor);
      return refusal("gone");
    }
    return { ok: true, name: actor.name, items };
  });
}

/** The container actor a take names: a pile by the uuid of one of its tokens (the loot window), any other by its own uuid (the Take button of its sheet). */
const takeSource = (payload) => (payload.tokenUuid
  ? pileOf(payload.tokenUuid)
  : documentFor(payload.actorUuid, document => document?.documentName === "Actor" && document.type === "container"));

/**
 * Move one item out of a container actor, a pile or a chest, into a character of the user (GM side), at once: the loot window of a pile and the Take button on the sheet of a container actor. An item that holds others comes with them. A pile that is empty after it is removed, and the answer lists what is left in it (`items`). Refused: a user who cannot even see the container, an item that is not there (for a pile, one the loot window does not list; anywhere, a protected one unless the GM asks), a character the user does not own.
 */
export async function containerTake(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const actor = await takeSource(payload);
  return inTurn(QUEUE, async () => {
    if (!actor.testUserPermission(user, "OBSERVER")) return refusal("noAccess");
    const item = actor.items.get(payload.itemId);
    const pile = isPile(actor);
    if (!item || (isProtectedItem(item) && !user.isGM) || (pile && !entriesOf(actor).some(entry => entry.id === item.id))) return refusal("gone");
    const target = await ownedCharacter(payload.targetUuid, user);
    if (!target) return refusal("badTarget");
    const moved = await moveToCharacter(actor, target, payload.itemId, pile ? "a pile" : "a container");
    if (moved.failure) return moved.failure;
    return { ok: true, taken: item.name, copyUuid: moved.copy?.uuid ?? null, ...(pile ? { items: await refreshPile(actor) } : {}) };
  });
}

/** The requests as a player's client makes them (null when no GM is there, the player is told). */
export const requestDrop = asPlayer(dropItem, QUERIES.dropItem);
export const requestPileStart = asPlayer(pileStart, QUERIES.pileStart);
export const requestContainerTake = asPlayer(containerTake, QUERIES.containerTake);
