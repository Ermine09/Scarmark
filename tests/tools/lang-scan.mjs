/**
 * Reports the localization findings of tests/lang-checks.mjs without running the test, so they can be worked through file by file (no dependencies beyond the declared devDependencies).
 *
 *   node tests/tools/lang-scan.mjs                     every finding, grouped by file
 *   node tests/tools/lang-scan.mjs migrate-toxicity    only the files whose path contains that
 *   node tests/tools/lang-scan.mjs --shared            the texts that appear in more than one file, most repeated first
 *   node tests/tools/lang-scan.mjs --dynamic           the format calls the automatic check cannot read, for review by hand
 *
 * A finding is a piece of text a user reads that does not come from a lang key. Exit code 1 when there is at least one, so it can gate a script.
 */

import { hardcodedText, dynamicFormatCalls } from "../support/lang-checks.mjs";

const args = process.argv.slice(2);
const filter = args.find(arg => !arg.startsWith("--"));

if (args.includes("--dynamic")) {
  const calls = dynamicFormatCalls();
  for (const call of calls) console.log(`${call.where}\n  key ${call.key}\n  ${call.why}\n  placeholders: ${call.placeholders.length ? call.placeholders.join(", ") : "none"}`);
  console.log(`\n${calls.length} format call(s) to review by hand`);
  process.exit(0);
}

const found = hardcodedText().filter(hit => !filter || hit.file.includes(filter));

if (args.includes("--shared")) {
  const byText = new Map();
  for (const hit of found) {
    const id = `${hit.where}\u0001${hit.text}`;
    if (!byText.has(id)) byText.set(id, new Set());
    byText.get(id).add(hit.file);
  }
  const shared = [...byText].map(([id, files]) => ({ id, files })).filter(row => row.files.size > 1).sort((a, b) => b.files.size - a.files.size);
  for (const row of shared) {
    const [where, text] = row.id.split("\u0001");
    console.log(`${String(row.files.size).padStart(3)}  [${where}] ${JSON.stringify(text)}`);
    console.log(`     ${[...row.files].map(file => file.split("/").pop()).join(", ")}`);
  }
  console.log(`\n${shared.length} text(s) in more than one file`);
  process.exit(0);
}

let last = "";
for (const hit of found) {
  if (hit.file !== last) { console.log(`\n${hit.file}`); last = hit.file; }
  console.log(`  ${String(hit.line).padStart(5)}  [${hit.where}] ${JSON.stringify(hit.text)}`);
}
console.log(`\n${found.length} finding(s) in ${new Set(found.map(hit => hit.file)).size} file(s)${filter ? ` matching "${filter}"` : ""}`);
process.exit(found.length ? 1 : 0);
