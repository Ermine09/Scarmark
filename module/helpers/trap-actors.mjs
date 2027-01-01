/**
 * Traps on the map, the GM side: setting, picking up, spending and unarming them, their regions, and who knows them. A player's client asks the active GM (helpers/gm-relay.mjs, foundry/queries.mjs). What a trap does: helpers/trap-trigger.mjs.
 */
import { FLAGS, QUERIES } from "../constants.mjs";
import { TRAP_ACTOR_TYPE, TRAP_ITEM_TYPE, TRAP_FOLDER_NAME, TRAP_DEFAULT_IMG, TRAP_REGION_COLOR } from "../config/index.mjs";
import { userEntry, userSeesTrap } from "./trap-knowledge.mjs";
import { registerTrapTooltip } from "./trap-tooltip.mjs";
import { hideTokensWhen } from "./token-visibility.mjs";
import { withKnown, trapEffects, placedTrapSystem, pickedUpItemData, blueprintData, sourceOf, trapRegionShape, trapBehaviorsData, markerCorner, changesRegions, movesToken, trapPartsData, partItemData, trapBase } from "../rules/index.mjs";
import { documentFor, deleteTokensOf, isActiveGM, tokensOf, askerOf, refusal, ownedCharacter, asPlayer } from "./gm-relay.mjs";
import { ensureFolder } from "./folders.mjs";
import { setItemQuantity } from "./inventory.mjs";
import { leaveParts } from "./piles.mjs";

/** Whether a document is a trap actor. */
export const isTrapActor = (actor) => actor?.documentName === "Actor" && actor.type === TRAP_ACTOR_TYPE;

/** Whether a document is a gear item with Trap ticked (a trap in an inventory or the sidebar). */
const isTrapItem = (item) => item?.documentName === "Item" && item.type === TRAP_ITEM_TYPE && item.system?.isTrap === true;

/** The Actors folder of the traps on the map, made the first time. */
const trapFolder = () => ensureFolder("Actor", TRAP_FOLDER_NAME);

/** The settings a trap put on the map starts with, from the gear item or the trap actor it is made from: known by `placer`, with the item it came from kept for picking it up. */
function systemFrom(source, placer) {
  const placerUuid = placer?.uuid ?? null;
  if (isTrapItem(source)) return placedTrapSystem(source.system.trap, { placerUuid, description: source.system.description, source: sourceOf(source.toObject()) });
  return placedTrapSystem(source.system, { placerUuid, description: source.system.description, source: source.system.source });
}

/** The system of a trap put on the map, with a player who put it among those who know it (their entry can be taken off on the sheet). A GM's entry would make every creature no player owns know the trap, so a GM's is left out: monsters and guards are caught by a trap the GM puts down. */
const withPlacerKnowing = (system, user) => (user.isGM ? system : { ...system, knownBy: [...system.knownBy, userEntry(user.id)] });

/**
 * Set a trap (GM side): a trap actor with a token on the grid square of the point; the region follows (onTokenCreated). A carried item loses one unit. Only the GM sets one that is not carried.
 *
 * @param {{sourceUuid: string, sceneId: string, x: number, y: number, level?: string|null, userId?: string}} payload the point is the centre of the grid square
 * @returns {Promise<{ok: true, name: string}|{ok: false, reason: string}>}
 */
export async function setTrap(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const source = await fromUuid(payload.sourceUuid);
  if (!isTrapItem(source) && !isTrapActor(source)) return refusal("notATrap");
  const owner = source.parent?.documentName === "Actor" ? source.parent : null;
  if (owner ? !owner.testUserPermission(user, "OWNER") : !user.isGM) return refusal("notYours");
  const scene = game.scenes.get(payload.sceneId);
  if (!scene || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return refusal("cannotPlace");
  const level = payload.level && scene.levels?.get?.(payload.level) ? payload.level : null;
  const img = source.img || TRAP_DEFAULT_IMG;
  const system = systemFrom(source, owner ?? user.character ?? null);
  const actor = await Actor.implementation.create({
    name: source.name,
    type: TRAP_ACTOR_TYPE,
    img,
    effects: trapEffects(system, source.toObject().effects),
    folder: (await trapFolder()).id,
    system: withPlacerKnowing(system, user),
    flags: { [FLAGS.scope]: { [FLAGS.placedTrap]: true, [FLAGS.placedBy]: user.id } },
    prototypeToken: { name: source.name, actorLink: true, texture: { src: img } }
  });
  try {
    const token = await actor.getTokenDocument({ ...markerCorner({ x: payload.x, y: payload.y }, scene.grid.size), width: 1, height: 1, ...(level ? { level } : {}) });
    await scene.createEmbeddedDocuments("Token", [token.toObject()]);
  } catch (error) {
    // Without a token nothing would ever delete the actor.
    await actor.delete();
    throw error;
  }
  if (owner) await setItemQuantity(source, (source.system.quantity ?? 1) - 1);
  return { ok: true, name: source.name };
}

/** Put a trap on the map: the GM does it at once, a player asks the GM. The answer is { ok, name } or { ok: false, reason }, or null (the user was told). */
export const requestSetTrap = asPlayer(setTrap, QUERIES.setTrap);

/** The regions of a trap's token on its scene. */
const regionsOf = (token) => token.parent?.regions?.filter(region => region.getFlag(FLAGS.scope, FLAGS.trapToken) === token.uuid) ?? [];

/** Make the region of a trap's token: its shape around the token, on the token's level, with the region behavior that names the behavior of the trap. */
async function makeRegion(token) {
  const actor = token.actor;
  const scene = token.parent;
  await scene.createEmbeddedDocuments("Region", [{
    name: actor.name,
    color: TRAP_REGION_COLOR,
    shapes: [trapRegionShape(actor.system, token, scene.grid.size)],
    ...(token.level ? { levels: [token.level] } : {}),
    behaviors: trapBehaviorsData(actor.system, actor.name),
    flags: { [FLAGS.scope]: { [FLAGS.trapToken]: token.uuid } }
  }]);
}

/** Take a token's regions away. */
async function deleteRegionsOfToken(token) {
  const ids = regionsOf(token).map(region => region.id);
  if (ids.length) await token.parent.deleteEmbeddedDocuments("Region", ids);
}

/** Make a trap token's region again (it moved, or the trap's shape, size or behaviors changed). */
async function remakeRegion(token) {
  await deleteRegionsOfToken(token);
  await makeRegion(token);
}

/** The token documents of an actor on every scene. */
const tokenDocsOf = (actor) => tokensOf(actor).map(({ token }) => token);

/** The trap token a GM-side request names. */
const trapTokenFor = (uuid) => documentFor(uuid, document => document?.documentName === "Token" && isTrapActor(document.actor));

/** Whether the sender of a GM-side request may touch a trap on a scene: the GM's own client (no sender) and any GM always, a player only with a creature of theirs on that scene. */
const mayTouchTrap = (user, scene) => !user || user.isGM || Boolean(scene?.tokens?.some(token => token.actor?.testUserPermission(user, "OWNER")));

/**
 * A trap is spent: its token goes (region and actor with it), its parts stay as a pile. For the GM, or a player with a creature on the scene.
 *
 * @param {{tokenUuid: string, userId?: string}} payload
 */
export async function spendTrap(payload = {}, options) {
  const token = await trapTokenFor(payload.tokenUuid);
  if (!mayTouchTrap(askerOf(options, payload), token.parent)) return;
  const scene = token.parent;
  const where = { scene, corner: { x: token.x, y: token.y }, level: token.level ?? null };
  const items = trapPartsData(token.actor.toObject()).map(({ part, snapshot }) => partItemData(part, snapshot, { container: "", carried: true }));
  await token.delete();
  await leaveParts({ ...where, items });
}

/** A trap on the map caught somebody and its `after` is "unarmed": it stays and does nothing until the GM ticks it armed again (GM side, or a player with a creature on the trap's scene). */
export async function unarmTrap(payload = {}, options) {
  const token = await trapTokenFor(payload.tokenUuid);
  if (mayTouchTrap(askerOf(options, payload), token.parent)) await token.actor.update({ "system.unarmed": true });
}

/** A rigged container or item caught somebody: its trap is taken off it (Rigged is unticked), or with `unarm` it stays and does nothing (its `after` is "unarmed"). The owner does it at once; a player who only opened the chest asks the GM. */
export async function spendRiggedTrap(payload = {}, options) {
  const sender = askerOf(options, payload);
  if (sender && !sender.isGM && !game.actors.some(actor => actor.type === "character" && actor.testUserPermission(sender, "OWNER"))) return;
  const document = await documentFor(payload.uuid, found => found?.system?.isTrap === true && trapBase(found.documentName, found.type) === "system.trap");
  await document.update(payload.unarm ? { "system.trap.unarmed": true } : { "system.isTrap": false });
}

/**
 * A character noticed a trap (GM side): they and their player now know it, so the trap does not go off for them and its token is drawn for that player (userSeesTrap). Refused: a character the user does not own, a token that is not a trap's.
 *
 * @param {{tokenUuid: string, actorUuid: string, userId?: string}} payload
 */
export async function learnTrap(payload = {}, options) {
  const user = askerOf(options, payload);
  const token = await trapTokenFor(payload.tokenUuid);
  const actor = await fromUuid(payload.actorUuid);
  if (!user || actor?.documentName !== "Actor" || !actor.testUserPermission(user, "OWNER")) return refusal("badTarget");
  const known = token.actor.system.knownBy;
  if (!known.includes(actor.uuid)) await token.actor.update({ "system.knownBy": withKnown(known, actor.uuid) });
  return { ok: true };
}

/** The ways a trap is picked up. */
const TAKE_MODES = ["item", "defused", "parts", "blueprint"];

/**
 * Pick a trap up (GM side): the token goes and the character gets, by `mode`, the item ("item"), the item without its trap ("defused"), its parts ("parts") or the parts and a formula for the trap ("blueprint"). Refused: a character the user does not own.
 *
 * @param {{tokenUuid: string, targetUuid: string, mode?: "item"|"defused"|"parts"|"blueprint", userId?: string}} payload
 * @returns {Promise<{ok: true, name: string}|{ok: false, reason: string}>}
 */
export async function takeTrap(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const token = await trapTokenFor(payload.tokenUuid);
  const target = await ownedCharacter(payload.targetUuid, user);
  if (!target) return refusal("badTarget");
  const data = token.actor.toObject();
  const mode = payload.mode ?? "item";
  if (!TAKE_MODES.includes(mode)) return refusal("failed");
  let name;
  if (mode === "parts" || mode === "blueprint") {
    const wanted = trapPartsData(data).map(({ part, snapshot }) => partItemData(part, snapshot, { container: "", carried: true }));
    // A critical disarm also gives how to make such a trap again: a formula whose ingredients are those parts.
    const blueprint = mode === "blueprint" ? blueprintData(data, game.i18n.format("SCARMARK.TrapActor.blueprintName", { trap: data.name })) : null;
    const made = await target.createEmbeddedDocuments("Item", [...wanted, ...(blueprint ? [blueprint] : [])]);
    name = made.map(document => document.name).join(", ") || data.name;
  } else {
    const [item] = await target.createEmbeddedDocuments("Item", [pickedUpItemData(data, { defused: mode === "defused" })]);
    name = item.name;
  }
  await token.delete();
  return { ok: true, name };
}

/** Pick a trap up: the GM does it at once, a player asks the GM. */
export const requestTakeTrap = asPlayer(takeTrap, QUERIES.takeTrap);

/** The sort of a trap's token: below every other token on the map. */
const TRAP_SORT = Number.MIN_SAFE_INTEGER;

/** The place and size of a trap's token that cover its region, around the same centre. It lies under all other tokens. */
function coverOf(token, actor) {
  const grid = token.parent.grid.size;
  const size = actor.system.size ?? 1;
  const center = { x: token.x + ((token.width ?? 1) * grid) / 2, y: token.y + ((token.height ?? 1) * grid) / 2 };
  return { ...markerCorner(center, grid * size), width: size, height: size, sort: TRAP_SORT };
}

/** A trap token is made as big as its region, whichever way it gets on the map. Wired to the `preCreateToken` hook. */
function onTokenPreCreate(token) {
  if (isTrapActor(token.actor)) token.updateSource(coverOf(token, token.actor));
}

/** Traps that were on the map already are put under the other tokens when their scene is shown. Wired to the `canvasReady` hook. */
async function onCanvasReady() {
  if (!isActiveGM()) return;
  const updates = canvas.scene.tokens.filter(token => isTrapActor(token.actor) && token.sort !== TRAP_SORT).map(token => ({ _id: token.id, sort: TRAP_SORT }));
  if (updates.length) await canvas.scene.updateEmbeddedDocuments("Token", updates);
}

/** A token was made: a trap's gets its region. */
async function onTokenCreated(token) {
  if (isActiveGM() && isTrapActor(token.actor)) await makeRegion(token);
}

/** A token moved: a trap's region moves with it. */
async function onTokenUpdated(token, changes) {
  if (isActiveGM() && isTrapActor(token.actor) && movesToken(changes)) await remakeRegion(token);
}

/** A token left the map: its region goes, and a trap actor that was put on the map goes with its last token. */
async function onTokenDeleted(token) {
  if (!isActiveGM()) return;
  await deleteRegionsOfToken(token);
  const actor = game.actors.get(token.actorId);
  if (isTrapActor(actor) && actor.getFlag(FLAGS.scope, FLAGS.placedTrap) === true && !tokenDocsOf(actor).length) await actor.delete();
}

/** Whether the region of a trap's token still names the behavior the trap has. */
const regionIsCurrent = (token) => {
  const rows = trapBehaviorsData(token.actor.system, "").map(({ system }) => system.row).join();
  const regions = regionsOf(token);
  return regions.length === 1 && [...regions[0].behaviors].map(behavior => behavior.system.row).join() === rows;
};

/** A trap actor changed its shape, size or behaviors: the regions of its tokens are made again, but not for an edit inside the behavior (a new region is entered anew by whoever stands in it). */
async function onActorUpdated(actor, changes) {
  if (!isActiveGM() || !isTrapActor(actor) || !changesRegions(changes)) return;
  const reshaped = "shape" in changes.system || "size" in changes.system;
  for (const token of tokenDocsOf(actor)) {
    // A resized token moves, and moving it makes the region again (onTokenUpdated).
    if ("size" in changes.system && token.width !== actor.system.size) await token.update(coverOf(token, actor));
    else if (reshaped || !regionIsCurrent(token)) await remakeRegion(token);
  }
}

/** A trap actor was deleted: its tokens go (Foundry leaves them on the map without an actor), and their regions with them (onTokenDeleted). */
async function onActorDeleted(actor) {
  if (isActiveGM() && isTrapActor(actor)) await deleteTokensOf(actor);
}

/** The knownBy of a trap changed: its tokens are drawn or not drawn for this user again (Foundry works the visibility out only on a perception refresh, and the getter reads who knows the trap, token-visibility.mjs). */
function onKnownChanged(actor, changes) {
  if (!isTrapActor(actor) || !changes.system || !("knownBy" in changes.system)) return;
  for (const placeable of actor.getActiveTokens?.() ?? []) {
    placeable.visible = placeable.isVisible;
    placeable.renderFlags?.set({ refreshState: true });
  }
  canvas.perception?.update({ refreshVision: true, refreshOcclusion: true });
}

/** Log a hook that failed (the hooks run on their own, nobody awaits them). */
const logged = (what, fn) => (...args) => { fn(...args).catch(error => console.error(`Scarmark | ${what} failed`, error)); };

/** Register the hooks that keep the regions of the traps (called when the module loads). */
export function registerTrapHooks() {
  // A trap token is for the GM, the one who placed it and whoever noticed it (docs/TRAPS.md "Who sees it").
  hideTokensWhen(token => isTrapActor(token.actor) && !userSeesTrap(token.actor, game.user));
  Hooks.on("updateActor", onKnownChanged);
  Hooks.on("preCreateToken", onTokenPreCreate);
  registerTrapTooltip();
  Hooks.on("canvasReady", logged("putting the traps under the other tokens", onCanvasReady));
  Hooks.on("createToken", logged("making the region of a trap", onTokenCreated));
  Hooks.on("updateToken", logged("moving the region of a trap", onTokenUpdated));
  Hooks.on("deleteToken", logged("removing the region of a trap", onTokenDeleted));
  Hooks.on("updateActor", logged("making the regions of a trap again", onActorUpdated));
  Hooks.on("deleteActor", logged("removing the tokens of a trap", onActorDeleted));
}
