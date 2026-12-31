/** The names of the library effects (rules/effect-names.mjs): the entries of every effect compendium of the system and of the world, read from the indexes Foundry keeps loaded, so a hook can check a name at once. */
import { entriesNamed, libraryNameOf } from "../rules/index.mjs";
import { ownPacks, packEntryUuid } from "./packs.mjs";

/** The effect compendiums whose names must be unique together: every ActiveEffect pack of this system and of the world. */
export const effectPacks = () => ownPacks("ActiveEffect", { visible: false });

/** Every entry of those compendiums as { uuid, name, pack } (the pack is the CompendiumCollection). */
const libraryEffectEntries = () => effectPacks().flatMap(pack => Array.from(pack.index ?? [], entry => ({ uuid: entry.uuid ?? packEntryUuid(pack, entry._id), name: entry.name, pack })));

/** The library entries named `name`, other than `except` (a uuid). */
export const libraryEffectsNamed = (name, except = "") => entriesNamed(libraryEffectEntries(), name, except);

/** The library effect an effect has its name from (rules/effect-names.mjs: one name, one library effect), or null. */
export const libraryEffectOf = (effect) => libraryEffectsNamed(libraryNameOf(effect?._source ?? effect))[0] ?? null;
