/**
 * Combat maneuvers, common combat actions and tactics offered by the combat helper dialog (helpers/combat-helper.mjs). Pure data.
 *
 * Names, descriptions and button labels are lang keys: SCARMARK.Maneuvers.<id>.name / .description, SCARMARK.Maneuvers.button.<answer>, SCARMARK.CombatActions.<id>.name / .description / .done and SCARMARK.Tactics.<id>.name / .description. A description may contain placeholders for numbers that live in config (rules/maneuvers.mjs maneuverTextValues).
 *
 * A maneuver is a contest. The attacker rolls `use`; a failed attempt ends there. Otherwise the card ("X attempted to Grapple Y") offers the target its `answers`: each rolls something, or gives in (`roll: null`). The success levels decide (rules/maneuvers.mjs maneuverWinner: the attacker must succeed and roll a higher level; the same level is the defender's), and when the attacker wins, `wins` happens: a status on the target, a Stumble test of the target on a critical success, a line of the chat, or a status taken off the attacker (`release`).
 * A roll is a descriptor that helpers/maneuvers.mjs turns into a roll:
 *   { test: "skill", skill: "unarmed", modifier?: -20 }   a skill test (skill = a SCARMARK.combatSkills key)
 *   { test: "strength" }                                  a STR attribute test
 *   { test: "hook", modifier?: -10 }                      the ASL of the attacker's weapon with a Hook
 *   { defense: "dodge" | "block" }                        a defense roll
 * `requires` hides the maneuver unless the condition holds: { ownStatus } or { weapon: "hook" }.
 * `immovable: { str }`: a target with at least that much current Strength withstands without a roll.
 */
const answer = (id, roll) => ({ id, label: `SCARMARK.Maneuvers.button.${id}`, roll });
const giveIn = answer("giveIn", null);
const maneuver = (id, img, rest) => ({ id, img, name: `SCARMARK.Maneuvers.${id}.name`, description: `SCARMARK.Maneuvers.${id}.description`, ...rest });

export const MANEUVERS = [
  maneuver("grapple", "icons/svg/net.svg", {
    use: { test: "skill", skill: "unarmed" },
    answers: [answer("dodge", { defense: "dodge" }), answer("breakFree", { test: "skill", skill: "unarmed", modifier: -20 }), giveIn],
    wins: { status: "grappled" }
  }),
  // Breaking free of a hold on one's own turn: the state's own -20 is the only penalty. The target is whoever holds the character.
  maneuver("escape", "icons/svg/upgrade.svg", {
    requires: { ownStatus: "grappled" },
    use: { test: "skill", skill: "unarmed" },
    answers: [answer("resist", { test: "skill", skill: "unarmed" }), giveIn],
    wins: { release: "grappled" }
  }),
  maneuver("push", "icons/svg/combat.svg", {
    use: { test: "strength" },
    answers: [answer("resist", { test: "strength" }), giveIn],
    wins: { line: "pushed", stumbleOnCritical: true }
  }),
  maneuver("ram", "icons/svg/shield.svg", {
    immovable: { str: 20 },
    use: { test: "strength" },
    answers: [answer("block", { defense: "block" }), answer("dodge", { defense: "dodge" }), giveIn],
    wins: { status: "prone" }
  }),
  maneuver("trip", "icons/svg/falling.svg", {
    requires: { weapon: "hook" },
    use: { test: "hook", modifier: -10 },
    answers: [answer("block", { defense: "block" }), answer("dodge", { defense: "dodge" }), giveIn],
    wins: { status: "prone" }
  }),
  maneuver("entangle", "icons/svg/trap.svg", {
    use: { test: "skill", skill: "close" },
    answers: [answer("dodge", { defense: "dodge" }), giveIn],
    wins: { status: "entangled" }
  })
];

/**
 * Common combat actions without a roll, on the character itself: `fatigue` rewrites Fatigue once, `removes` takes a status off. One with `removes` is offered only while the character has that status.
 */
export const COMBAT_ACTIONS = [
  { id: "catchBreath", img: "icons/svg/regen.svg", fatigue: -2 },
  { id: "standUp", img: "icons/svg/up.svg", removes: "prone" },
  { id: "untangle", img: "icons/svg/upgrade.svg", removes: "entangled" }
].map(action => ({ ...action, name: `SCARMARK.CombatActions.${action.id}.name`, description: `SCARMARK.CombatActions.${action.id}.description`, done: `SCARMARK.CombatActions.${action.id}.done` }));

/**
 * The tactics listed by the "Show tactics" button of the combat helper dialog. Feint, Power strike and Rapid fire are choices of the attack dialog (config/combat.mjs); here they are text. A tactic with `apply` has a button that puts it into play for the selected token (helpers/tactics.mjs), as a short effect named SCARMARK.Status.tactic.<id>:
 *   changes   the changes of the effect ({ key, type, value })
 *   rounds    how many rounds it lasts (none: until removed)
 *   stance    a defensive stance: it takes away STANCE_REFUSED_DEFENSES and Power strike
 */
const ROLL = "system.rollMods.";
export const TACTICS = [
  { id: "feint" },
  { id: "powerStrike" },
  { id: "rapidFire" },
  { id: "defensiveStance", apply: { changes: [{ key: `${ROLL}attack`, type: "add", value: -20 }, { key: `${ROLL}block`, type: "add", value: 20 }, { key: `${ROLL}dodge`, type: "add", value: 20 }], rounds: 1, stance: true } }
].map(tactic => ({ ...tactic, name: `SCARMARK.Tactics.${tactic.id}.name`, description: `SCARMARK.Tactics.${tactic.id}.description`, effectName: `SCARMARK.Status.tactic.${tactic.id}` }));

/** The defenses a defensive stance takes away. */
export const STANCE_REFUSED_DEFENSES = ["riposte", "counterstrike"];

/** A weapon counts as a polearm (for Trip) when its notes contain this word. */
export const POLEARM_NOTES = /\bpolearm\b/i;
