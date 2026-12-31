/**
 * Effects with a male and a female form of their name (since 1.4.0): a library effect keeps the male form as its name and the female one in a flag (FLAGS.femaleName). A copy on a woman (a character or an NPC whose gender is female) is named in the female form and remembers the male one (FLAGS.maleName), so it reads right everywhere, Foundry's own windows too; anybody else, and an actor with no gender, has the male form. The library still knows the copy by either form. Pure.
 */
import { FLAGS } from "../constants.mjs";
import { FEMALE_GENDER } from "../config/index.mjs";
import { effectFlags } from "./effect-flags.mjs";
import { REMOVE } from "./removal.mjs";

/** Whether an actor is a woman (its `system.gender`): the texts about her take the female form. */
export const isFemale = (actor) => actor?.system?.gender === FEMALE_GENDER;

/** The female form of an effect's name, "" when it has one form only. */
export const femaleNameOf = (effect) => String(effectFlags(effect)[FLAGS.femaleName] ?? "").trim();

/** The name of an effect as its library has it (the male form): the one a copy in the female form remembers, else its own name. */
export const libraryNameOf = (effect) => effectFlags(effect)[FLAGS.maleName] ?? effect?.name ?? "";

/**
 * The name an effect gets on a bearer of `gender`: the female form for a woman when it has one, the male form for anybody else. Null when the effect already has it.
 *
 * @param {{name?: string, flags?: object}} effect the effect as data
 * @param {string} [gender] the bearer's `system.gender` ("" or missing: none)
 * @returns {null|{name: string, maleName: string|null}} the name and the male name to remember (null: forget it)
 */
export function nameForm(effect, gender) {
  const female = femaleNameOf(effect);
  const male = libraryNameOf(effect);
  if (gender === FEMALE_GENDER && female) return effect.name === female && effectFlags(effect)[FLAGS.maleName] === male ? null : { name: female, maleName: male };
  if (effectFlags(effect)[FLAGS.maleName] === undefined) return null;
  return { name: male, maleName: null };
}

/** `nameForm` as a flat update of the effect (dotted keys, ready for update or updateSource), or null. */
export function nameFormUpdate(effect, gender) {
  const form = nameForm(effect, gender);
  if (!form) return null;
  return { name: form.name, [`flags.${FLAGS.scope}.${FLAGS.maleName}`]: form.maleName ?? REMOVE };
}
