// scripts/tools/debug-trap-editing.js on stand-ins: On opens every trap to players, Off puts everything back.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const macro = new AsyncFunction("game", "foundry", "ui", "CONST", readFileSync(new URL("../scripts/tools/debug-trap-editing.js", import.meta.url), "utf8"));

class ForcedDeletion {}

const flagged = (doc) => Object.assign(doc, {
  flags: {},
  getFlag: (scope, key) => doc.flags[key],
  setFlag: async (scope, key, value) => { doc.flags[key] = structuredClone(value); },
  unsetFlag: async (scope, key) => { delete doc.flags[key]; },
  update: async (changes) => {
    for (const [path, value] of Object.entries(changes)) {
      if (path === "ownership.default") doc.ownership.default = value;
      else if (value instanceof ForcedDeletion) delete doc.flags.trapDebug;
      else doc.flags.trapDebug = value;
    }
  }
});

test("debug-trap-editing: On makes players owners and unlocks the packs, Off restores both", async () => {
  const trap = flagged({ type: "trap", system: {}, ownership: { default: 0 } });
  const chest = flagged({ type: "container", system: { isTrap: false }, ownership: { default: 0 } });
  const pack = { locked: true, ownership: { PLAYER: "OBSERVER" }, configure: async (config) => Object.assign(pack, structuredClone(config)) };
  const user = flagged({ isGM: true });
  const run = (choice) => macro(
    { user, system: { id: "scarmark" }, users: [user], actors: [trap, chest], items: [], packs: { get: (id) => (id === "scarmark.gear" ? pack : undefined) } },
    { utils: { deepClone: structuredClone }, data: { operators: { ForcedDeletion } }, applications: { api: { DialogV2: { wait: async () => choice } } } },
    { notifications: { info() {}, warn() {} } },
    { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } }
  );
  await run("on");
  await run("on");
  assert.deepStrictEqual([trap.ownership.default, chest.ownership.default, pack.locked, pack.ownership.PLAYER], [3, 0, false, "OWNER"]);
  await run("off");
  assert.deepStrictEqual([trap.ownership.default, trap.flags, pack.locked, pack.ownership, user.flags], [0, {}, true, { PLAYER: "OBSERVER" }, {}]);
});
