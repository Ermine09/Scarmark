// The macros of scripts/ are not linted and not run by the tests (they need Foundry). This only checks that each one compiles as a Foundry script macro (an async function body), so a typo in one is found here and not in a world.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// The finished one-shot macros were retired on 2026-12-05, so every folder of macros is checked as it stands. scripts/tools also holds node tools (.mjs), which the filter on .js leaves out.
const FOLDERS = ["scripts/macros", "scripts/imports", "scripts/games", "scripts/tools"];

test("every macro of scripts/macros, scripts/imports, scripts/games and scripts/tools compiles", () => {
  const broken = [];
  let count = 0;
  for (const folder of FOLDERS) {
    for (const name of readdirSync(join(ROOT, folder)).filter(file => file.endsWith(".js"))) {
      count++;
      try {
        new AsyncFunction(readFileSync(join(ROOT, folder, name), "utf8"));
      } catch (error) {
        broken.push(`${folder}/${name}: ${error.message}`);
      }
    }
  }
  assert.ok(count >= 20, `the scan found the macros (${count})`);
  assert.deepStrictEqual(broken, []);
});

test("every macro export (scripts/macros/*.json, for Import Data in Foundry) holds the same command as its .js file", () => {
  const folder = join(ROOT, "scripts/macros");
  const exports = readdirSync(folder).filter(file => file.endsWith(".json"));
  assert.ok(exports.length >= 3, `the scan found the exports (${exports.length})`);
  for (const name of exports) {
    const { command } = JSON.parse(readFileSync(join(folder, name), "utf8"));
    assert.strictEqual(command.trim(), readFileSync(join(folder, name.replace(/\.json$/, ".js")), "utf8").trim(), name);
  }
});
