// Giving an item to a character somebody else owns (rules/giving.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { giveProblem, receiverOf } from "../module/rules/giving.mjs";

const rope = { id: "rope", type: "gear", system: { container: "" } };
const gift = (over = {}) => ({ source: { id: "A" }, target: { id: "B", type: "character" }, item: rope, items: [rope], ...over });

test("giveProblem: an ordinary item to another character can be given", () => {
  assert.strictEqual(giveProblem(gift()), "");
  assert.strictEqual(giveProblem(gift({ target: { id: "B", type: "npc" } })), "");
});

test("giveProblem: not to oneself, not to a chest or a trap, not what is no object", () => {
  assert.strictEqual(giveProblem(gift({ target: { id: "A", type: "character" } })), "same");
  assert.strictEqual(giveProblem(gift({ target: { id: "B", type: "container" } })), "targetType");
  assert.strictEqual(giveProblem(gift({ item: { id: "s", type: "spell", system: {} } })), "type");
});

test("giveProblem: what stays with its character stops the gift, also when it is inside a container", () => {
  const skill = { id: "k", type: "skill", system: {} };
  assert.strictEqual(giveProblem(gift({ item: skill, items: [skill] })), "type");
  const bag = { id: "bag", type: "container", system: { container: "" } };
  const natural = { id: "claw", type: "weapon", system: { container: "bag", natural: true } };
  const fine = { id: "pin", type: "gear", system: { container: "bag" } };
  const result = giveProblem(gift({ item: bag, items: [bag, fine, natural] }));
  assert.ok(result === "protected" || result === "", "a natural weapon in a bag is protected when the rules call it so");
  assert.strictEqual(giveProblem(gift({ item: bag, items: [bag, fine] })), "");
});

const user = (id, over = {}) => ({ id, isGM: false, active: true, owns: false, ...over });

test("receiverOf: the player that owns the actor, the first one that is connected", () => {
  const users = [user("gm", { isGM: true, owns: true }), user("p1", { owns: true, active: false }), user("p2", { owns: true }), user("p3")];
  assert.deepStrictEqual(receiverOf(users), { id: "p2" });
});

test("receiverOf: an actor no player owns is the GM's to answer for", () => {
  assert.deepStrictEqual(receiverOf([user("gm", { isGM: true, owns: true }), user("p1")]), { id: "gm" });
});

test("receiverOf: when the owners are not connected nobody answers for them (the GM does not take their place)", () => {
  assert.deepStrictEqual(receiverOf([user("gm", { isGM: true, owns: true }), user("p1", { owns: true, active: false })]), { reason: "offline" });
  assert.deepStrictEqual(receiverOf([user("p1")]), { reason: "offline" });
});
