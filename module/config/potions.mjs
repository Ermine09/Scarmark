/** Potions (item type "potion", docs/POTIONS.md): what kinds there are and what one can be used on. Pure data. */
import { EFFECT_TARGET_CHARACTER } from "./actions.mjs";

/** The kinds of potion: the categories of the guide (Průvodce lektvary). Only a label for the lists and the sheet; no rule hangs on it. */
export const POTION_KINDS = {
  potion: "SCARMARK.Potion.kind.potion",
  poison: "SCARMARK.Potion.kind.poison",
  narcotic: "SCARMARK.Potion.kind.narcotic",
  drink: "SCARMARK.Potion.kind.drink",
  pyrotechnic: "SCARMARK.Potion.kind.pyrotechnic"
};
export const POTION_KIND_DEFAULT = "potion";

/**
 * What a potion can be used on. `effectType` is the kind of effect its lines are (config/actions.mjs EFFECT_TARGET_TYPES: it decides the stats an effect line can change); `itemTypes` are the item types of the character the player picks from (none for the character itself). A "creature" is any living creature for now; a person gets the note of the potion in the chat.
 */
export const POTION_TARGETS = {
  creature: { label: "SCARMARK.Potion.target.creature", heading: "SCARMARK.Potion.group.creature", effectType: EFFECT_TARGET_CHARACTER, itemTypes: [] },
  weapon: { label: "SCARMARK.Potion.target.weapon", heading: "SCARMARK.Potion.group.weapon", effectType: "weapon", itemTypes: ["weapon"] },
  armor: { label: "SCARMARK.Potion.target.armor", heading: "SCARMARK.Potion.group.armor", effectType: "armor", itemTypes: ["armor"] },
  wound: { label: "SCARMARK.Potion.target.wound", heading: "SCARMARK.Potion.group.wound", effectType: "wound", itemTypes: ["injury"] }
};
export const POTION_TARGET_KEYS = Object.keys(POTION_TARGETS);

/** What each kind of potion can be used on (rules/potions.mjs kindAllowsTarget): the sheet greys out the other ticks and a use never offers them, so a tick left from another kind does nothing. A kind not listed (the pyrotechnics) can be used on anything. */
export const POTION_KIND_TARGETS = {
  potion: ["creature", "wound", "armor"],
  poison: ["creature", "weapon"],
  narcotic: ["creature"],
  drink: ["creature"]
};

/** A creature with one of these statuses cannot resist a potion poured into it: nobody is asked. */
export const POTION_NO_RESIST_STATUSES = ["unconscious", "sleeping", "dead"];

/** The skill the giver and the one who resists roll against each other when a potion is forced on a creature. */
export const POTION_RESIST_TEST = "skill:Unarmed Combat";

/** How near another creature must stand to be given a potion, in squares between the edges of the tokens: 1 is right next to it (diagonals too). */
export const POTION_REACH_SQUARES = 1;

/** The damage aspects of a weapon a blade poison can be put on (rules/potions.mjs coatableWeapon): it cuts or stabs. */
export const POTION_COATABLE_ASPECTS = ["edged", "piercing"];

/** What a failed Vitality test against the toxicity of a potion that is not a poison puts on the creature: the uuid of an injury (or a library effect), "otrava z lektvarů". Not made yet: while empty, the failure only says so on the chat. */
export const POTION_POISONING_EFFECT = "";
