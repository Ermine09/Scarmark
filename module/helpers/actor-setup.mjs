/** What a brand-new actor starts with: default armor locations (its base skills: helpers/skills.mjs baseSkillsOf). */
import { SCARMARK } from "../config.mjs";
import { DEFAULT_LOCATION_PLANS } from "../config/index.mjs";
import { slug } from "../rules/names.mjs";

/** The creation data of one hit location named `name` (an English plan name, shown in the creator's language when the lang file has it), with the canonical aim/injury/risk of its type baked in (the values the location sheet fills from CONFIG.SCARMARK.armorLocations when a Location Type is picked); null for an unknown type. */
function locationItem(name, type, side) {
  const canon = SCARMARK.armorLocations[type];
  if (!canon) return null;
  const key = `SCARMARK.LocationName.${slug(name)}`;
  return {
    name: globalThis.game?.i18n?.has?.(key) ? game.i18n.localize(key) : name,
    type: "armorLocation",
    system: { locationType: type, side, aim: { ...canon.aim }, injury: { ...canon.injury }, risk: { ...canon.risk } }
  };
}

/** Embedded-item creation data for an Actor type's default Armor Locations. Empty for types without a plan. */
export function defaultArmorLocationItems(actorType) {
  const plan = DEFAULT_LOCATION_PLANS[actorType];
  if (!plan) return [];
  // An unknown key is skipped rather than breaking actor creation.
  return plan.map(([name, type, side]) => locationItem(name, type, side)).filter(Boolean);
}

/**
 * The creation data of the hit location of one type and side (the GM's Add roll-down of the Armor tab): named as in the default plans ("Left Arm", in the creator's language), else `fallbackName`.
 *
 * @param {string} type a canonical location type
 * @param {string} side "", "left" or "right"
 * @param {string} fallbackName the name when no plan has this location (a wing, a tentacle)
 */
export function armorLocationItem(type, side, fallbackName) {
  const planned = Object.values(DEFAULT_LOCATION_PLANS).flat().find(([, planType, planSide]) => planType === type && planSide === side);
  return locationItem(planned?.[0] ?? fallbackName, type, side);
}
