// The game macro of Sejmi elfa runs only in Foundry, and lint skips scripts/, so a name it uses without defining it (a function it forgot to take from the folder) showed only when the game was started. This lints the macro as the body of a Foundry macro and fails on any name that is not defined or provided by Foundry.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Linter } from "eslint";

const macro = path.resolve(import.meta.dirname, "../scripts/games/sejmi-elfa.js");
const FOUNDRY = ["game", "ui", "scope", "fromUuid", "foundry", "CONFIG", "ChatMessage", "Roll", "console"];

test("the Sejmi elfa game macro uses no name it does not define", () => {
  const source = `(async () => {\n${fs.readFileSync(macro, "utf8")}\n})();`;
  const messages = new Linter().verify(source, [{
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: Object.fromEntries(FOUNDRY.map(name => [name, "readonly"])) },
    rules: { "no-undef": "error", "no-unused-vars": "error" }
  }]);
  assert.deepStrictEqual(messages.map(({ line, message }) => `line ${line}: ${message}`), []);
});

test("a player who is still aiming does not hold another: the other takes all the shots", async () => {
  const source = fs.readFileSync(macro, "utf8").replace(/elf = \{ \.\.\.\(await import.*\n/, "elf = stub;\n");
  const run = Object.getPrototypeOf(async () => {}).constructor("game", "ui", "scope", "fromUuid", "foundry", "CONFIG", "ChatMessage", "Roll", "stub", source);
  const participants = ["slow", "fast"].map(id => ({ tokenUuid: id, userId: id, actorUuid: id, actorName: id }));
  const shots = { slow: 0, fast: 0 };
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const api = {
    getSession: () => ({ id: "s", participants, play: "honor", state: null }),
    saveState: async () => true,
    stake: async () => ({ ok: true, entries: [] }),
    aim: async (id, token) => {
      if (token === "slow") await held;
      shots[token]++;
      return { ok: true, key: "ranged-combat", aim: { x: 1, y: 1 } };
    },
    aimResult: async () => ({ ok: true }),
    showResults: async () => true,
    payPot: async () => ({ ok: true }),
    playForAgain: async () => ({ ok: false }),
    round: async () => ({ ok: true, results: [] }),
    finishSession: () => true
  };
  const stub = { CHALLENGE: { shots: 3, seconds: 120, resultSeconds: 30 }, IMAGE: { width: 10, height: 10 }, skillsOf: () => [{ key: "ranged-combat", name: "Ranged" }], takeShot: async () => ({ roll: { toJSON: () => ({}) }, landing: {}, ring: {}, points: 1, label: "x", text: "" }), postShots: async () => {} };
  const done = run({ system: { id: "scarmark" }, scarmark: { challenges: api } }, { notifications: {} }, { sessionId: "s" }, async () => ({}), {}, {}, { create: async () => {} }, { fromData: data => data }, stub);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(shots, { slow: 0, fast: 3 });
  release();
  await done;
  assert.deepStrictEqual(shots, { slow: 3, fast: 3 });
});
