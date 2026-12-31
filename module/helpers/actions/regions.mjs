/** The "place a saved region" action: a region kept in the regions compendium is put on the map, centered on the place something was put down at (the "placed" trigger: the token of a dropped container) or, with none, on the token of the one who acts. */
import { ACTION_RESULTS, REGION_ITEM_TYPE } from "../../config/index.mjs";
import { FLAGS } from "../../constants.mjs";
import { listRegionLibrary, requestPlaceRegion } from "../regions.mjs";
import { addCard, refuse, REFUSED, DONE, SKIPPED } from "./shared.mjs";
import { resolveEntry } from "./entries.mjs";

/** The middle of a token on the scene that is shown, as { sceneId, x, y, level }, or null when there is none. */
const pointOf = (token) => (token && canvas.scene ? { sceneId: canvas.scene.id, x: token.center.x, y: token.center.y, level: canvas.level?.id ?? null } : null);

/** Where the one who acts stands on the scene that is shown, or null when they have no token here. */
const standingPoint = (actor) => pointOf(actor?.getActiveTokens?.()[0]);

/** The place-a-saved-region action: puts the region of the chosen library entry on the map (where the item was placed, else where its owner stands) and records it in the run. Refused (with a notice) when the entry is missing. */
export async function addRegionAction({ item, run, place }, action, actor) {
  const entry = await resolveEntry(item, action, action.regionEntry, listRegionLibrary);
  if (!entry || entry.documentName !== "Item" || entry.type !== REGION_ITEM_TYPE) return refuse("SCARMARK.Region.entryMissing", { item: item.name });
  // Where: the place it was set off at (a container put on the map); a chest that is opened (its own token on this scene), once only, for every player that opens it would make another; else where the one who acts stands.
  const ownToken = place ? null : pointOf(item.getActiveTokens?.()[0]);
  if (ownToken) {
    for (const uuid of item.getFlag?.(FLAGS.scope, FLAGS.regions) ?? []) if (await fromUuid(uuid)) return SKIPPED;
  }
  const point = place ?? ownToken ?? standingPoint(actor);
  if (!point) return refuse("SCARMARK.Region.noPoint");
  // A region made for something that stands on the map belongs to it and goes when it goes.
  const answer = await requestPlaceRegion({ entryUuid: entry.uuid, ...point, ownerUuid: place || ownToken ? item.uuid : null });
  if (!answer) return REFUSED;   // the GM relay has told the user
  if (!answer.ok) return refuse(`SCARMARK.Region.refused.${answer.reason}`);
  addCard(run, ACTION_RESULTS.regionPlaced, { region: answer.name });
  return DONE;
}
