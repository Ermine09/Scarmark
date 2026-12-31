/** Small helpers shared by the combat modules: the DialogV2 class, L() (the localizer for SCARMARK.CombatAuto keys) and locationName. */

import { ARMOR_LOCATIONS } from "../../config/index.mjs";
import { localizer } from "../i18n.mjs";
import { warn } from "../notify.mjs";

export const { DialogV2 } = foundry.applications.api;

/** Localize a SCARMARK.CombatAuto key (the shared localizer under that prefix). */
export const L = localizer("SCARMARK.CombatAuto");

/** Warn the user with a SCARMARK.CombatAuto key (a toast). */
export const warnCombat = (key) => warn(`SCARMARK.CombatAuto.${key}`);

/** A modifier as a card writes it: "+5" or "&minus;5" (the sign always, the minus as an entity); `gap` goes between the sign and the number. */
export const signed = (value, gap = "") => `${value > 0 ? "+" : "&minus;"}${gap}${Math.abs(value)}`;

/** Display name of a struck or chosen location: the location item's own name, else the localized canonical label of its type. */
export const locationName = (location, locType) => location.name || game.i18n.localize(ARMOR_LOCATIONS[locType]?.label ?? locType);
