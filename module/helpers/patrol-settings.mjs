/**
 * The patrol style of a token (docs/PATROLS.md "Settings of a token"): the style of its actor is the default and a token may hold its own complete copy in its flag `patrol` (key `settings`), so tokens of one actor patrol differently. Foundry side of rules/patrol-settings.mjs; used by the director, the trap trigger and the token editor.
 */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { PATROL_ACTOR_TYPES } from "../config/index.mjs";
import { patrolSettingsOf, clampSpeed } from "../rules/index.mjs";

/** Whether a token can patrol: its actor is one of PATROL_ACTOR_TYPES (what the actor sheet's Hlídkuje shows is only the tab with the default style). */
export const canPatrol = token => PATROL_ACTOR_TYPES.includes(token?.actor?.type);

/**
 * Whether an actor is ticked "Hlídkuje": its flag `patrolEnabled`, or one of its tokens already patrols (they did before the tick existed).
 *
 * @param {Actor|null|undefined} actor
 * @param {TokenDocument[]} [tokens] the tokens of the actor that count
 */
export const patrolEnabledActor = (actor, tokens = []) => actor?.getFlag?.(SYSTEM_ID, FLAGS.patrolEnabled) === true || tokens.some(token => token?.getFlag?.(SYSTEM_ID, FLAGS.patrol)?.active === true);

/** Whether a token is a guard of the list of patrols: it can patrol and its actor is ticked "Hlídkuje". A token that already patrols (before the tick existed) counts for every token of the same actor on its scene, so the roster never shows a sibling of a walking guard as unticked. */
export const patrolEnabled = token => canPatrol(token) && patrolEnabledActor(token.actor, [token, ...(token.parent?.tokens?.filter?.(other => other !== token && other.actor === token.actor) ?? [])]);

/** The token's own style (its flag), or null while it follows its actor. */
export const ownPatrolSettings = token => token?.getFlag(SYSTEM_ID, FLAGS.patrol)?.settings ?? null;

/** The complete settings a token patrols with: defaults, its actor's style, its own style. */
export const patrolSettings = token => patrolSettingsOf(token?.actor?.system?.patrol, ownPatrolSettings(token));

/** The speed multiplier a token patrols at (its own style, else its actor's, else the default): what the speed sliders show. */
export const patrolSpeedOf = token => clampSpeed(patrolSettings(token).movement.speed);

/**
 * Write values of a token's patrol style where the style lives, in one update: the token's own style when it has one, else its actor's (and so every token of that actor). It takes effect with the guard's next step.
 *
 * @param {TokenDocument} token
 * @param {Record<string, *>} values place in the style (e.g. "movement.speed", "awareness") -> value
 */
async function setStyleValues(token, values) {
  if (ownPatrolSettings(token)) {
    const prefix = `flags.${SYSTEM_ID}.${FLAGS.patrol}.settings.`;
    await token.update(Object.fromEntries(Object.entries(values).map(([path, value]) => [prefix + path, value])));
    return;
  }
  await setActorStyleValues(token?.actor, values);
}

const setStyleValue = (token, path, value) => setStyleValues(token, { [path]: value });

/**
 * Write values into the style of an actor: in place when it has a stored style, else the complete style (the defaults) with the values.
 *
 * @param {Actor|null|undefined} actor
 * @param {Record<string, *>} values
 */
async function setActorStyleValues(actor, values) {
  if (!actor) return;
  const stored = actor._source?.system?.patrol;
  if (stored?.movement) {
    await actor.update(Object.fromEntries(Object.entries(values).map(([path, value]) => [`system.patrol.${path}`, value])));
    return;
  }
  const style = patrolSettingsOf(stored, undefined);
  for (const [path, value] of Object.entries(values)) foundry.utils.setProperty(style, path, value);
  await actor.update({ "system.patrol": style });
}

/** Write one value into the style of an actor. */
export const setActorStyleValue = (actor, path, value) => setActorStyleValues(actor, { [path]: value });

/**
 * Set the speed of a token's patrol, so the slider of the list and the one of the patrol tab are the same value.
 *
 * @param {TokenDocument} token
 * @param {number} speed a multiplier, clamped to the slowest and the fastest speed
 */
export const setPatrolSpeed = (token, speed) => setStyleValue(token, "movement.speed", clampSpeed(speed));

/**
 * Set the random speed of a token's patrol (the range the list shows when the speed is random): both ends clamped, the lower one first.
 *
 * @param {TokenDocument} token
 * @param {number} min a multiplier
 * @param {number} max a multiplier
 */
export async function setPatrolSpeedRange(token, min, max) {
  const [low, high] = [clampSpeed(min), clampSpeed(max)].sort((a, b) => a - b);
  await setStyleValues(token, { "movement.speedMin": low, "movement.speedMax": high });
}

/** The alert level a token patrols at (its own style, else its actor's, else the default). */
export const patrolAwarenessOf = token => patrolSettings(token).awareness;

/**
 * Put a token on an alert level.
 *
 * @param {TokenDocument} token
 * @param {string} level one of AWARENESS_LEVELS
 */
export const setPatrolAwareness = (token, level) => setStyleValue(token, "awareness", level);

/**
 * Give another token a copy of one section of a style: it gets a style of its own with that section replaced and the rest as it was.
 *
 * @param {object} settings the complete settings to copy from
 * @param {TokenDocument} target
 * @param {"movement"|"alert"} section "movement" = speed and walking, "alert" = the alert level and the settings of all three levels
 */
export async function copyStyleSection(settings, target, section) {
  const keys = section === "movement" ? ["movement"] : ["awareness", "profiles", "gaze", "stops"];
  const own = patrolSettings(target);
  await setOwnPatrolSettings(target, { ...own, ...foundry.utils.deepClone(Object.fromEntries(keys.map(key => [key, settings[key]]))) });
}

/**
 * Give a token its own style: the complete settings, replacing any it had (the actor's style no longer applies to it).
 *
 * @param {TokenDocument} token
 * @param {object} settings the complete settings
 */
export async function setOwnPatrolSettings(token, settings) {
  await token.update({ [`flags.${SYSTEM_ID}.${FLAGS.patrol}.settings`]: foundry.utils.deepClone(settings) }, { diff: false });
}

/** Take a token's own style away: it follows its actor again. */
export async function clearOwnPatrolSettings(token) {
  if (!ownPatrolSettings(token)) return;
  await token.update({ [`flags.${SYSTEM_ID}.${FLAGS.patrol}.-=settings`]: null });
}
