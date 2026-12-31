/**
 * The toxicity effect of a consumable: setting the toxicity of a consumable makes an effect on the item that lowers the Vitality of whoever consumes it, and changing the toxicity later keeps that one change in step. Pure: the Foundry side (reading and writing the documents) is foundry/toxicity-effect.mjs.
 */
import { TOXICITY_SKILL, SKILL_MOD_KEY_PREFIX, TOXICITY_EFFECT_SECONDS, TOXICITY_CHANGE_PRIORITY } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { durationSeconds } from "./time.mjs";

const CHANGE_KEY = `${SKILL_MOD_KEY_PREFIX}${TOXICITY_SKILL}`;

/** Whether an effect change is the Vitality penalty of a toxicity. */
export const isToxicityChange = (change) => change?.key === CHANGE_KEY && change.type === "add";

/** Whether an effect is the one the system made from the toxicity (it carries the flag). */
export const isToxicityEffect = (effect) => Boolean(effect?.flags?.[FLAGS.scope]?.[FLAGS.toxicityEffect]);

/**
 * The effect data for an item with a toxicity: `name` is its own name (foundry/toxicity-effect.mjs toxicityEffectName, "<item>-zhoubnost"), -toxicity on Vitality, lasting 3 hours unless the author changes it.
 *
 * @param {{name: string, img?: string, toxicity: number}} item `name` is the name of the effect
 */
export function toxicityEffectData({ name, img, toxicity }) {
  return {
    name,
    img,
    disabled: false,
    transfer: false,
    duration: { value: TOXICITY_EFFECT_SECONDS, units: "seconds" },
    flags: { [FLAGS.scope]: { [FLAGS.toxicityEffect]: true } },
    system: { changes: [{ key: CHANGE_KEY, type: "add", value: -toxicity, priority: TOXICITY_CHANGE_PRIORITY, phase: "initial" }] }
  };
}

/** Whether the author has changed the effect the system made: another length, another or more changes, or switched off. A different value of the Vitality change is the system's own work and does not count. */
export const isEditedToxicityEffect = (effect) => Boolean(effect.disabled)
  || durationSeconds(effect.duration) !== TOXICITY_EFFECT_SECONDS
  || (effect.system?.changes ?? []).length !== 1;

/**
 * What a saved toxicity does to the effects of its item.
 *   create: the toxicity went from 0 to above 0 and the item has no such effect (an effect the author deleted is not made again until the toxicity goes through 0).
 *   update: the toxicity changed and the effect has the Vitality change: `changes` is the whole changes list with only that value replaced.
 *   remove: the toxicity went to 0 (`edited` tells whether the author had changed the effect, so the user can be warned).
 *   none: not a consumable, nothing to do, or the author took the Vitality change out of the effect.
 *
 * @param {{consumable: boolean, was: number, now: number, effects: object[]}} input `effects` are plain effect data with `id`
 */
export function toxicityPlan({ consumable, was, now, effects }) {
  const before = Number(was) || 0;
  const after = Number(now) || 0;
  if (!consumable) return { kind: "none" };
  const managed = effects.find(isToxicityEffect);
  if (!managed) return before === 0 && after > 0 ? { kind: "create" } : { kind: "none" };
  if (after === 0) return { kind: "remove", id: managed.id, edited: isEditedToxicityEffect(managed) };
  const changes = managed.system?.changes ?? [];
  const index = changes.findIndex(isToxicityChange);
  if (index < 0 || changes[index].value === -after) return { kind: "none" };
  return { kind: "update", id: managed.id, changes: changes.map((change, i) => (i === index ? { ...change, value: -after } : change)) };
}
