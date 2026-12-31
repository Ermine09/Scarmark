/**
 * Roll modifiers: bonuses and penalties that effects give to the target of a d100 roll without changing any stat (an attribute stays 12 when an effect gives +10 to its test). Pure.
 *
 * The accumulators live in `system.rollMods` of an actor (buildRollMods, set up before Active Effects apply, like `system.mods`); an effect change on `system.rollMods.<scope>` adds into it. Every roll of the system adds `actorRollBonus(actor, scopes)` to its target before the cap (helpers/dice, helpers/combat, helpers/actions/rolls.mjs; tests/roll-mods.test.mjs checks that no roll skips it).
 */
import { slug } from "./names.mjs";
import { isFailure } from "./d100.mjs";
import { changesOf } from "./effect-flags.mjs";
import { ROLL_MOD_GROUPS, ROLL_MOD_KEY_PREFIX, ROLL_OUTCOME_KEY_PREFIX, ROLL_OUTCOMES } from "../config/index.mjs";

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** One zeroed accumulator per named scope, and the groups `attribute` and `skill` that fill in per attribute key and per skill name. */
function zeroedScopes() {
  const mods = { attribute: {}, skill: {} };
  for (const group of ROLL_MOD_GROUPS) for (const scope of group.scopes) mods[scope] = 0;
  return mods;
}

/** Zeroed roll modifier accumulators: one number per named scope, and the groups `attribute` and `skill` that fill in per attribute key and per skill name when an effect adds to them. `always` holds the same per forced outcome, so the change of a forced outcome has a place to add into (the rolls read the effects themselves, forcedOutcome). */
export function buildRollMods() {
  return { ...zeroedScopes(), always: Object.fromEntries(ROLL_OUTCOMES.map(outcome => [outcome, zeroedScopes()])) };
}

/** The scopes of the test of an attribute: every attribute test, and that attribute. */
export const attributeRoll = (key) => ["allAttributes", `attribute.${key}`];

/** The scopes of the test of a skill: every skill test, and that skill. */
export const skillRoll = (...names) => ["allSkills", ...names.map(name => `skill.${name}`)];

/**
 * The bonus (or penalty, negative) the modifiers give to a roll: the modifiers that apply to every roll (`all`) plus those of each of the roll's scopes. Skill names and keys are compared as slugs (rules/names.mjs).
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
    const wanted = slug(scope.slice(dot + 1));
    for (const [name, value] of Object.entries(mods[scope.slice(0, dot)] ?? {})) {
      if (slug(name) === wanted) total += number(value);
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

/** Whether a stored scope (`all`, `attack`, `skill.stealth` ...) is one of the scopes of a roll: `all` is every roll, a skill or attribute is compared as a slug (as rollBonus does). */
function scopeApplies(stored, scopes) {
  if (stored === "all") return true;
  const dot = stored.indexOf(".");
  if (dot < 0) return scopes.includes(stored);
  const group = stored.slice(0, dot);
  const wanted = slug(stored.slice(dot + 1));
  return scopes.some(scope => scope.startsWith(`${group}.`) && slug(scope.slice(group.length + 1)) === wanted);
}

/** Whether a change of a forced outcome is switched on: any value but a number of 0 or less (a row saved before its value was written counts). */
function isOn(value) {
  const text = String(value ?? "").trim();
  return text === "" || !Number.isFinite(Number(text)) || Number(text) > 0;
}

/**
 * The outcome the effects of an actor force on a roll, and the names of the effects that force it. An effect that forces success and one that forces failure on the same roll cancel out: the roll is an ordinary roll.
 *
 * @param {Array<{name?: string, disabled?: boolean, system?: {changes?: object[]}, changes?: object[]}>} effects the effects that apply (an actor's appliedEffects)
 * @param {string[]} [scopes] what the roll is, as for rollBonus
 * @returns {{outcome: "success"|"failure"|null, by: string[]}}
 */
export function forcedOutcome(effects, scopes = []) {
  const by = Object.fromEntries(ROLL_OUTCOMES.map(outcome => [outcome, []]));
  for (const effect of effects ?? []) {
    if (effect.disabled) continue;
    for (const change of changesOf(effect)) {
      const key = String(change.key ?? "");
      if (!key.startsWith(ROLL_OUTCOME_KEY_PREFIX) || !isOn(change.value)) continue;
      const rest = key.slice(ROLL_OUTCOME_KEY_PREFIX.length);
      const dot = rest.indexOf(".");
      const outcome = rest.slice(0, dot);
      if (dot > 0 && by[outcome] && scopeApplies(rest.slice(dot + 1), scopes) && !by[outcome].includes(effect.name)) by[outcome].push(effect.name);
    }
  }
  const forcing = ROLL_OUTCOMES.filter(outcome => by[outcome].length);
  return forcing.length === 1 ? { outcome: forcing[0], by: by[forcing[0]] } : { outcome: null, by: [] };
}

/** The outcome level of a roll with a forced outcome: a failure forced to succeed is an ordinary success, a success forced to fail an ordinary failure; a level already on the forced side, or no forced outcome, stays as it is. */
export function forceLevel(level, outcome) {
  if (outcome === "success" && isFailure(level)) return "ms";
  if (outcome === "failure" && !isFailure(level)) return "mf";
  return level;
}
