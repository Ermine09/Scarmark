/** Treating wounds: the aids and what they give, which wound needs which, and what the Physician roll does to the healing time. Pure data. */

/** Each character who helps adds this much to the one who rolls. */
export const HELPER_BONUS = 10;

/**
 * The aids. `bonus` goes onto the roll; of the same aid only one counts, and of the aids of one `group` only one. The players tick the aids they use and keep the stock themselves: they may belong to anybody. `minSkill`: the level the roller needs (without bonuses and penalties).
 */
export const AIDS = {
  bandage:    { label: "SCARMARK.Treatment.aid.bandage", bonus: 5 },
  suture:     { label: "SCARMARK.Treatment.aid.suture", bonus: 5 },
  splint:     { label: "SCARMARK.Treatment.aid.splint", bonus: 5 },
  spirit:     { label: "SCARMARK.Treatment.aid.spirit", bonus: 5 },
  tongs:      { label: "SCARMARK.Treatment.aid.tongs", bonus: 5 },
  healerKit:  { label: "SCARMARK.Treatment.aid.healerKit", bonus: 10, group: "kit" },
  surgeonKit: { label: "SCARMARK.Treatment.aid.surgeonKit", bonus: 20, group: "kit", minSkill: 50 }
};

/** The leech is no aid of the roll: it takes days off the healing of one wound, once. */
export const LEECH_NAMES = ["leech", "volrslieb-leech", "pijavice", "volrsliebska-pijavice"];
export const LEECH_DAYS = 1;

/** A suture set is needed for a cut or stab of this level and up (and for a severed limb), and helps from SUTURE_HELPS_FROM. */
export const SUTURE_NEEDED_FROM = 4;
export const SUTURE_HELPS_FROM = 2;
export const SUTURE_ASPECTS = ["edged", "piercing"];
/** The wounds strong spirit cleans. */
export const SPIRIT_ASPECTS = ["edged", "piercing", "fire"];
/** A splint is needed for a blunt wound of this level and up to one of these parts. */
export const SPLINT_NEEDED_FROM = 3;
export const SPLINT_PARTS = ["arm", "hand", "thigh", "shin", "creatureForeLeg", "creatureHindLeg"];

/** What a strike of a missile leaves to check: a cut or stab of this level and up may hold an arrowhead. */
export const ARROWHEAD_FROM = 3;

/** Treatment outcome -> the share of the days left that the healing gets shorter (negative: longer). Parts of a day are dropped from the change. */
export const TREATMENT_SHARE = { cs: 1 / 2, ms: 1 / 3, mf: 0, cf: -1 / 3 };
