// The game macros keep what a player set up (marked cards, loaded dice, the hand) for the next games of the same session. They run only in Foundry and lint skips scripts/, so they are linted and run here as macro bodies.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Linter } from "eslint";

const read = name => fs.readFileSync(path.resolve(import.meta.dirname, `../scripts/games/${name}.js`), "utf8");
const FOUNDRY = ["game", "ui", "scope", "fromUuid", "foundry", "CONFIG", "ChatMessage", "Roll", "console"];

test("the game macros that remember a setup use no name they do not define", () => {
  for (const name of ["oko-bere", "kostkovy-poker", "pet-prstu"]) {
    const messages = new Linter().verify(`(async () => {\n${read(name)}\n})();`, [{
      languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: Object.fromEntries(FOUNDRY.map(key => [key, "readonly"])) },
      rules: { "no-undef": "error" }
    }]);
    assert.deepStrictEqual(messages.map(({ line, message }) => `${name} line ${line}: ${message}`), []);
  }
});

test("Oko bere keeps a money bet when played again, until the player chooses to change the setup", async () => {
  const stakes = [];
  let replays = 0;
  let asks = 0;
  const api = {
    getSession: () => ({ id: "s", play: "money", ante: 100, participants: ["a", "b"].map(id => ({ tokenUuid: id, userId: id, actorUuid: id, actorName: id })), state: null }),
    saveState: async () => true,
    moneyText: amount => `${amount}`,
    hasItem: async () => false,
    stake: async (id, request) => {
      stakes.push(request.repeat);
      return { ok: true, entries: [] };
    },
    round: async (id, { choices }) => {
      if (choices[0] !== "Hrát znovu") return { ok: true, results: ["a", "b"].map(tokenUuid => ({ tokenUuid, status: "answered", value: choices.at(-1) })) };
      const value = ["Hrát znovu", "Změnit nastavení", null][replays++];
      return { ok: true, results: value ? ["a", "b"].map(tokenUuid => ({ tokenUuid, status: "answered", value })) : [] };
    },
    showResults: async () => true,
    payPot: async () => ({ ok: true }),
    playForAgain: async () => ({ ok: ++asks > 0 }),
    finishSession: () => true
  };
  const run = Object.getPrototypeOf(async () => {}).constructor("game", "ui", "scope", "CONFIG", "ChatMessage", read("oko-bere"));
  await run({ scarmark: { challenges: api } }, { notifications: {} }, { sessionId: "s" }, { Dice: { randomUniform: () => 0.5 } }, { create: async () => {} });
  assert.deepStrictEqual(stakes, [false, true, false]);
  assert.strictEqual(asks, 1, "what is played for is picked again only after a change");
});

test("Oko bere asks how the cards are marked once, and again only after the player chose to change it", async () => {
  const asked = [];
  let again = 2;
  let replays = 0;
  const api = {
    getSession: () => ({ id: "s", participants: [{ tokenUuid: "t", userId: "u", actorUuid: "a", actorName: "A" }], state: null }),
    saveState: async () => true,
    hasItem: async () => true,
    ask: async (id, user, { choices }) => {
      asked.push(choices[0]);
      return choices[0] === "Ano" ? { ok: true, value: "Ano" } : { ok: true, values: ["A"] };
    },
    round: async (id, { choices, per }) => {
      // Play again: keep the setup after the first game, change it after the second.
      const own = per?.t?.choices ?? choices;
      const value = choices[0] === "Hrát znovu" ? own[replays++ === 1 ? 1 : 0] : choices.at(-1);
      return { ok: true, results: [{ tokenUuid: "t", status: "answered", value }] };
    },
    showResults: async () => true,
    payPot: async () => ({ ok: true }),
    playForAgain: async () => ({ ok: again-- > 0 }),
    finishSession: () => true
  };
  const run = Object.getPrototypeOf(async () => {}).constructor("game", "ui", "scope", "CONFIG", "ChatMessage", read("oko-bere"));
  await run({ scarmark: { challenges: api } }, { notifications: {} }, { sessionId: "s" }, { Dice: { randomUniform: () => 0.5 } }, { create: async () => {} });
  assert.strictEqual(again, -1, "three games were played");
  assert.deepStrictEqual(asked, ["Ano", "7", "Ano", "7"]);
});
