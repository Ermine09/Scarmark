/** Combat values: shields, armor wear and piercing, outnumbered steps, strike dice, aim and range penalties, clash and round values. Pure data. */

/**
 * Shields (by weapon-item name) allowed to Block a missile. Round/Kite/Heater/Pavise block any velocity; the Buckler adds only against Low-Velocity missiles.
 */
export const RANGED_BLOCK_SHIELDS = {
  always: ["Round Shield", "Kite Shield", "Heater Shield", "Pavise"],
  lowVelocityOnly: ["Buckler"]
};

/**
 * Armor-Piercing detection by NAME (no per-item flag): a weapon/missile whose name matches this pattern HALVES the struck location's Point (piercing) armor on a piercing strike. Extend the alternation to add more AP keywords.
 */
export const ARMOR_PIERCING_NAMES = /bodkin/i;

/** How many pieces a quiver or a bolt case takes. */
export const QUIVER_CAPACITY = 10;

/** Ammunition and its holders told by name (without accents) when no flag says: ballista bolts fit no quiver. */
export const AMMO_NAMES = { arrow: /^sip\b|\barrows?\b/, bolt: /^sipk|\bbolts?\b/, neither: /balist|ballist/ };
export const QUIVER_NAMES = { arrow: /^toulec\b|\bquiver\b/, bolt: /pouzdro na sipky|\bbolt case\b/ };

/**
 * Outnumbered (defense only): the penalty for a number of attackers. Checked in order, the first match wins.
 * `orMore` steps match that many attackers or more; the others need exactly that number (so 2.5 matches nothing).
 */
export const OUTNUMBERED_STEPS = [
  { attackers: 3, orMore: true, penalty: 30 },
  { attackers: 2, orMore: false, penalty: 20 }
];

/** d6 a successful strike rolls: a Critical Success rolls CRITICAL, any other success NORMAL. */
export const STRIKE_DICE = { critical: 3, normal: 2 };

/** Shock Roll target = SHOCK_TARGET_FACTOR x Condition %, capped at ESL_CAP. */
export const SHOCK_TARGET_FACTOR = 2;

/**
 * Catching a wound with armor: from this Wound Level up, a defender may take the blow on the armor of the struck location. It costs ARMOR_CATCH_FATIGUE Fatigue and needs armor of ARMOR_CATCH_MIN_LAYER (Armor I) or above under any outer piece. The wound becomes ARMOR_CATCH_WOUND; the outer piece is destroyed and the armor under it is left with ARMOR_CATCH_DURABILITY[its durability, at most the highest row][Wound Level], 0 when the table has no entry.
 */
export const ARMOR_CATCH_FROM_LEVEL = 4;
export const ARMOR_CATCH_FATIGUE = 1;
export const ARMOR_CATCH_MIN_LAYER = 3;
export const ARMOR_CATCH_WOUND = { aspect: "blunt", level: 1 };
export const ARMOR_CATCH_DURABILITY = { 1: {}, 2: { 4: 1 }, 3: { 4: 2, 5: 1 } };

/** An Armor-Piercing strike divides the struck location's Point armor by this (rounded down). */
export const ARMOR_PIERCING_DIVISOR = 2;

/** A High-Velocity Missile divides the defender's Dodge by this (rounded down). */
export const HIGH_VELOCITY_DODGE_DIVISOR = 2;

/** Combat round upkeep: Fatigue every actor gains, and Wound Levels a heavily bleeding injury gains. */
export const ROUND_FATIGUE = 1;
export const BLEEDING_WL_PER_ROUND = 1;
/** The Wound Levels heavy bleeding gives the moment it starts, before any combat round. */
export const BLEEDING_WL_AT_START = 1;

/** Success-level rank, lowest to highest: used to compare an attack roll with a defense roll. */
export const RANK = { cf: 0, mf: 1, ms: 2, cs: 3 };

/** Combat skills whose strikes take the attacker's Impact modifier (system.mods.impact). */
export const IMPACT_SKILLS = ["close", "unarmed"];

/** How far a 3d6 WQ test must overshoot WQ to destroy the item outright. */
export const WQ_BREAK_MARGIN = 4;

/**
 * Aimed strike options. `zone` is the zone used for the location roll and `penalty` the ASL penalty of aiming at the zone in general (Mid is the general striking area: no penalty).
 * `general` (default true) offers "aim at the zone, roll the location"; a zone with general: false offers only its parts. A `legacy` zone is not offered: it only reads cards posted before 1.4.18 (Disarm, whose penalty is already in the card's ASL).
 * `parts` are the specific body parts the attacker can call in that zone: `types` are the location types that can be struck (one is picked by weight), `side` ("left" or "right", omit for any) narrows a sided type, and `penalty` is the TOTAL ASL penalty of that call (it replaces the zone penalty, it is not added to it).
 * The first part of a zone is the default one. A part whose location the target does not have (a creature has no "chest") falls back to the zone roll.
 */
const CALLED = -20;
const part = (types, side) => (side ? { types, side, penalty: CALLED } : { types, penalty: CALLED });
export const AIM = {
  mid: {
    zone: "medium", penalty: 0,
    parts: {
      torso: part(["chest", "belly"]),
      leftArm: part(["arm"], "left"),
      rightArm: part(["arm"], "right"),
      leftHand: part(["hand"], "left"),
      rightHand: part(["hand"], "right")
    }
  },
  high: {
    zone: "high", penalty: -10,
    parts: {
      head: part(["head"]),
      neck: part(["neck"]),
      leftShoulder: part(["shoulder"], "left"),
      rightShoulder: part(["shoulder"], "right")
    }
  },
  low: {
    zone: "low", penalty: -10,
    parts: {
      leftHip: part(["hip"], "left"),
      rightHip: part(["hip"], "right"),
      leftThigh: part(["thigh"], "left"),
      rightThigh: part(["thigh"], "right"),
      leftShin: part(["shin"], "left"),
      rightShin: part(["shin"], "right")
    }
  },
  disarm: {
    zone: "medium", penalty: -20, general: false, legacy: true,
    parts: {
      rightHand: part(["hand"], "right"),
      leftHand: part(["hand"], "left")
    }
  }
};

/** Chain attacks: the first attack of a turn is free; each further one has this ASL penalty and costs this Fatigue. At most `max` attacks a turn (the player keeps count). Defenses and Opportunity Attacks do not count. Not together with a trick of ATTACK_TRICKS. */
export const CHAIN_ATTACK = { penalty: -20, fatigue: 1, max: 3 };

/**
 * The tricks of the melee attack dialog, one at a time.
 *  penalty         added to the ASL
 *  fatigue         Fatigue the attacker gains, whatever the outcome
 *  impact          added to the weapon's Impact
 *  skills          the combat skills of the weapons it works with (none: every weapon)
 *  notInStance     not from a defensive stance
 *  defenseDivisor  Feint: on a success the defense is divided by this (rounded down), unless a body state already halves the Dodge; a critical success leaves no defense
 */
export const ATTACK_TRICKS = {
  feint: { penalty: -20, defenseDivisor: 2 },
  powerStrike: { penalty: -10, fatigue: 1, impact: 2, skills: ["close", "unarmed"], notInStance: true }
};

/** Rapid fire: the ASL penalty of each of the two shots (each is declared on its own, so each can have its own target); only from a bow, by its rules key (rules/names.mjs isBow): not a crossbow, a sling or a thrown weapon. */
export const RAPID_FIRE = { penalty: -20, bow: /bow/, notBow: /crossbow/ };

/** ASL penalty by range band of a missile attack. */
export const RANGE_PENALTY = { short: 0, medium: -10, long: -20, extreme: -40 };

/** Scarmark: 1 round ~ 1 minute, +ROUND_FATIGUE Fatigue for a combatant in every this-many-th round it has fought. */
export const FATIGUE_ROUND_INTERVAL = 5;

/** Weapon clash and break test (helpers/combat/clash.mjs). */
export const WQ_TEST_FORMULA = "3d6";
/** A blocked missile only makes the shield test when it hit with at least this Impact. */
export const BLOCK_CLASH_MIN_IMPACT = 5;

/** The combat skill a block with a body location (no weapon) rolls against: its ESL plus the actor's melee defense modifier, without the Defense and specialization of a weapon (helpers/combat/lookup.mjs armorBlockDsl). */
export const ARMOR_BLOCK_SKILL = "close";
/** A shield that rolled above its WQ loses this much WQ, never below SHIELD_MIN_WQ (0 is the body-part sentinel). */
export const SHIELD_WEAR_STEP = 1;
export const SHIELD_MIN_WQ = 1;
/** The strike a body part makes when it meets a blow: always Blunt, Impact 0, this many dice. */
export const BODY_PART_STRIKE = { aspect: "blunt", impact: 0, dice: STRIKE_DICE.normal };

/** The aim zone a strike location is rolled in when nothing else is chosen (and the fallback when a location has no weight for the chosen zone). */
export const DEFAULT_AIM_ZONE = "medium";

/** Initiative is rolled anew every round: INITIATIVE_DIE plus the Initiative skill ESL, highest first; a tie goes to the higher effective INITIATIVE_TIE_ATTRIBUTE. */
export const INITIATIVE_DIE = "1d100";
export const INITIATIVE_TIE_ATTRIBUTE = "agl";

/** Outside combat a heavy bleed gains BLEEDING_WL_PER_ROUND Wound Levels every this many seconds of world time. */
export const BLEEDING_SECONDS = 300;
