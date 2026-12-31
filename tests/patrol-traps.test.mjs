/**
 * Traps and guards on patrol: who knows a trap (helpers/trap-knowledge.mjs), which traps are in the way of a guard (helpers/patrol-traps.mjs, the trap region in the director).
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import "./support/foundry-stub.mjs";
import { knowsTrap, userSeesTrap, placedByMe, userEntry, userOfEntry } from "../module/helpers/trap-knowledge.mjs";
import { trapStopsGuard } from "../module/helpers/patrol-traps.mjs";

let saved;
beforeEach(() => {
  saved = globalThis.game;
  const users = { gm1: { id: "gm1", isGM: true }, pl1: { id: "pl1", isGM: false } };
  globalThis.game = { users: { get: id => users[id] } };
});
afterEach(() => { globalThis.game = saved; });

const trap = (system = {}) => ({ system });
const npc = (uuid = "Actor.guard", hasPlayerOwner = false) => ({ uuid, hasPlayerOwner });
const hero = (uuid, owner) => ({ uuid, hasPlayerOwner: true, testUserPermission: (user, level) => user.id === owner && level === "OWNER" });

test("an actor knows a trap when it is on the list, and nobody on an empty list", () => {
  assert.equal(knowsTrap(trap({ knownBy: ["Actor.guard"] }), npc()), true);
  assert.equal(knowsTrap(trap({ knownBy: ["Actor.other"] }), npc()), false);
  assert.equal(knowsTrap(trap({ knownBy: [] }), npc()), false);
  assert.equal(knowsTrap(trap({}), npc()), false);
  assert.equal(knowsTrap(trap({ knownBy: ["Actor.guard"] }), null), false);
});

test("the GM on the list: every creature no player owns knows the trap, the characters of the players do not; taken off the list, the GM's creatures do not know it", () => {
  const listed = trap({ knownBy: [userEntry("gm1")] });
  assert.equal(knowsTrap(listed, npc()), true);
  assert.equal(knowsTrap(listed, hero("Actor.mara", "pl1")), false);
  assert.equal(knowsTrap(trap({ knownBy: [] }), npc()), false, "the GM took themself off");
});

test("a player on the list: the characters that player owns know the trap, no one else", () => {
  const listed = trap({ knownBy: [userEntry("pl1")] });
  assert.equal(knowsTrap(listed, hero("Actor.mara", "pl1")), true);
  assert.equal(knowsTrap(listed, hero("Actor.bo", "pl2")), false);
  assert.equal(knowsTrap(listed, npc()), false);
});

test("a user that is gone knows nothing, and an actor entry is no user", () => {
  assert.equal(userOfEntry("User.gone"), null);
  assert.equal(userOfEntry("Actor.guard"), null);
  assert.equal(userOfEntry(undefined), null);
  assert.equal(knowsTrap(trap({ knownBy: ["User.gone"] }), npc()), false);
});

test("a trap is in the way of a guard only when the guard knows it and it cannot be passed", () => {
  assert.equal(trapStopsGuard(trap({ passable: false, knownBy: ["Actor.guard"] }), npc()), true, "a pit with spikes it knows: walks round");
  assert.equal(trapStopsGuard(trap({ passable: true, knownBy: ["Actor.guard"] }), npc()), false, "known and passable: walks over");
  assert.equal(trapStopsGuard(trap({ passable: false, knownBy: [] }), npc()), false, "unknown: walks into it and the trap goes off by its own rules");
  assert.equal(trapStopsGuard(trap({ passable: true, knownBy: [] }), npc()), false);
  assert.equal(trapStopsGuard(null, npc()), false);
  assert.equal(trapStopsGuard(trap({ passable: false, knownBy: [userEntry("gm1")] }), npc()), true, "known through the GM");
});

test("userSeesTrap: the GM always; a player only when their user entry or an actor they own is on the list", () => {
  const users = globalThis.game.users;
  const gm = users.get("gm1");
  const pl1 = users.get("pl1");
  const other = { id: "pl2", isGM: false };
  const mara = hero("Actor.mara", "pl1");
  globalThis.fromUuidSync = (uuid) => (uuid === "Actor.mara" ? mara : null);
  try {
    assert.equal(userSeesTrap(trap({ knownBy: [] }), gm), true, "the GM sees every trap");
    assert.equal(userSeesTrap(trap({ knownBy: [] }), pl1), false, "nobody knows it: nobody of the players sees it");
    assert.equal(userSeesTrap(trap({ knownBy: [userEntry("pl1")] }), pl1), true, "the user who placed it");
    assert.equal(userSeesTrap(trap({ knownBy: ["Actor.mara"] }), pl1), true, "their character noticed it");
    assert.equal(userSeesTrap(trap({ knownBy: ["Actor.mara"] }), other), false, "another player does not");
    assert.equal(userSeesTrap(trap({ knownBy: [userEntry("gm1")] }), pl1), false, "the GM's entry shows it to the GM only");
    assert.equal(userSeesTrap(trap({ knownBy: ["Actor.gone"] }), pl1), false, "an actor that is gone shows it to nobody");
    assert.equal(userSeesTrap(undefined, pl1), false);
    assert.equal(userSeesTrap(trap({}), null), false);
  } finally {
    delete globalThis.fromUuidSync;
  }
});

test("placedByMe: the user in the flag placedBy, not one whose character only noticed the trap", () => {
  globalThis.game.user = { id: "pl1" };
  const placed = (userId) => ({ getFlag: (scope, key) => (key === "placedBy" ? userId : undefined) });
  assert.equal(placedByMe(placed("pl1")), true);
  assert.equal(placedByMe(placed("pl2")), false);
  assert.equal(placedByMe(placed(undefined)), false, "a trap made in the sidebar has no placer");
  assert.equal(placedByMe(null), false);
});
