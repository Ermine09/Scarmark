/**
 * Saved regions, the GM's side: the regions compendium (items of type region, data/item-region.mjs), and making a region from one at a point of a scene. A region made for something on the map (a dropped item's container) is remembered by that actor and goes with it. The GM's client does the work (helpers/gm-relay.mjs); answers are { ok: true, ... } or { ok: false, reason }.
 */
import { FLAGS, PACKS, QUERIES } from "../constants.mjs";
import { regionDataAt, regionConfigFromSystem } from "../rules/index.mjs";
import { REGION_ITEM_TYPE } from "../config/index.mjs";
import { listEntries } from "./packs.mjs";
import { documentFor, inTurn, askerOf, refusal, asPlayer } from "./gm-relay.mjs";
import { warn } from "./notify.mjs";

/** The saved regions the user can see (the system compendium "regions" and a world compendium of the same name), sorted by name. */
export const listRegionLibrary = () => listEntries(PACKS.regions, "Item");

/** The configuration a saved region keeps (what regionDataAt makes a region from), or null for something that is not a saved region. */
export const regionConfigOfEntry = (entry) => (entry?.type === REGION_ITEM_TYPE && entry.system ? { ...regionConfigFromSystem(entry.system), name: entry.name } : null);

/** Remember that `owner` has this region, so it goes when the owner goes. */
async function remember(owner, regionUuid) {
  const own = owner.getFlag(FLAGS.scope, FLAGS.regions) ?? [];
  await owner.setFlag(FLAGS.scope, FLAGS.regions, [...own, regionUuid]);
}

/**
 * Make a region on a scene from a saved entry, centered on a point. Used by the request below and by editing an entry.
 *
 * @param {Scene} scene
 * @param {Item} entry the saved region
 * @param {{x: number, y: number}} center
 * @param {{level?: string|null, owner?: Actor|null}} [options] the level of the scene, and the actor the region is made for
 * @returns {Promise<Region|null>} null when the entry keeps no configuration
 */
async function regionFromEntry(scene, entry, center, { level = null, owner = null } = {}) {
  const config = regionConfigOfEntry(entry);
  if (!config) return null;
  const [region] = await scene.createEmbeddedDocuments("Region", [regionDataAt(config, center, level && scene.levels?.get?.(level) ? level : null)]);
  if (region && owner) await remember(owner, region.uuid);
  return region ?? null;
}

/** Place a saved region on a scene (GM side). Refused: an entry that is not a saved region, a scene or a point that does not exist. */
export async function placeRegion(payload = {}, options) {
  const user = askerOf(options, payload);
  if (!user) return refusal("failed");
  const entry = await documentFor(payload.entryUuid, document => document?.documentName === "Item" && document.type === REGION_ITEM_TYPE);
  const scene = game.scenes.get(payload.sceneId);
  if (!scene || !Number.isFinite(payload.x) || !Number.isFinite(payload.y) || !regionConfigOfEntry(entry)) return refusal("cannotPlace");
  return inTurn("regions", async () => {
    const owner = payload.ownerUuid ? await fromUuid(payload.ownerUuid) : null;
    try {
      const region = await regionFromEntry(scene, entry, { x: payload.x, y: payload.y }, { level: payload.level ?? null, owner: owner?.documentName === "Actor" ? owner : null });
      return region ? { ok: true, name: entry.name, regionUuid: region.uuid } : refusal("cannotPlace");
    } catch (error) {
      console.warn("Scarmark | placing a saved region failed", error);
      return refusal("failed");
    }
  });
}

/** The request as a player's client makes it (null when no GM is there, the player is told). */
export const requestPlaceRegion = asPlayer(placeRegion, QUERIES.placeRegion);

/** Delete the regions that were made for an actor that is gone (GM side). */
export async function deleteRegionsOf(actor) {
  for (const uuid of actor.getFlag?.(FLAGS.scope, FLAGS.regions) ?? []) {
    try {
      await (await fromUuid(uuid))?.delete();
    } catch (error) {
      console.warn("Scarmark | removing the region of a removed actor failed", error);
    }
  }
}

/**
 * Edit a saved region: a working copy of it is put on the scene that is shown, in the middle of the view, with its own dialog open (shapes, behaviors and their actions are edited there as for any region). "Save to compendium" in that dialog then writes it back into this entry without asking and removes the copy (helpers/save-to-compendium.mjs saveRegionToCompendium). GM only.
 */
export async function editRegionEntry(entry) {
  const scene = canvas?.scene;
  if (!scene) {
    warn("SCARMARK.Region.editNoScene");
    return null;
  }
  const region = await regionFromEntry(scene, entry, { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y });
  if (!region) {
    warn("SCARMARK.Region.refused.cannotPlace");
    return null;
  }
  await region.setFlag(FLAGS.scope, FLAGS.editing, entry.uuid);
  region.sheet.render({ force: true });
  ui.notifications.info(game.i18n.format("SCARMARK.Region.editStarted", { name: entry.name }));
  return region;
}

