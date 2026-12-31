/**
 * The effect library: every standalone Active Effect compendium of this system and of the world (alcohol, hangovers, potion sickness, combat poisonings, outnumbered ...). The Add button of the actor Effects tab lists them, and picking one puts a stamped copy on the actor - the same stamp Consume uses.
 */
import { FLAGS, QUERIES } from "../constants.mjs";
import { durationSeconds, isImmediateEffect, withEffectFlag, itemKindOf } from "../rules/index.mjs";
import { rewriteDocument } from "./rewrite.mjs";
import { placeEffect } from "./effect-picks.mjs";
import { doOrAskGM } from "./gm-relay.mjs";
import { warn } from "./notify.mjs";
import { libraryGroups } from "./packs.mjs";
import { currentWorldTime } from "./world-time.mjs";


/**
 * Turn effect data into the copy that goes on an actor: enabled, not transferred, with the countdown started at `now` and the expiry stamp, which does not depend on a calendar (the sweep in foundry/effect-expiry.mjs reads the stamp). Pure: returns a new object.
 */
export function stampEffectData(source, { now = null, origin = null } = {}) {
  const data = structuredClone(source);
  delete data._id;
  data.disabled = false;
  data.transfer = false;
  if (origin) data.origin = origin;
  // It starts now: a start or an end the source has already (a trap's own effect) is not its own.
  if (now !== null) data.start = { time: now };
  if (data.duration?.expired) data.duration.expired = false;
  const seconds = durationSeconds(data.duration);
  if (now !== null && seconds !== null) {
    data.flags = data.flags ?? {};
    data.flags[FLAGS.scope] = { ...(data.flags[FLAGS.scope] ?? {}), [FLAGS.expireWorldTime]: now + seconds };
  }
  return data;
}

/**
 * The effect packs of this system and of the world : [{ label, entries: [{ uuid, name, img }] }], packs and entries sorted by name. A world compendium of the same name as a system one adds its entries to the group and wins on a name clash; a world compendium with no system counterpart is a group of its own (helpers/packs.mjs). Packs the user may not see are left out.
 */
export function listEffectLibrary() {
  return libraryGroups("ActiveEffect");
}

/** The injuries of the Item compendiums and the world that are poisonings (cause poison), in groups like the effect library: what a failed on-hit test can put on the target instead of an effect (helpers/combat/poison.mjs). */
export function listPoisonInjuries() {
  return libraryGroups("Item", { accept: index => index.type === "injury" && index.system?.aspect === "poison", fields: ["type", "system.aspect"] });
}

/** Create an effect on a document; returns it. */
async function createEffect(document, data) {
  const [created] = await document.createEmbeddedDocuments("ActiveEffect", [data]);
  return created ?? null;
}

/**
 * Apply effect data to a character or item the way the effect says: an ongoing effect is put in Effects, an immediate one rewrites the stored values once (helpers/rewrite.mjs) and leaves nothing behind. On a character, the player is first asked what the effect is about when it says "of your choice", and an item effect goes on the item of the character the player picks (helpers/effect-picks.mjs).
 *
 * @returns {Promise<boolean>} whether something was applied (false too when a pick dialog was closed)
 */
export async function applyEffect(document, data) {
  if (!document.isOwner) return applyForeign(document, data);
  const placed = document.documentName === "Actor" ? await placeEffect(document, data) : { document, data };
  if (!placed) return false;
  if (isImmediateEffect(placed.data)) return (await rewriteDocument(placed.document, placed.data)) > 0;
  return Boolean(await createEffect(placed.document, placed.data));
}

/**
 * applyEffect on a creature the user does not own (another player's character, an NPC, picked by helpers/creature-pick.mjs): the user still answers "of your choice", then the active GM puts the effect on, as it puts on a potion poured into someone (query potionApply, helpers/potion.mjs handlePotionApply). An item effect cannot go on an item of somebody else (the user cannot pick or split it): refused, and the user is told.
 */
async function applyForeign(document, data) {
  if (document.documentName !== "Actor" || itemKindOf(data)) {
    warn("SCARMARK.Action.noPermission", { actor: document.name });
    return false;
  }
  const placed = await placeEffect(document, data);
  if (!placed) return false;
  return doOrAskGM(document, () => (isImmediateEffect(placed.data) ? rewriteDocument(document, placed.data) : createEffect(document, placed.data)), QUERIES.potionApply, { uuid: document.uuid, effects: [placed.data] });
}

/** Put a library effect on an actor (see applyEffect), stamped as the library stamps its effects. Returns whether it was applied, or null when the uuid no longer resolves. */
export async function applyLibraryEffect(actor, uuid) {
  const entry = await fromUuid(uuid);
  return entry ? applyEffect(actor, stampEffectData(entry.toObject(), { now: currentWorldTime(), origin: entry.uuid })) : null;
}

/** Put a plain copy of a library effect on a document (an item keeps it as part of its definition, so the copy is not stamped or started, and does not transfer to the owner). The copy remembers where it came from. Returns the created effect, or null when the uuid no longer resolves. */
export async function copyLibraryEffect(document, uuid) {
  const effect = await fromUuid(uuid);
  if (!effect) return null;
  const data = withEffectFlag(effect.toObject(), FLAGS.librarySource, uuid);
  delete data._id;
  data.transfer = false;
  return createEffect(document, data);
}
