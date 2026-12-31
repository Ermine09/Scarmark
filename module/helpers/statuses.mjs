/** Scarmark status effects (Prone, Grappled, Pinned Down, Entangled, Stunned). Pinned Down and Stunned are Active Effect `changes` that write into the actor's `system.mods.*` accumulators (Move: config/statuses.mjs STATUS_MOVE). Prone, Grappled and Entangled carry no changes: they are the body states, read from the actor's statuses (config/statuses.mjs BODY_STATES, rules/body-states.mjs). The defenses a status takes away are refused by the attack card and the defense dialog (STATUS_REFUSED_DEFENSES), the turn a status costs is said in the chat (LOSE_TURN_STATUSES). */
import { STATUS_PENALTIES, STATUS_SKILL_CATEGORIES, STATUS_MOVE } from "../config/index.mjs";

const ADD = 2; // CONST.ACTIVE_EFFECT_MODES.ADD (noted, not changed: later Foundry versions describe changes with a `type` instead of a numeric `mode`)
const MODES = { multiply: 1, override: 5 };
const ch = (key, value, mode = ADD) => ({ key, mode, value: String(value) });
/** The change of Move a status makes, when it makes one. */
const moveChange = (id) => (STATUS_MOVE[id] ? [ch("system.mods.move", STATUS_MOVE[id].value, MODES[STATUS_MOVE[id].type])] : []);

/** The standard status skill hit on every category of STATUS_SKILL_CATEGORIES (Combat and Esoterics, which includes psionic talents; the general Skill category is intentionally untouched for now). Lowering Combat skills lowers ASL and DSL, so this covers attack, defense and skills at once. */
const skillPenalty = (n) => STATUS_SKILL_CATEGORIES.map(category => ch(`system.mods.skills.${category}`, n));

/** The Scarmark statuses, in token-HUD order. */
export const SCARMARK_STATUSES = [
  // Prone, Grappled, Entangled: body states, no changes of their own.
  { id: "prone", name: "SCARMARK.Status.prone", img: "icons/svg/falling.svg", changes: [] },
  { id: "grappled", name: "SCARMARK.Status.grappled", img: "icons/svg/net.svg", changes: [] },
  {
    // Pinned Down: skills -30; melee vs you +30; missile vs you -30.
    id: "pinnedDown",
    name: "SCARMARK.Status.pinnedDown",
    img: "icons/svg/statue.svg",
    changes: [
      ...skillPenalty(STATUS_PENALTIES.pinnedDown.skills),
      ch("system.mods.incomingMelee", STATUS_PENALTIES.pinnedDown.incomingMelee),
      ch("system.mods.incomingMissile", STATUS_PENALTIES.pinnedDown.incomingMissile),
      ...moveChange("pinnedDown")
    ]
  },
  { id: "entangled", name: "SCARMARK.Status.entangled", img: "icons/svg/trap.svg", changes: [] },
  {
    // Stunned: defense -30, lose your action (procedural). mods.defense lowers every defense roll (melee and missile) and nothing else. Uses core's "stun" id so it overrides Foundry's stock Stunned.
    id: "stun",
    name: "SCARMARK.Status.stunned",
    img: "icons/svg/daze.svg",
    changes: [
      ch("system.mods.defense", STATUS_PENALTIES.stun.defense)
    ]
  },
  {
    // Asleep: no defense but Ignore (STATUS_REFUSED_DEFENSES), Move 0, melee attacks against you +30, and the turn is lost. It has the tag "sleeping", which a cure (Hořká sůl, Lapiduch) names.
    id: "sleeping",
    name: "SCARMARK.Status.sleeping",
    img: "icons/svg/sleep.svg",
    changes: [
      ch("system.mods.incomingMelee", STATUS_PENALTIES.sleeping.incomingMelee),
      ...moveChange("sleeping")
    ]
  }
];

/** Merge the Scarmark statuses into CONFIG.statusEffects (once, at init): an id core already ships (e.g. "prone") is overwritten in place and keeps its slot, new ids are appended, other core statuses stay. */
export function registerScarmarkStatusEffects() {
  const byId = new Map((CONFIG.statusEffects ?? []).map(s => [s.id, s]));
  for (const status of SCARMARK_STATUSES) {
    const existing = byId.get(status.id);
    if (existing) Object.assign(existing, status);
    else CONFIG.statusEffects.push(status);
  }
}

/** The shown name of a status effect (a Scarmark one or Foundry's), its id when it is not known. */
export const statusName = (id) => game.i18n.localize(CONFIG.statusEffects?.find(status => status.id === id)?.name ?? id);

/** Whether the actor carries Foundry's defeated status (dead). */
export const isDead = (actor) => Boolean(actor?.statuses?.has(globalThis.CONFIG?.specialStatusEffects?.DEFEATED ?? "dead"));

/** Dead or unconscious: takes no part in a fight. */
export const isDown = (actor) => isDead(actor) || Boolean(actor?.statuses?.has("unconscious"));
