/** The flags of this system on an effect given as plain data or as a document. Pure. */
import { FLAGS } from "../constants.mjs";
import { normalizeTag } from "./tags.mjs";
import { EFFECT_TAG_PARENTS } from "../config/effect-tags.mjs";

/** @returns {object} the effect's flags under the system scope ({} when it has none) */
export const effectFlags = (effect) => effect?.flags?.[FLAGS.scope] ?? {};

/** A copy of effect data with one flag of this system set (the other flags stay; the nested objects are new, so the copy can be changed). */
export const withEffectFlag = (data, key, value) => ({ ...data, flags: { ...(data.flags ?? {}), [FLAGS.scope]: { ...effectFlags(data), [key]: value } } });

/** The change list of an effect given as plain data or as a document (V14 keeps it in `system.changes`; older data has it at the top). */
export const changesOf = (effect) => effect?.system?.changes ?? effect?.changes ?? [];

/** Whether an effect is immediate: applying it rewrites the stored values once instead of putting it in Effects. */
export const isImmediateEffect = (effect) => effectFlags(effect)[FLAGS.immediate] === true;

/**
 * The tags of an effect given as plain data or as a document: the ones stored in its flags plus its statuses (the Foundry ids such as "unconscious" or "sleeping"), so a cure that names "unconscious" also finds an effect the token HUD put on. Normalized, no repeats.
 *
 * @returns {string[]}
 */
export const effectTags = (effect) => {
  const own = effectFlags(effect)[FLAGS.tags];
  const statuses = effect?.statuses ? Array.from(effect.statuses) : [];
  return [...new Set([...(Array.isArray(own) ? own : []), ...statuses].map(normalizeTag).filter(Boolean))];
};

/** Tags with the parents they bring ("poison-strong" brings "poison"), each once, the given ones first. */
export const expandEffectTags = (tags) => [...new Set([...(tags ?? []), ...(tags ?? []).flatMap(tag => EFFECT_TAG_PARENTS[tag] ?? [])])];

/** Whether an effect counts as a tag: it carries it, or carries a child of it (written any way: the tag is normalized first). */
export const hasEffectTag = (effect, tag) => expandEffectTags(effectTags(effect)).includes(normalizeTag(tag));
