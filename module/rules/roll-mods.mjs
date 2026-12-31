/**
 * Roll modifiers: bonuses and penalties that effects give to the target of a d100 roll without changing any stat (an attribute stays 12 when an effect gives +10 to its test). Pure.
 *
 * The accumulators live in `system.rollMods` of an actor (buildRollMods, set up before Active Effects apply, like `system.mods`); an effect change on `system.rollMods.<scope>` adds into it. Every roll of the system adds `actorRollBonus(actor, scopes)` to its target before the cap (helpers/dice, helpers/combat, helpers/actions/rolls.mjs; tests/roll-mods.test.mjs checks that no roll skips it).
 */
import { ROLL_MOD_GROUPS, ROLL_MOD_KEY_PREFIX } from "../config/index.mjs";

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Zeroed roll modifier accumulators: one number per named scope, and the groups `attribute` and `skill` that fill in per attribute key and per skill name when an effect adds to them. */
export function buildRollMods() {
  const mods = { attribute: {}, skill: {} };
  for (const group of ROLL_MOD_GROUPS) for (const scope of group.scopes) mods[scope] = 0;
  return mods;
}

/** The scopes of the test of an attribute: every attribute test, and that attribute. */
export const attributeRoll = (key) => ["allAttributes", `attribute.${key}`];

/** The scopes of the test of a skill: every skill test, and that skill. */
export const skillRoll = (name) => ["allSkills", `skill.${name}`];

/**
 * The bonus (or penalty, negative) the modifiers give to a roll: the modifiers that apply to every roll (`all`) plus those of each of the roll's scopes. Skill names are matched without regard to case.
 *
 * @param {object|undefined} mods the actor's system.rollMods
 * @param {string[]} [scopes] what the roll is: "attack", "attribute.dex", "skill.Stealth" ...
 * @returns {number}
 */
export function rollBonus(mods, scopes = []) {
  if (!mods) return 0;
  let total = number(mods.all);
  for (const scope of scopes) {
    if (scope === "all") continue;
    const dot = scope.indexOf(".");
    if (dot < 0) {
      total += number(mods[scope]);
      continue;
    }
    const wanted = scope.slice(dot + 1).toLowerCase();
    for (const [name, value] of Object.entries(mods[scope.slice(0, dot)] ?? {})) {
      if (name.toLowerCase() === wanted) total += number(value);
    }
  }
  return total;
}

/** The roll bonus of an actor (its effects are already applied to system.rollMods); 0 for no actor. */
export const actorRollBonus = (actor, scopes) => rollBonus(actor?.system?.rollMods, scopes);

/**
 * The changes with every roll modifier made an addition: a roll modifier only ever adds (there is no target to override), so a change on a roll key of another type is turned into an add. Other changes stay as they are.
 *
 * @param {Array<{key?: string, type?: string}>} changes
 */
export const additiveRollChanges = (changes) => (changes ?? []).map(change => (String(change.key ?? "").startsWith(ROLL_MOD_KEY_PREFIX) && change.type !== "add" ? { ...change, type: "add" } : change));
