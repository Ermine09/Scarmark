// Sejmi elfa needs Foundry to run (its window, shot and challenge parts cannot run in a test), so this proves the one thing that can be proved outside it: every name it imports from the system really is exported there. A cleanup that moves or removes an export otherwise shows only in Foundry, as "doesn't provide an export named".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import "./support/foundry-stub.mjs";

const folder = path.resolve(import.meta.dirname, "../scripts/games/sejmi-elfa");
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g;

test("every name Sejmi elfa imports from the system or from its own files is exported there", async () => {
  const checked = [];
  for (const file of fs.readdirSync(folder).filter(name => name.endsWith(".mjs"))) {
    const source = fs.readFileSync(path.join(folder, file), "utf8");
    for (const [, names, from] of source.matchAll(IMPORT)) {
      const target = path.resolve(folder, from);
      // The system's files load here (with the Foundry stub); Sejmi elfa's own need the browser (a canvas, a window class), so their exports are read from the source.
      const exported = target.startsWith(`${folder}${path.sep}`)
        ? [...fs.readFileSync(target, "utf8").matchAll(/export\s+(?:async\s+)?(?:function|const|class)\s+(\w+)/g)].map(match => match[1])
        : Object.keys(await import(pathToFileURL(target).href));
      for (const name of names.split(",").map(entry => entry.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        checked.push(`${file}: ${name} from ${from}`);
        assert.ok(exported.includes(name), `${file} imports ${name} from ${from}, which does not export it`);
      }
    }
  }
  assert.ok(checked.length > 20, `only ${checked.length} imports were checked`);
});
