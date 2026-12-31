/** Wound Levels, injuries, vital wounds, healing times and the Stun Test. Pure data. */

/** Wound Level range: the injury catalog knows 1 to MAX_WOUND_LEVEL; 0 means no wound. Amputation sets the highest level. */
export const MIN_WOUND_LEVEL = 1;
export const MAX_WOUND_LEVEL = 6;
export const AMPUTATION_WOUND_LEVEL = MAX_WOUND_LEVEL;

/**
 * Wound Levels an Armor Location can give at its impact thresholds (0 = no wound): 0 to MAX_WOUND_LEVEL.
 * Since 1.0.39 the location stores the Wound Level as a plain number. Macros may read it as SCARMARK.woundLevels.
 */
export const WOUND_LEVELS = Array.from({ length: MAX_WOUND_LEVEL + 1 }, (_, level) => level);

/**
 * Vital wounds: a Dire (WL 5) wound to these locations takes the victim out at once, whatever their Condition, a Devastating (WL 6) one leaves them dying. "out" = knocked out (Condition 0), "dying" = unconscious until stabilised. The same for the head, neck, chest and belly of a humanoid and of a creature.
 */
const VITAL_BY_LEVEL = { 5: "out", 6: "dying" };
export const VITAL_WOUNDS = Object.fromEntries(["head", "neck", "chest", "belly", "creatureHead", "creatureNeck", "creatureChest", "creatureBelly"].map(type => [type, VITAL_BY_LEVEL]));
/** Locations whose amputation is a beheading: the victim dies at once ("dead"). */
export const BEHEADING_LOCATIONS = ["neck", "creatureNeck"];
/** Worse vital state wins: "" < "out" < "dying" < "dead". */
export const VITAL_RANK = { "": 0, out: 1, dying: 2, dead: 3 };

/** The same for a woman: the labels that differ ("vyřazena z boje", "mrtva"). */
export const VITAL_STATES_FEMALE = {
  out: "SCARMARK.Injury.vitalOutF",
  dying: "SCARMARK.Injury.vitalDying",
  dead: "SCARMARK.Injury.vitalDeadF"
};

export const VITAL_STATES = {
  out: "SCARMARK.Injury.vitalOut",
  dying: "SCARMARK.Injury.vitalDying",
  dead: "SCARMARK.Injury.vitalDead"
};

/** The lowest Wound Level that can be vital, and the highest one the table has (the highest Wound Level). */
export const VITAL_MIN_LEVEL = 5;
export const VITAL_MAX_LEVEL = MAX_WOUND_LEVEL;

/**
 * Severity of a Wound Level: the first row whose `max` is at or above the level; anything higher is the top severity (mortal).
 * The labels are INJURY_SEVERITIES.
 */
export const SEVERITY_BY_LEVEL = [
  { max: 1, key: "superficial" },
  { max: 2, key: "light" },
  { max: 3, key: "moderate" },
  { max: 4, key: "severe" },
  { max: 5, key: "dire" }
];
export const SEVERITY_TOP = "devastating";

/**
 * Healing by time (rules/healing.mjs): the days a fresh wound of each Wound Level needs until it is healed. On the way it drops one level after another: 1, 2, 4, 8 and 15 days from level 1 up. A Devastating wound spends DEVASTATING_HOLD_DAYS days as Devastating, then it goes straight to Severe (level 4), so it also takes 30 days.
 */
export const HEAL_DAYS = { 0: 0, 1: 1, 2: 3, 3: 7, 4: 15, 5: 30, 6: 30 };
export const DEVASTATING_HOLD_DAYS = 15;
export const SECONDS_PER_HEAL_DAY = 86400;

/** Injury severity tiers (labels), one per Wound Level. */
export const INJURY_SEVERITIES = {
  superficial: "SCARMARK.Injury.severitySuperficial",
  light: "SCARMARK.Injury.severityLight",
  moderate: "SCARMARK.Injury.severityModerate",
  severe: "SCARMARK.Injury.severitySevere",
  dire: "SCARMARK.Injury.severityDire",
  devastating: "SCARMARK.Injury.severityDevastating"
};

/**
 * Injury catalog: aspect x Wound Level (MIN_WOUND_LEVEL to MAX_WOUND_LEVEL) -> { name, heavyBleeding, amputation }. Macros may read it as SCARMARK.injuryTypes.
 * The final Injury name is "<Location> <name>". `amputation` marks the type as capable of amputation; it only amputates when the struck location also has the Amputate flag.
 */
export const INJURY_TYPES = {
  blunt: {
    1: { name: "Bruise",           heavyBleeding: false, amputation: false },
    2: { name: "Contusion",        heavyBleeding: false, amputation: false },
    3: { name: "Cracked Bone",     heavyBleeding: false, amputation: false },
    4: { name: "Fracture",         heavyBleeding: false, amputation: false },
    5: { name: "Crush",            heavyBleeding: false, amputation: false },
    6: { name: "Shatter",          heavyBleeding: false, amputation: false }
  },
  edged: {
    1: { name: "Superficial Cut",  heavyBleeding: false, amputation: false },
    2: { name: "Light Cut",        heavyBleeding: false, amputation: false },
    3: { name: "Moderate Cut",     heavyBleeding: false, amputation: false },
    4: { name: "Severe Cut",       heavyBleeding: true,  amputation: false },
    5: { name: "Dire Cut",         heavyBleeding: true,  amputation: true  },
    6: { name: "Devastating Cut",  heavyBleeding: true,  amputation: true  }
  },
  piercing: {
    1: { name: "Superficial Stab", heavyBleeding: false, amputation: false },
    2: { name: "Light Stab",       heavyBleeding: false, amputation: false },
    3: { name: "Moderate Stab",    heavyBleeding: false, amputation: false },
    4: { name: "Severe Stab",      heavyBleeding: true,  amputation: false },
    5: { name: "Dire Stab",        heavyBleeding: true,  amputation: false },
    6: { name: "Devastating Stab", heavyBleeding: true,  amputation: false }
  },
  fire: {
    1: { name: "Superficial Burn", heavyBleeding: false, amputation: false },
    2: { name: "Light Burn",       heavyBleeding: false, amputation: false },
    3: { name: "Moderate Burn",    heavyBleeding: false, amputation: false },
    4: { name: "Severe Burn",      heavyBleeding: false, amputation: false },
    5: { name: "Dire Burn",        heavyBleeding: false, amputation: false },
    6: { name: "Devastating Burn", heavyBleeding: false, amputation: false }
  },
  poison: {
    1: { name: "Superficial Poisoning", heavyBleeding: false, amputation: false },
    2: { name: "Light Poisoning", heavyBleeding: false, amputation: false },
    3: { name: "Moderate Poisoning", heavyBleeding: false, amputation: false },
    4: { name: "Severe Poisoning", heavyBleeding: false, amputation: false },
    5: { name: "Dire Poisoning", heavyBleeding: false, amputation: false },
    6: { name: "Devastating Poisoning", heavyBleeding: false, amputation: false }
  },
  disease: {
    1: { name: "Superficial Illness", heavyBleeding: false, amputation: false },
    2: { name: "Light Illness", heavyBleeding: false, amputation: false },
    3: { name: "Moderate Illness", heavyBleeding: false, amputation: false },
    4: { name: "Severe Illness", heavyBleeding: false, amputation: false },
    5: { name: "Dire Illness", heavyBleeding: false, amputation: false },
    6: { name: "Devastating Illness", heavyBleeding: false, amputation: false }
  }
};

/**
 * Stun Test. A wound of these levels to the Head calls for it. It is a d100 against STUN_TARGET plus a bonus for the armor on the Head (rules/armor-layers.mjs stunHeadBonus): a rigid helm (the box of the armor sheet) STUN_RIGID_BONUS, any other armor of layer STUN_SOFT_FROM_LAYER and up STUN_SOFT_BONUS, clothing and natural armor nothing. Fail = Stunned for one round.
 */
export const STUN_WOUND_LEVELS = [3, 4];
export const STUN_TARGET = 50;
export const STUN_RIGID_BONUS = 20;
export const STUN_SOFT_BONUS = 10;
export const STUN_SOFT_FROM_LAYER = 2;
export const STUNNED_DURATION = { value: 1, units: "rounds", expiry: "turnStart" };
