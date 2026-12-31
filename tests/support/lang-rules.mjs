/** What the localization test and the localization tools both need: which keys stay English, and how a lang file is read. One copy, so the two can never disagree. */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root, from this file. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Texts that are STORED in a document: the name a new document is created with, a status name, Foundry's own TYPES labels. Translating one would write Czech into the data, so cs.json leaves the key out and Foundry shows the English text.
 * This is not the same as a term that merely reads English in the Czech interface (DUR, ASL, Grapple ...). Those are ordinary cs.json entries whose Czech value is the English word; docs/archive/LOCALIZATION-AUDIT.md says which and why.
 */
export const ENGLISH_ONLY = [
  /^TYPES\./,
  /^SCARMARK\.Status\./,
  /^SCARMARK\.(ArmorLocation|Armor|Container|Effect|Gear|Injury|Invocation|Missile|Psionic|Spell|Weapon)\.new$/,
  /^SCARMARK\.(Gear\.newRune|Trait\.newPhysical|Trait\.newPsyche)$/
];

/** Whether a key is a stored text that cs.json must leave out. */
export const isEnglishOnly = (key) => ENGLISH_ONLY.some(pattern => pattern.test(key));

/** A lang object as a flat map of dotted key -> text. */
export function flatten(object, prefix = "") {
  const out = {};
  for (const [key, value] of Object.entries(object)) {
    if (value && typeof value === "object") Object.assign(out, flatten(value, `${prefix}${key}.`));
    else out[`${prefix}${key}`] = value;
  }
  return out;
}

/** lang/<lang>.json, parsed. */
export const langFile = (lang) => JSON.parse(readFileSync(join(ROOT, `lang/${lang}.json`), "utf8"));

/** Every file below a directory whose name ends in one of `ext`, sorted, absolute paths. */
export function files(dir, ext) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path, ext));
    else if (ext.some(e => name.endsWith(e))) out.push(path);
  }
  return out;
}
