/**
 * A lit light source put down on the map, the GM's side (the world macros Drop a Candle, Drop a Torch and Drop a Lantern). A player may not create tokens, so the player's client asks the active GM through the user query dropLight (helpers/gm-relay.mjs), which puts the token of the "dropped ..." container actor where the carrier's token stands. What the carrier loses (the item and the light of the token) the macro changes itself: the player owns those. Every answer is { ok: true, name } or { ok: false, reason }.
 */
import { QUERIES } from "../constants.mjs";
import { LIGHT_DROP_ACTORS } from "../config/index.mjs";
import { slug, rulesName } from "../rules/index.mjs";
import { documentFor, askerOf, refusal, asPlayer } from "./gm-relay.mjs";

/** The container actor of a dropped light: the one of the world, else it is imported from the first compendium that has it; null when there is none. */
async function lightActor(names) {
  const wanted = new Set(names.map(slug));
  const matches = (entry) => [entry.name, rulesName(entry)].some(name => wanted.has(slug(name)));
  const world = game.actors.find(actor => actor.type === "container" && matches(actor));
  if (world) return world;
  for (const pack of game.packs.filter(entry => entry.documentName === "Actor")) {
    const found = (await pack.getIndex({ fields: ["flags.world.smCsOriginal"] })).find(matches);
    if (found) return game.actors.importFromCompendium(pack, found._id);
  }
  return null;
}

/**
 * Put the token of a dropped light on the spot of a token (GM side), centred on it. Refused: an unknown kind of light, a token that is not there, a user who does not own the character of the token, no actor of that light anywhere.
 *
 * @param {{ tokenUuid: string, light: "candle"|"torch"|"lantern" }} payload
 */
export async function dropLight(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user || !Object.hasOwn(LIGHT_DROP_ACTORS, payload.light)) return refusal("failed");
  const carrier = await documentFor(payload.tokenUuid, document => document?.documentName === "Token");
  if (!carrier.actor?.testUserPermission(user, "OWNER")) return refusal("notYours");
  const actor = await lightActor(LIGHT_DROP_ACTORS[payload.light]);
  if (!actor) return refusal("notFound");
  const scene = carrier.parent;
  const size = scene.grid.size;
  const x = Math.round(carrier.x + ((carrier.width - (actor.prototypeToken?.width ?? 1)) * size) / 2);
  const y = Math.round(carrier.y + ((carrier.height - (actor.prototypeToken?.height ?? 1)) * size) / 2);
  const level = carrier.level ? { level: carrier.level } : {};
  const token = (await actor.getTokenDocument({ x, y, ...level })).toObject();
  await scene.createEmbeddedDocuments("Token", [token]);
  return { ok: true, name: token.name };
}

/** The request as the macros make it (game.scarmark.dropLight): a GM's client does it at once, anybody else asks the active GM (null when no GM could, the user is told). */
export const requestDropLight = asPlayer(dropLight, QUERIES.dropLight);
