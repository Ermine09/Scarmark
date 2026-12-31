/** Carrying: who rides on whom. The link is on the token of the carried one (flags CARRY_FLAGS: the id of the carrier token and the mode), so two tokens of one actor are told apart. The links chain: a rider may itself carry riders (x sits on y, y sits on z), never in a loop. */
import { SYSTEM_ID, QUERIES, flagPath } from "../constants.mjs";
import { CARRY_FLAGS } from "../config/index.mjs";
import { bodyWeightKg, carriedWeightKg, tokenAreaOf, gearSummary, gearIsCarried } from "../rules/index.mjs";
import { gmDoes, isActiveGM } from "./gm-relay.mjs";
import { unset } from "./forced-deletion.mjs";

/** The token document an actor stands for on the map: its own (an unlinked token) or its first one. */
const tokenOf = (actor) => actor?.token ?? actor?.getActiveTokens?.(false, true)?.[0] ?? null;

const flag = (token, key) => token.getFlag?.(SYSTEM_ID, CARRY_FLAGS[key]);

/** The tokens of the scene that ride on the carrier token. */
export const ridersOf = (carrierToken) => carrierToken?.parent?.tokens?.filter(token => flag(token, "carrier") === carrierToken.id) ?? [];

/** Every token that sits on the carrier token, directly or on one of its riders; each comes after the one it sits on. */
export function allRidersOf(carrierToken, seen = new Set([carrierToken?.id])) {
  return ridersOf(carrierToken).filter(token => !seen.has(token.id)).flatMap(token => {
    seen.add(token.id);
    return [token, ...allRidersOf(token, seen)];
  });
}

/** What a carried actor weighs in kg: the body (the sheet override or the default of its token size) plus the gear it carries (stored units, converted with unitsPerKg). */
function carriedKgOf(actor, token, unitsPerKg) {
  const size = token ?? actor.prototypeToken;
  const items = actor.items ?? [];
  const gear = gearSummary(items, gearIsCarried(id => items.get?.(id))).total;
  return carriedWeightKg(bodyWeightKg(tokenAreaOf(size), actor.system?.weightOverride), gear / unitsPerKg);
}

/** The passengers of an actor: [{name, mode, kg}] for every token that rides on its token or on one of its riders (empty when it has no token on a scene). Read while the actor prepares its data, so it only reads. */
export function passengersOf(actor, unitsPerKg) {
  const carrier = tokenOf(actor);
  return allRidersOf(carrier).filter(token => token.actor).map(token => ({ name: token.name, mode: flag(token, "mode") ?? "bag", kg: carriedKgOf(token.actor, token, unitsPerKg) }));
}

// ---------- Changing the link (the GM does the writing) ----------

/** The changes that take the link off a token. */
const unlink = () => unset(flagPath(CARRY_FLAGS.carrier), flagPath(CARRY_FLAGS.mode));

/** The place right of the carrier where a character that gets down stands. */
const spotBeside = (carrier) => ({ x: carrier.x + carrier.width * carrier.parent.grid.size, y: carrier.y });

/** The carrier token of a carried token, or null. */
export const carrierOf = (token) => token.parent?.tokens.get(flag(token, "carrier")) ?? null;

/** The tokens a token sits on, from its own carrier down to the one at the bottom of the chain. */
export function ancestorsOf(token) {
  const found = [];
  const seen = new Set([token.id]);
  for (let next = carrierOf(token); next && !seen.has(next.id); next = carrierOf(next)) {
    seen.add(next.id);
    found.push(next);
  }
  return found;
}

/** Whether a character may climb on another: it is not carried already, and the other does not sit on it (no loops). Those who sit on it come along. */
export function mayCarry(rider, carrier) {
  if (!rider || !carrier || rider.id === carrier.id || rider.parent !== carrier.parent) return false;
  return !carrierOf(rider) && !ancestorsOf(carrier).some(token => token.id === rider.id);
}

/** The GM side of a change: a rider gets on a carrier (carrierId and mode: the token sits on the carrier; it is not drawn, see carrying-overlay.mjs, but it is not hidden either, so it keeps its own sight; hidden: false also frees a rider that an older version hid) or gets down (no carrierId: it and those who sit on it, or with wholeStack everybody of its stack, stand beside the bottom one). Returns whether it was done. */
async function applyCarry({ sceneId, riderId, carrierId = null, mode = "bag", wholeStack = false }) {
  const scene = game.scenes.get(sceneId);
  const rider = scene?.tokens.get(riderId);
  if (!rider) return false;
  const options = { scarmarkCarry: true, animate: false };
  if (!carrierId) {
    const bottom = ancestorsOf(rider).at(-1);
    const leaving = wholeStack && bottom ? allRidersOf(bottom) : [rider, ...allRidersOf(rider)];
    // In a row beside the bottom of the stack, so that none lands on another. One write, so no link is left to pull a token along.
    let { x, y } = bottom ? spotBeside(bottom) : rider;
    const updates = leaving.map(token => {
      const update = { _id: token.id, hidden: false, x, y, ...unlink() };
      x += token.width * scene.grid.size;
      return update;
    });
    await scene.updateEmbeddedDocuments("Token", updates, options);
    return true;
  }
  const carrier = scene.tokens.get(carrierId);
  if (!mayCarry(rider, carrier)) return false;
  await rider.update({ hidden: false, x: carrier.x, y: carrier.y, [flagPath(CARRY_FLAGS.carrier)]: carrierId, [flagPath(CARRY_FLAGS.mode)]: mode }, options);
  return true;
}

const askCarry = (rider, change) => gmDoes(applyCarry, QUERIES.setCarry, { sceneId: rider.parent.id, riderId: rider.id, ...change });

/** Put a rider token on a carrier token, or take it down with those who sit on it (no carrier): the GM does it, or is asked to. */
export const setCarry = (rider, carrier = null, mode = "bag") => askCarry(rider, { carrierId: carrier?.id ?? null, mode });

/** Everybody in the stack of a rider gets down. */
export const getDownStack = (rider) => askCarry(rider, { wholeStack: true });

// ---------- Hooks ----------

/** Whether a token update changes the place of the token. */
export const movedBy = (changes) => "x" in changes || "y" in changes;

/** preUpdateToken: a carried token goes where its carrier goes, not by itself (returning false refuses the update). */
function refuseOwnMove(token, changes, options) {
  return !(!options?.scarmarkCarry && carrierOf(token) && movedBy(changes));
}

/** updateToken (the GM client): the riders of a token that moved move with it. */
function followCarrier(token, changes) {
  if (!movedBy(changes) || !isActiveGM()) return;
  for (const rider of ridersOf(token)) rider.update({ x: token.x, y: token.y }, { scarmarkCarry: true, animate: false });
}

/** deleteToken (the GM client): the riders of a deleted carrier stand on its place again. */
function freeRiders(token) {
  if (!isActiveGM()) return;
  for (const rider of ridersOf(token)) rider.update({ hidden: false, ...unlink() }, { scarmarkCarry: true, animate: false });
}

/** updateToken: a token drawn bigger or smaller weighs differently, so its own sheet (the default body weight) and the sheets of those under it (the load) are worked out again. */
function reweighAfter(token, changes) {
  if (!("width" in changes || "height" in changes || changes.texture)) return;
  if (token.actor?.sheet?.rendered) token.actor.sheet.render();
  for (const { actor } of ancestorsOf(token)) {
    if (!actor) continue;
    actor.prepareData();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}

/** After a link changed: carriers (and those that were) work out their load again, and the pictures of the riders are redrawn. */
function refreshAfter(token, changes) {
  if (!changes.flags?.[SYSTEM_ID]) return;
  // Whether a token is drawn depends on the carrying flag (helpers/token-visibility.mjs), which Foundry reads only when it works the visibility out again: a rider that gets down must be shown again at once, a rider that climbs on must go.
  const placeable = token.object;
  if (placeable && !placeable.destroyed) {
    placeable.visible = placeable.isVisible;
    placeable.renderFlags?.set({ refreshState: true });
  }
  canvas.perception?.update({ refreshVision: true, refreshOcclusion: true });
  for (const other of token.parent?.tokens ?? []) {
    if (!other.actor || !(ridersOf(other).length || other.actor.system.load?.passengers)) continue;
    other.actor.prepareData();
    if (other.actor.sheet?.rendered) other.actor.sheet.render();
  }
  for (const placeable of canvas.tokens?.placeables ?? []) Hooks.callAll("scarmarkRidersChanged", placeable);
}

/** Register the hooks and the GM query of carrying (called when the module loads). */
export function registerCarrying() {
  Hooks.once("init", () => { CONFIG.queries[QUERIES.setCarry] = applyCarry; });
  Hooks.on("preUpdateToken", refuseOwnMove);
  Hooks.on("updateToken", followCarrier);
  Hooks.on("updateToken", refreshAfter);
  Hooks.on("updateToken", reweighAfter);
  Hooks.on("deleteToken", freeRiders);
}
