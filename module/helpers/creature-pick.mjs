/**
 * Who something is used on: the character itself or a creature standing next to its token (rules/potions.mjs nearbyCreatures), in one picker (helpers/potion-dialog.mjs). The one answer to every "on whom" question: a potion poured into someone, an item whose action acts on a chosen creature (the "selectedToken" target of an action, helpers/actions/shared.mjs). A player cannot select a token somebody else owns, so nothing here reads the selected tokens.
 */
import { nearbyCreatures } from "../rules/index.mjs";
import { pickForItem } from "./potion-dialog.mjs";
import { localize as t } from "./i18n.mjs";


/** The token of the character on the scene: the one the user has selected, else the first. null when it has none here. */
function ownToken(actor) {
  const mine = (canvas?.tokens?.placeables ?? []).filter(token => token.actor && (token.actor === actor || token.actor.uuid === actor.uuid));
  return mine.find(token => token.controlled) ?? mine[0] ?? null;
}

/** A token as rules/potions.mjs nearbyCreatures reads it: its creature and its place and size in pixels. */
const placeOf = (token) => ({ token, actorUuid: token.actor?.uuid ?? null, x: token.document.x, y: token.document.y, w: token.w, h: token.h });

/** The creatures standing next to the character's token that the user can see (hidden tokens only for the GM). */
function creaturesNear(actor) {
  const own = ownToken(actor);
  if (!own) return { own: null, near: [] };
  const seen = (canvas.tokens.placeables ?? []).filter(token => token !== own && token.actor && (game.user.isGM || (token.visible && !token.document.hidden)));
  return { own, near: nearbyCreatures(placeOf(own), seen.map(placeOf), canvas.grid.size).map(entry => entry.token) };
}

/**
 * Ask who `item` is used on, in one list: the character itself first, then everyone standing next to its token. Always asked, so an item meant for someone else is not used on oneself by mistake.
 *
 * @param {Actor} actor the one who uses the item
 * @param {Item} item shown on top of the picker
 * @param {string} [question] the question above the list
 * @returns {Promise<Actor|null>} the creature picked; null when the dialog was closed
 */
export async function pickCreatureNear(actor, item, question = t("SCARMARK.Potion.pick.whom")) {
  const { own, near } = creaturesNear(actor);
  const self = { value: -1, img: own?.document.texture.src || actor.img, name: actor.name, note: t("SCARMARK.Potion.whomSelf") };
  const others = near.map((token, index) => ({ value: index, img: token.document.texture.src || token.actor.img, name: token.name, note: token.actor.name === token.name ? "" : token.actor.name }));
  const index = await pickForItem(item, question, [{ choices: [self, ...others] }]);
  if (index === null) return null;
  return index < 0 ? actor : near[index]?.actor ?? null;
}
