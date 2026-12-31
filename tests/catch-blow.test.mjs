// catchBlow, the button that takes a wound on the armor: the armor of the location is worn down as the catch plan says, the victim gains Fatigue, and the card offers the light wound that is left, with the place of the wound (body part and side) in it.
import { resetStubState, stubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { catchBlow } from "../module/helpers/combat/strike.mjs";

const location = { id: "loc", name: "Left Shoulder", type: "armorLocation", system: { locationType: "shoulder", side: "left" } };
const coat = { id: "coat", isOwner: true, uuid: "Item.coat", name: "Coat", type: "armor", system: { quality: 5, layer: 3, carried: true, container: "", coverage: [{ type: "shoulder", side: "left", wear: 0 }] }, updates: [], async update(changes) { this.updates.push(changes); Object.assign(this.system, { coverage: changes["system.coverage"] }); } };

/** A victim that is its own owner, with the items by id. */
const victim = () => {
  const items = new Map([["loc", location], ["coat", coat]]);
  items.contents = [...items.values()];
  items.filter = (fn) => items.contents.filter(fn);
  return { uuid: "Actor.v", name: "Vic", isOwner: true, items, statuses: new Set(), getFlag: () => undefined, setFlag: async () => {}, system: { resources: { fatigue: { value: 0 } } }, update: async () => {} };
};

beforeEach(() => {
  resetStubState();
  coat.updates.length = 0;
  globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
  console.error = () => {};
});

test("catchBlow: the armor is worn as planned and the Add Wound button carries the body part and the side", async () => {
  const caught = await catchBlow({ victim: "Actor.v", location: "loc", pieces: [{ id: "coat", after: 1 }] }, victim());
  assert.strictEqual(caught, true);
  assert.strictEqual(coat.updates.length, 1, "the piece was worn once");
  assert.strictEqual(stubState.chat.length, 1);
  const payload = JSON.parse(/data-[\w-]+='([^']*)'/.exec(stubState.chat[0].content)[1].replaceAll("&quot;", '"'));
  assert.strictEqual(payload.bodyPart, "shoulder");
  assert.strictEqual(payload.side, "left", "a caught blow names the side like a wound of a strike does");
});

test("catchBlow: a victim who cannot catch it (no such location) is refused", async () => {
  const warned = [];
  globalThis.ui.notifications.warn = (message) => warned.push(message);
  assert.strictEqual(await catchBlow({ victim: "Actor.v", location: "nope", pieces: [] }, victim()), false);
  assert.strictEqual(warned.length, 1);
  assert.strictEqual(stubState.chat.length, 0);
});
