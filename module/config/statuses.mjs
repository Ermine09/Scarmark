/**
 * Penalties the status effects write into the actor as Active Effect changes (helpers/statuses.mjs builds them). Grappled, Entangled and Prone write none: they are the body states below.
 *  skills:          added to the combat, esoterics and psionic skill mods
 *  incomingMelee:   added to the ASL of melee attacks AGAINST the actor
 *  incomingMissile: added to the ASL of missile attacks AGAINST the actor
 *  defense:         added to every Block, Dodge, Riposte and Counterattack roll
 */
export const STATUS_PENALTIES = {
  pinnedDown: { skills: -30, incomingMelee: 30, incomingMissile: -30 },
  stun: { defense: -30 },
  sleeping: { incomingMelee: 30 }
};

/**
 * The body states (D. 2026-11-29). Their penalties are never added up: with more than one, the worst of each value counts (rules/body-states.mjs).
 *  combat:     added to every skill of the combat category
 *  other:      added to every other skill and psionic talent, except BODY_STATE_EXEMPT_SKILLS
 *  attributes: added to the target of a test of BODY_STATE_ATTRIBUTES
 *  incoming:   added to the ASL of melee and missile attacks AGAINST the actor
 *  move:       what Move is multiplied by
 *  dodgeHalved: Dodge is halved, against a missile halved twice (no Dodge at all is STATUS_REFUSED_DEFENSES)
 */
export const BODY_STATES = {
  grappled: { combat: -20, other: -20, attributes: -20, incoming: 10, move: 0, dodgeHalved: false },
  entangled: { combat: -20, other: -20, attributes: -20, incoming: 10, move: 0, dodgeHalved: true },
  prone: { combat: -30, other: -20, attributes: -20, incoming: 20, move: 0.5, dodgeHalved: true }
};
export const BODY_STATE_ATTRIBUTES = ["str", "sta", "dex", "agl"];
/** Skills (by key) a body state does not touch. */
export const BODY_STATE_EXEMPT_SKILLS = ["vitality"];
/** What a halved Dodge is divided by (rounded down), once in melee and twice against a missile. */
export const BODY_STATE_DODGE_DIVISOR = 2;
/** A character with this status makes no Stumble test: it is on the ground already. */
export const NO_STUMBLE_STATUS = "prone";

/** The skill categories a status effect's skill penalty applies to (the general Skill category is left alone, D. 2026-11-20). */
export const STATUS_SKILL_CATEGORIES = ["combat", "esoterics", "psionic"];

/** What a status does to Move through its effect (the body states: BODY_STATES.move). */
export const STATUS_MOVE = {
  pinnedDown: { type: "override", value: 0 },
  sleeping: { type: "override", value: 0 }
};

/** The defenses a status takes away (the defense buttons of an attack card and the defense dialog refuse them; Ignore is always there): no Riposte in a body state, no Dodge while grappled, no defense at all while pinned down. */
export const STATUS_REFUSED_DEFENSES = {
  grappled: ["dodge", "riposte"],
  entangled: ["riposte"],
  prone: ["riposte"],
  pinnedDown: ["block", "dodge", "riposte", "counterstrike"],
  sleeping: ["block", "dodge", "riposte", "counterstrike"]
};

/** The statuses that cost the turn: when the turn of a combatant comes, the chat says it is lost (with the effects flagged FLAGS.loseAction). */
export const LOSE_TURN_STATUSES = ["stun", "sleeping"];
