/** Potions (docs/POTIONS.md), the pure part: which of a potion's effects are lines for which target, what a dose puts on a target, and when a second dose is a repeat. The Foundry side (the dialogs, the documents) is helpers/potion.mjs. */
import { POTION_TARGETS, POTION_TARGET_KEYS, POTION_KIND_TARGETS, POTION_NO_RESIST_STATUSES, POTION_REACH_SQUARES, POTION_COATABLE_ASPECTS, POTION_POISONING_EFFECT, ON_HIT_DEFAULT_TEST, MIN_WOUND_LEVEL, MAX_WOUND_LEVEL, EFFECT_TARGET_CHARACTER } from "../config/index.mjs";
import { isNaturalWeapon, weaponIsReady } from "./weapon-ready.mjs";
import { FLAGS } from "../constants.mjs";
import { effectFlags } from "./effect-flags.mjs";
import { isToxicityEffect } from "./toxicity.mjs";
import { durationSeconds } from "./time.mjs";
import { foldAccents } from "./names.mjs";
import { resolveOutcome } from "./outcome.mjs";

/** The key a potion is known by when a second dose looks for the first: its name without accents or case. Two potions of one name are one potion. */
export const potionKey = (item) => foldAccents(item?.name).trim();

/** Whether a potion of this kind can be used on this target (POTION_KIND_TARGETS; a kind not listed: on anything). */
export const kindAllowsTarget = (kind, target) => (POTION_KIND_TARGETS[kind] ?? POTION_TARGET_KEYS).includes(target);

/** The targets a potion is ticked for and its kind allows, in the order of POTION_TARGETS. */
export const enabledTargets = (system) => POTION_TARGET_KEYS.filter(key => Boolean(system?.targets?.[key]) && kindAllowsTarget(system?.kind, key));

/** The target an effect of a potion is a line for ("" when it is none: the toxicity effect, or an effect without a target). */
export const lineTarget = (effect) => (isToxicityEffect(effect) ? "" : String(effectFlags(effect)[FLAGS.potionTarget] ?? ""));

/** What an effect of a potion is about: the kind of the target its line is for (a weapon, armor or wound line), else the character (a line for a living creature, the toxicity). The effect sheet offers nothing else on a potion. */
export const lineEffectType = (effect) => POTION_TARGETS[lineTarget(effect)]?.effectType ?? EFFECT_TARGET_CHARACTER;

/** The ids of the effects that follow another line when it ends: they are not put on the target with the rest. */
export const followerIds = (effects) => new Set(effects.map(effect => effectFlags(effect)[FLAGS.followedBy]).filter(Boolean));

/** The lines that go on a target of one kind when the potion is used: switched on, for that target, and not the follower of another line. */
export function linesFor(effects, target) {
  const followers = followerIds(effects);
  return effects.filter(effect => lineTarget(effect) === target && !effect.disabled && !followers.has(effect.id ?? effect._id));
}

/** The effect a line hands over when it ends, or null (none named, or it is no longer there). */
export const followerOf = (effects, line) => {
  const id = effectFlags(line)[FLAGS.followedBy];
  return id ? effects.find(effect => (effect.id ?? effect._id) === id) ?? null : null;
};

/** Whether a line for a living creature is a poisoning (a swallowed poison): it names what a failed test puts on the creature (flag onHitEffect, the poison's injury), so it is no effect of its own; the use offers the test instead. */
export const isPoisonTestLine = (line) => lineTarget(line) === "creature" && Boolean(effectFlags(line)[FLAGS.onHitEffect]);

/**
 * The tests a creature rolls after a dose, its toxicity already on it (the buttons of the potion card, rolled as a poisoned blade's: helpers/combat/poison.mjs rollOnHit). A poison: one per poisoning line, its test and its injury for a failure. Any other potion with toxicity: one Vitality test against the toxicity, whose failure is a potion poisoning (`POTION_POISONING_EFFECT`; while it names nothing, a failure only says so). A potion without toxicity: none.
 *
 * @param {object[]} lines the potion's lines for the creature
 * @param {{victim: string, potionName: string, toxicity: number}} o the uuid of the creature, the potion's name and the toxicity that went on
 * @returns {{victim: string, name: string, test: string, effect: string, potion: boolean}[]} the button payloads; `potion` marks the test against a potion's toxicity
 */
export function doseTests(lines, { victim, potionName, toxicity }) {
  const poisons = lines.filter(isPoisonTestLine).map(line => {
    const scope = effectFlags(line);
    return { victim, name: potionName, test: scope[FLAGS.onHitTest] || ON_HIT_DEFAULT_TEST, effect: scope[FLAGS.onHitEffect], potion: false };
  });
  if (poisons.length || !(Number(toxicity) > 0)) return poisons;
  return [{ victim, name: potionName, test: ON_HIT_DEFAULT_TEST, effect: POTION_POISONING_EFFECT, potion: true }];
}

/**
 * A poison put on a blade carries its toxicity: each on-hit line (the "nese jed" effect) gets the flag onHitToxicity ({value, name}), so the one the strike poisons gets it (helpers/combat/poison.mjs), not the one who coats the blade. Lines are changed in place and returned; no toxicity, no change.
 *
 * @param {object[]} made the effect data of the lines about to go on the weapon
 * @param {number} toxicity the potion's toxicity
 * @param {string} name the potion's name (the toxicity effect is named after it)
 */
export function coatWithToxicity(made, toxicity, name) {
  const value = Number(toxicity) || 0;
  if (value <= 0) return made;
  for (const data of made) {
    const scope = data.flags?.[FLAGS.scope];
    if (scope?.[FLAGS.onHit] === true) scope[FLAGS.onHitToxicity] = { value, name };
  }
  return made;
}

/** Whether a creature with these statuses can fight a potion being poured into it (not when unconscious, asleep or dead). */
export const canResistPotion = (statuses) => ![...(statuses ?? [])].some(status => POTION_NO_RESIST_STATUSES.includes(status));

/**
 * The winner of the fight over a potion, by the rule of every attack (rules/outcome.mjs resolveOutcome): the giver attacks and the one who resists defends without a weapon, so the giver wins only with a success that is strictly better than the other's result; a tie, or a failure, goes to the one who resists. A side that could not roll (no skill) is null: a giver who cannot roll loses, one who resists and cannot roll does not defend.
 *
 * @param {{level: string}|null} giver the giver's roll
 * @param {{level: string}|null} victim the other side's roll
 * @returns {"giver"|"victim"}
 */
export function resistWinner(giver, victim) {
  if (!giver) return "victim";
  return resolveOutcome(giver.level, victim ? "dodge" : "ignore", victim?.level ?? null).attackerStrikes ? "giver" : "victim";
}

/**
 * Whether a blade poison can be put on a weapon: one that cuts or stabs (an edged or a piercing impact: impact -1 is none), at the ready (equipped, carried, not packed: rules/weapon-ready.mjs), and not a part of the body (a fist, a kick, a headbutt).
 *
 * @param {{type: string, system: object}} item
 * @param {boolean} contained whether it is packed in one of the owner's containers
 */
export const coatableWeapon = (item, contained) => item?.type === "weapon"
  && !isNaturalWeapon(item)
  && weaponIsReady(item, contained)
  && POTION_COATABLE_ASPECTS.some(aspect => Number(item.system?.impact?.[aspect]) >= 0);

/**
 * Whether two tokens stand within reach of each other: the gap between their edges, along the farther axis, is less than `reach` squares (1: they touch, diagonals too). Sizes count, so a large creature is reached from any square next to it.
 *
 * @param {{x: number, y: number, w: number, h: number}} a a token's place and size on the canvas (pixels)
 * @param {{x: number, y: number, w: number, h: number}} b
 * @param {number} gridSize the pixels of one square
 * @param {number} [reach] in squares
 */
export function withinReach(a, b, gridSize, reach = POTION_REACH_SQUARES) {
  const gapX = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const gapY = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.max(gapX, gapY) <= (reach - 0.5) * gridSize;
}

/**
 * Who "another creature" can be: the tokens within reach of the user's own token, one per creature (two tokens of one character count once), never the user's own character. Order kept.
 *
 * @param {{actorUuid: string, x: number, y: number, w: number, h: number}|null} own the user's own token (null: the character has none on the scene, so nobody is near)
 * @param {{actorUuid: string|null, x: number, y: number, w: number, h: number}[]} tokens the tokens on the scene the user can see
 * @param {number} gridSize the pixels of one square
 * @param {number} [reach] in squares
 * @returns {object[]} the tokens offered, as they were given
 */
export function nearbyCreatures(own, tokens, gridSize, reach = POTION_REACH_SQUARES) {
  if (!own) return [];
  const seen = new Set([own.actorUuid]);
  return tokens.filter(token => {
    if (!token.actorUuid || seen.has(token.actorUuid) || !withinReach(own, token, gridSize, reach)) return false;
    seen.add(token.actorUuid);
    return true;
  });
}

/**
 * Whether a wound is one the potion may be used on: its cause is among the potion's causes (none ticked: any cause) and its Wound Level is within the potion's range.
 *
 * @param {{woundCauses?: string[], woundMinLevel?: number, woundMaxLevel?: number}} system
 * @param {{system: {aspect?: string, woundLevel?: number}}} wound
 */
export function woundFits(system, wound) {
  const causes = system?.woundCauses ?? [];
  if (causes.length && !causes.includes(wound?.system?.aspect ?? "")) return false;
  const level = Number(wound?.system?.woundLevel) || 0;
  const min = Number.isFinite(Number(system?.woundMinLevel)) ? Number(system.woundMinLevel) : MIN_WOUND_LEVEL;
  const max = Number.isFinite(Number(system?.woundMaxLevel)) ? Number(system.woundMaxLevel) : MAX_WOUND_LEVEL;
  return level >= min && level <= max;
}

/** The keys of the potions whose immediate lines changed a wound for good (they leave no effect to find): kept on the wound, so a second dose of one is a repeat. */
export const appliedKeys = (document) => {
  const keys = effectFlags(document)[FLAGS.potionsApplied];
  return Array.isArray(keys) ? keys : [];
};

/** Whether a dose of the potion `key` on a target is a repeat: an earlier dose left an effect on it, or (a wound) changed it at once. */
export const isRepeatDose = ({ target, holder, effects, key }) => Boolean(heldFrom(effects, key)) || (target === "wound" && appliedKeys(holder).includes(key));

/** The effect of a target (plain data of its effects) that an earlier dose of this potion left, or null. A dose "of the same potion" is found by the key. */
export const heldFrom = (effects, key) => effects.find(effect => effectFlags(effect)[FLAGS.potionSource] === key) ?? null;

/** The wait, in seconds, before a line starts (0 for none). */
export function delaySeconds(line) {
  const minutes = Number(effectFlags(line)[FLAGS.delayMinutes]);
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : 0;
}

/**
 * The data of the effect a line makes on the target: the line itself, switched on, never transferred, about the kind of the target, marked with the potion it came from. A line with a wait starts switched off and says when it starts (the sweep of foundry/effect-expiry.mjs switches it on); one without a wait starts its countdown at `now`. The follower of the line (an effect of the potion, or none) is kept in its own flag as it is, so it needs nothing of the potion when it comes to it.
 *
 * @param {object} line the effect of the potion, as plain data
 * @param {object} how
 * @param {string} how.target the target the line is used on (a key of POTION_TARGETS)
 * @param {string} how.key the key of the potion (potionKey)
 * @param {string} [how.origin] the uuid of the potion
 * @param {number|null} [how.now] the world time now (null: no countdown is stamped)
 * @param {object|null} [how.follower] the effect that follows, as plain data
 * @returns {object}
 */
export function lineEffectData(line, { target, key, origin = null, now = null, follower = null }) {
  const data = structuredClone(line);
  delete data._id;
  delete data.id;
  data.transfer = false;
  data.disabled = false;
  if (origin) data.origin = origin;
  const scope = { ...effectFlags(data) };
  delete scope[FLAGS.potionTarget];
  delete scope[FLAGS.followedBy];
  delete scope[FLAGS.delayMinutes];
  scope[FLAGS.effectType] = POTION_TARGETS[target]?.effectType ?? scope[FLAGS.effectType];
  scope[FLAGS.potionSource] = key;
  if (follower) scope[FLAGS.follower] = followerData(follower, { target, key });
  const wait = delaySeconds(line);
  const seconds = durationSeconds(data.duration);
  if (wait > 0 && now !== null) {
    data.disabled = true;
    scope[FLAGS.startsAt] = now + wait;
  } else if (now !== null) {
    data.start = { ...(data.start ?? {}), time: now };
    if (seconds !== null) scope[FLAGS.expireWorldTime] = now + seconds;
  }
  data.flags = { ...(data.flags ?? {}), [FLAGS.scope]: scope };
  return data;
}

/** The effect data kept inside an effect that ends into it: the follower with its own marks left out (and marked with the potion it came from, so a repeat finds it too), so it is an ordinary effect when it comes. */
export function followerData(effect, { target, key } = {}) {
  const data = structuredClone(effect);
  delete data._id;
  delete data.id;
  data.transfer = false;
  data.disabled = false;
  const scope = { ...effectFlags(data) };
  for (const flag of [FLAGS.potionTarget, FLAGS.followedBy, FLAGS.delayMinutes]) delete scope[flag];
  if (target) scope[FLAGS.effectType] = POTION_TARGETS[target]?.effectType ?? scope[FLAGS.effectType];
  if (key) scope[FLAGS.potionSource] = key;
  data.flags = { ...(data.flags ?? {}), [FLAGS.scope]: scope };
  return data;
}

/** The followers an effect keeps (flag `follower`): one effect's data, or a list of them (a fish that goes off is "Smradlavá" itself and makes the carrier "Páchne"); an empty list when it keeps none. */
export const keptFollowers = (effect) => [effectFlags(effect)[FLAGS.follower]].flat().filter(Boolean);

/** The effect a follower becomes when its turn comes at `now`: the copy kept in the flag of the effect that ended, with its countdown started. */
export function startedFollower(data, now) {
  const copy = structuredClone(data);
  const seconds = durationSeconds(copy.duration);
  const scope = { ...effectFlags(copy) };
  if (now !== null) {
    copy.start = { ...(copy.start ?? {}), time: now };
    if (seconds !== null) scope[FLAGS.expireWorldTime] = now + seconds;
  }
  copy.flags = { ...(copy.flags ?? {}), [FLAGS.scope]: scope };
  return copy;
}

/** What starting a waiting line changes: it is switched on, its countdown starts at the moment it was due (not when the sweep got to it), and the wait is dropped. null when the line is not due yet or is not waiting. */
export function startUpdate(effect, now) {
  const scope = effectFlags(effect);
  const at = Number(scope[FLAGS.startsAt]);
  if (!effect.disabled || !Number.isFinite(at) || at > now) return null;
  const seconds = durationSeconds(effect.duration);
  return {
    disabled: false,
    "start.time": at,
    [`flags.${FLAGS.scope}.${FLAGS.startsAt}`]: null,
    ...(seconds !== null ? { [`flags.${FLAGS.scope}.${FLAGS.expireWorldTime}`]: at + seconds } : {})
  };
}
