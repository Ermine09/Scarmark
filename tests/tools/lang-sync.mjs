/**
 * Keeps lang/cs.json in step with lang/en.json (no dependencies).
 *
 *   node tests/tools/lang-sync.mjs            report what is out of step, exit 1 when anything is
 *   node tests/tools/lang-sync.mjs --write    add every missing Czech key with the English text as its temporary value
 *
 * English is the canonical source. Every key of en.json must exist in cs.json, except the stored texts of ENGLISH_ONLY (tests/support/lang-rules.mjs), which cs.json leaves out on purpose.
 * A new key is added with the English text, so the interface reads English until Increment 14 translates it. Existing Czech values are never touched, and no key is ever removed: a key cs.json has and en.json does not is reported for a human to decide.
 *
 * New keys are appended at the end of the group they belong to, in the order en.json lists them, so the diff shows only the additions.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, flatten, isEnglishOnly, langFile } from "../support/lang-rules.mjs";

const write = process.argv.includes("--write");
const en = langFile("en");
const cs = langFile("cs");

const added = [];
const emptied = [];

/**
 * Copy into `target` every key `source` has and `target` lacks, keeping the keys target already has in their place.
 * @param {object} source the English group
 * @param {object} target the Czech group, changed in place
 * @param {string} prefix dotted key of the group
 */
function fill(source, target, prefix) {
  for (const [key, value] of Object.entries(source)) {
    const path = `${prefix}${key}`;
    if (value && typeof value === "object") {
      const had = key in target;
      if (!had) target[key] = {};
      fill(value, target[key], `${path}.`);
      // A group of nothing but stored texts (TYPES, the Status names) is not created at all; one that cs.json already had and that is now empty is worth saying.
      if (!Object.keys(target[key]).length) { delete target[key]; if (had) emptied.push(path); }
      continue;
    }
    if (isEnglishOnly(path) || key in target) continue;
    target[key] = value;
    added.push(path);
  }
}

fill(en, cs, "");

const flatEn = flatten(en);
const flatCs = flatten(cs);
const orphans = Object.keys(flatCs).filter(key => !(key in flatEn));
const stored = Object.keys(flatCs).filter(isEnglishOnly);

if (added.length) console.log(`${write ? "added" : "missing in cs.json"}: ${added.length}\n  ${added.join("\n  ")}`);
if (orphans.length) console.log(`in cs.json but not in en.json (decide by hand): ${orphans.length}\n  ${orphans.join("\n  ")}`);
if (stored.length) console.log(`stored text that cs.json must not translate (remove by hand): ${stored.length}\n  ${stored.join("\n  ")}`);
if (emptied.length) console.log(`group left empty and dropped: ${emptied.join(", ")}`);
if (!added.length && !orphans.length && !stored.length) console.log("lang-sync: en.json and cs.json hold the same keys");

if (write && added.length) {
  writeFileSync(join(ROOT, "lang/cs.json"), `${JSON.stringify(cs, null, 2)}\n`, "utf8");
  console.log("lang-sync: lang/cs.json written");
}

process.exit(!write && (added.length || orphans.length || stored.length) ? 1 : 0);
