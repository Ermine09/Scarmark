/** What a client may change of a combat item that is not its own: the GM does it for them (helpers/combat/gm-update.mjs), and only these fields, cleaned. Pure. */
import { wearOnly } from "./armor-wear.mjs";

/**
 * The changes the GM-side handler accepts: `system.broken` (as a boolean), `system.quality` (a whole number) and, for armor whose stored coverage is given, `system.coverage` with nothing but the wear of its locations changed. Anything else is dropped.
 *
 * @param {object} [changes] the update the client asked for
 * @param {object[]} [coverage] the item's stored coverage entries (armor only)
 * @returns {object} the changes to apply, empty when nothing is allowed
 */
export function allowedCombatChanges(changes, coverage) {
  const allowed = {};
  if ("system.broken" in (changes ?? {})) allowed["system.broken"] = !!changes["system.broken"];
  if ("system.quality" in (changes ?? {})) {
    const quality = Math.trunc(Number(changes["system.quality"]));
    if (Number.isFinite(quality)) allowed["system.quality"] = quality;
  }
  if (coverage && "system.coverage" in (changes ?? {})) {
    const worn = wearOnly(coverage, changes["system.coverage"]);
    if (worn) allowed["system.coverage"] = worn;
  }
  return allowed;
}
