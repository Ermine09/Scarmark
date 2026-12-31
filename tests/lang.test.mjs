// lang/en.json against the code: no key is used that does not exist, no key is left over, cs.json holds the same keys with the same placeholders, and no user-facing text is written in the code.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, isEnglishOnly, flatten, langFile, files } from "./support/lang-rules.mjs";
import { hardcodedText, formatCallProblems } from "./support/lang-checks.mjs";

const en = flatten(langFile("en"));
const cs = flatten(langFile("cs"));

const used = new Set();
const prefixes = new Set();

// module/ and templates/ are the system; scripts/macros/ are the world macros that ship with it and localize their text the same way.
const sources = [
  ...files(join(ROOT, "module"), [".mjs"]),
  ...files(join(ROOT, "templates"), [".hbs"]),
  ...files(join(ROOT, "scripts/macros"), [".js"])
];

for (const file of sources) {
  const text = readFileSync(file, "utf8");

  // Full keys written out: "SCARMARK.Group.key".
  for (const match of text.matchAll(/["'`](SCARMARK\.[A-Z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)*)["'`]/g)) {
    // SCARMARK.ESL_CAP is a config constant, not a key; SCARMARK.WL is a key.
    if (!/^SCARMARK\.[A-Z0-9_]+$/.test(match[1]) || match[1] in en) used.add(match[1]);
  }
  // Keys built at runtime: "SCARMARK.Group." + something, or `SCARMARK.Group.${something}`.
  for (const match of text.matchAll(/["'`](SCARMARK\.[A-Za-z0-9_.]*\.)(?:\$\{|["'`])/g)) prefixes.add(match[1]);

  // Helpers that add a prefix: const T = localizer("SCARMARK.Group"); T("key") or T(`group.${x}`).
  const localizer = text.match(/localizer\(\s*["'](SCARMARK\.[A-Za-z0-9_.]+)["']\s*\)/);
  if (localizer) {
    for (const match of text.matchAll(/\bT\(\s*["']([A-Za-z0-9_.]+)["']/g)) used.add(`${localizer[1]}.${match[1]}`);
    for (const match of text.matchAll(/\bT\(\s*`([A-Za-z0-9_.]*)\$\{/g)) prefixes.add(`${localizer[1]}.${match[1]}`);
  }
  // The item tooltip view model names its lines with SCARMARK.Tooltip keys: add("weightEach", ...), t("yes").
  if (file.replaceAll("\\", "/").endsWith("view/item-tooltip.mjs")) {
    for (const match of text.matchAll(/\b(?:add|t)\(\s*"(\w+)"/g)) used.add(`SCARMARK.Tooltip.${match[1]}`);
  }
  // L("key") in the combat modules is SCARMARK.CombatAuto.key.
  for (const match of text.matchAll(/\bL\(\s*["']([A-Za-z0-9_.]+)["']/g)) used.add(`SCARMARK.CombatAuto.${match[1]}`);
  for (const match of text.matchAll(/\bL\(\s*`([A-Za-z0-9_.]*)\$\{/g)) prefixes.add(`SCARMARK.CombatAuto.${match[1]}`);
}

// Strings that only look like keys: properties of the SCARMARK config object (SCARMARK.armorLocations ...) start in lower case and are excluded above.
const underPrefix = (key) => [...prefixes].some(prefix => key.startsWith(prefix));

test("lang: every key the code uses exists in en.json", () => {
  const missing = [...used].filter(key => !(key in en) && !underPrefix(key) && !Object.keys(en).some(k => k.startsWith(`${key}.`)));
  assert.deepStrictEqual(missing.sort(), []);
});

test("lang: no key in en.json is left over (Foundry's TYPES labels are used by Foundry itself)", () => {
  const leftover = Object.keys(en).filter(key => !key.startsWith("TYPES.") && !used.has(key) && !underPrefix(key));
  assert.deepStrictEqual(leftover.sort(), []);
});

test("lang: cs.json translates no key that en.json does not have", () => {
  assert.deepStrictEqual(Object.keys(cs).filter(key => !(key in en)), []);
});

// English is the canonical source, so a key added to en.json and forgotten in cs.json would silently fall back to English with nothing to say it is pending.
// A key whose Czech translation is not written yet carries the English text (node tests/tools/lang-sync.mjs --write puts it there); docs/archive/LOCALIZATION-AUDIT.md says which keys those are.
test("lang: cs.json holds every key of en.json that is not a stored text", () => {
  const missing = Object.keys(en).filter(key => !isEnglishOnly(key) && !(key in cs));
  assert.deepStrictEqual(missing.sort(), []);
});

// Texts that are stored in a document (names of new documents, status names, TYPES labels): translating one would put Czech into the data. Foundry shows the English text for a key cs.json leaves out.
test("lang: cs.json leaves stored texts in English", () => {
  assert.deepStrictEqual(Object.keys(cs).filter(isEnglishOnly), []);
});

test("lang: placeholders of a Czech text are the same as in the English text", () => {
  const holes = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
  const different = Object.keys(cs).filter(key => holes(cs[key]) !== holes(en[key]));
  assert.deepStrictEqual(different, []);
});

test("lang: html markup of a Czech text is the same as in the English text", () => {
  const tags = (text) => [...String(text).matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map(m => m[1].toLowerCase()).sort().join(",");
  const different = Object.keys(cs).filter(key => tags(cs[key]) !== tags(en[key]));
  assert.deepStrictEqual(different, []);
});

// The guard that keeps the next feature from writing a sentence into a sheet, a dialog or a toast instead of lang/en.json. See tests/support/lang-checks.mjs for what counts and what is left out on purpose.
test("lang: no user-facing text is written in the code", () => {
  const found = hardcodedText().map(h => `${h.file}:${h.line} [${h.where}] ${h.text}`);
  assert.deepStrictEqual(found, []);
});

// A placeholder nothing fills in reaches the player as "{name}", and a value the text does not use is a renamed key nobody noticed.
test("lang: a format call fills in the placeholders its key asks for, and no others", () => {
  assert.deepStrictEqual(formatCallProblems(), []);
});
