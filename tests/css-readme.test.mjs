// css/README.md lists every stylesheet of system.json, in the load order, and the files exist. The load order is the cascade, so the table is the map of it.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const styles = JSON.parse(readFileSync(join(ROOT, "system.json"), "utf8")).styles;
const readme = readFileSync(join(ROOT, "css", "README.md"), "utf8");
const listed = [...readme.matchAll(/^\| \d+[a-z]? \| `([^`]+\.css)` \|/gm)].map(match => `css/${match[1]}`);

test("css/README.md: every stylesheet of system.json is in the table, in the load order", () => {
  assert.deepStrictEqual(listed, styles);
});

test("system.json: every stylesheet exists", () => {
  for (const style of styles) assert.ok(existsSync(join(ROOT, style)), style);
});

test("css: !important only where css/README.md says so", () => {
  const found = styles.filter(style => /!important/.test(readFileSync(join(ROOT, style), "utf8")));
  assert.deepStrictEqual(found, ["css/base/mobile.css"]);
});
