// A Script macro is pasted into a world, so it can end up running on a system older than the lang keys it uses. Then game.i18n hands back the key itself and the user reads "SCARMARK.something".
// Every world macro that uses a lang key therefore asks game.i18n.has() first and stops with one readable sentence. This proves it: each guarded macro is actually run with a lang file that has nothing, and must say so and do nothing else.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { resetStubState } from "./support/foundry-stub.mjs";
import { ROOT } from "./support/lang-rules.mjs";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const FOLDERS = ["scripts/macros", "scripts/imports"];

/** Every macro that carries the version guard, as { name, source }. */
function guardedMacros() {
  const out = [];
  for (const folder of FOLDERS) {
    for (const name of readdirSync(join(ROOT, folder)).filter(file => file.endsWith(".js")).sort()) {
      const source = readFileSync(join(ROOT, folder, name), "utf8");
      if (source.includes("game.i18n.has(")) out.push({ name: `${folder}/${name}`, source });
    }
  }
  return out;
}

/** Every macro that uses a lang key, whether or not it is guarded. */
function localizedMacros() {
  const out = [];
  for (const folder of FOLDERS) {
    for (const name of readdirSync(join(ROOT, folder)).filter(file => file.endsWith(".js")).sort()) {
      const source = readFileSync(join(ROOT, folder, name), "utf8");
      if (/["'`]SCARMARK\./.test(source)) out.push({ name: `${folder}/${name}`, source });
    }
  }
  return out;
}

test("every world macro that uses a lang key asks whether the system has it", () => {
  const unguarded = localizedMacros().filter(macro => !macro.source.includes("game.i18n.has(")).map(macro => macro.name);
  assert.deepStrictEqual(unguarded, [], "these macros would show a raw SCARMARK key on an older system");
});

test("a guarded macro run against a system without its keys says so, in words, and stops", async () => {
  const macros = guardedMacros();
  assert.ok(macros.length >= 11, `the scan found the guarded macros (${macros.length})`);

  for (const { name, source } of macros) {
    // The stub loads no lang file, so game.i18n.has answers false: exactly the situation of a macro pasted into a system older than its keys.
    resetStubState();

    const said = [];
    const savedUi = globalThis.ui;
    globalThis.ui = { notifications: {
      info: (text) => said.push(["info", text]),
      warn: (text) => said.push(["warn", text]),
      error: (text) => said.push(["error", text])
    } };

    try {
      // The macro is its own IIFE; the guard is its first statement, so nothing after it runs.
      await new AsyncFunction(source)();
    } catch (error) {
      assert.fail(`${name} went past its guard and threw: ${error.message}`);
    } finally {
      globalThis.ui = savedUi;
    }

    assert.strictEqual(said.length, 1, `${name} should say exactly one thing, said ${JSON.stringify(said)}`);
    const [level, text] = said[0];
    assert.strictEqual(level, "error", `${name} should report the missing keys as an error`);
    assert.ok(!/SCARMARK\./.test(text), `${name} showed a raw lang key: ${text}`);
    assert.match(text, /Scarmark .* or later/, `${name} should name the version it needs: ${text}`);
    assert.match(text, /reload the world/, `${name} should say what to do: ${text}`);
  }
});
