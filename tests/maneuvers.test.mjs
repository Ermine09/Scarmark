// The maneuver rules of 1.4.18: the body states (never added up), Dodge in them, the tricks and chain attacks of the attack dialog, Feint, the stance, the Hook and the targets too strong to ram.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { bodyState, bodyStateSkillMod, attributeStateMod, halvedDodge, meleeAttackOptions, feintEffect, feintedDefense, isImmovable, refusingStance, hasHook, isPolearm } from "../module/rules/index.mjs";
import { MANEUVERS, COMBAT_ACTIONS } from "../module/config/index.mjs";
import { dodgeAgainst } from "../module/helpers/combat/lookup.mjs";
import { isBow } from "../module/rules/index.mjs";

const skill = (category, name) => ({ type: "skill", name, system: { category, esl: 60 } });

test("body states: one of them gives its own values, several give the worst of each and are never added up", () => {
  assert.deepStrictEqual(bodyState([]), { combat: 0, other: 0, attributes: 0, incoming: 0, move: 1, dodgeHalved: false });
  assert.deepStrictEqual(bodyState(undefined), bodyState([]));
  assert.deepStrictEqual(bodyState(["grappled"]), { combat: -20, other: -20, attributes: -20, incoming: 10, move: 0, dodgeHalved: false });
  assert.deepStrictEqual(bodyState(["prone"]), { combat: -30, other: -20, attributes: -20, incoming: 20, move: 0.5, dodgeHalved: true });
  assert.deepStrictEqual(bodyState(new Set(["grappled", "prone", "entangled", "stun"])), { combat: -30, other: -20, attributes: -20, incoming: 20, move: 0, dodgeHalved: true });
});

test("body states: combat skills, the other skills, Vitality left alone, only the physical attributes", () => {
  const prone = bodyState(["prone"]);
  assert.strictEqual(bodyStateSkillMod(prone, skill("combat", "Dodge")), -30);
  assert.strictEqual(bodyStateSkillMod(prone, skill("skill", "Stealth")), -20);
  assert.strictEqual(bodyStateSkillMod(prone, { type: "psionic", name: "Jinx", system: {} }), -20);
  assert.strictEqual(bodyStateSkillMod(prone, skill("skill", "Vitality")), 0);
  assert.deepStrictEqual(["str", "sta", "dex", "agl", "wil", "int"].map(key => attributeStateMod(["entangled"], key)), [-20, -20, -20, -20, 0, 0]);
});

test("Dodge: halved once in melee and twice against any missile while prone or entangled; otherwise only a High-Velocity missile halves it", () => {
  assert.deepStrictEqual([halvedDodge(30, false), halvedDodge(30, true)], [15, 7]);
  const items = [{ type: "skill", name: "Dodge", system: { category: "combat", esl: 30 } }];
  const actor = (statuses) => ({ items, system: {}, statuses: new Set(statuses) });
  assert.strictEqual(dodgeAgainst(actor([])), 30);
  assert.strictEqual(dodgeAgainst(actor([]), { missile: true, velocity: "high" }), 15);
  assert.strictEqual(dodgeAgainst(actor([]), { missile: true, velocity: "low" }), 30);
  assert.strictEqual(dodgeAgainst(actor(["prone"])), 15);
  assert.strictEqual(dodgeAgainst(actor(["entangled"]), { missile: true, velocity: "low" }), 7);
  assert.strictEqual(dodgeAgainst(actor(["prone"]), { missile: true, velocity: "high" }), 7);
});

test("attack options: chain -20 and 1 Fatigue; Feint -20; Power strike -10, 1 Fatigue, +2 Impact, melee skills only, not from a stance, never with a chain", () => {
  const close = { skill: "close" };
  assert.deepStrictEqual(meleeAttackOptions({}, close), { refused: "", trick: "", chain: false, penalty: 0, fatigue: 0, impact: 0 });
  assert.deepStrictEqual(meleeAttackOptions({ chain: true }, close), { refused: "", trick: "", chain: true, penalty: -20, fatigue: 1, impact: 0 });
  assert.deepStrictEqual(meleeAttackOptions({ trick: "feint" }, close), { refused: "", trick: "feint", chain: false, penalty: -20, fatigue: 0, impact: 0 });
  assert.deepStrictEqual(meleeAttackOptions({ trick: "powerStrike" }, close), { refused: "", trick: "powerStrike", chain: false, penalty: -10, fatigue: 1, impact: 2 });
  assert.strictEqual(meleeAttackOptions({ chain: true, trick: "feint" }, close).refused, "chainTrick");
  assert.strictEqual(meleeAttackOptions({ trick: "powerStrike" }, { skill: "arcane" }).refused, "trickSkill");
  assert.strictEqual(meleeAttackOptions({ trick: "powerStrike" }, { skill: "unarmed", inStance: true }).refused, "trickStance");
  assert.strictEqual(meleeAttackOptions({ trick: "constructor" }, close).trick, "");
});

test("Feint: a success halves the defense, a critical success leaves none, a failure does nothing", () => {
  assert.deepStrictEqual(["cs", "ms", "mf", "cf"].map(level => feintEffect(true, level)), ["none", "halved", "", ""]);
  assert.strictEqual(feintEffect(false, "cs"), "");
  assert.strictEqual(feintedDefense(55), 27);
});

test("a defensive stance takes away Riposte and Counterattack while it is on", () => {
  const stance = { name: "is in a defensive stance", flags: { scarmark: { stance: true } } };
  assert.strictEqual(refusingStance("riposte", [stance]), stance);
  assert.strictEqual(refusingStance("counterstrike", [stance]), stance);
  assert.strictEqual(refusingStance("block", [stance]), null);
  assert.strictEqual(refusingStance("riposte", [{ ...stance, disabled: true }]), null);
});

test("Hook is only what the box says: a polearm has none by itself", () => {
  assert.strictEqual(hasHook({ name: "Halberd", system: { notes: "Polearm" } }), false);
  assert.ok(isPolearm({ name: "Halberd", system: { notes: "Polearm" } }));
  assert.ok(hasHook({ name: "Axe", flags: { scarmark: { hook: true } }, system: {} }));
});

test("Ram: a target with current Strength 20 or more withstands; the other maneuvers have no such limit", () => {
  const ram = MANEUVERS.find(m => m.id === "ram");
  assert.deepStrictEqual([19, 20, 25, undefined].map(str => isImmovable(ram, str)), [false, true, true, false]);
  assert.ok(MANEUVERS.filter(m => m.id !== "ram").every(m => !isImmovable(m, 99)));
});

test("the common actions: Catch breath takes 2 Fatigue off, Stand up and Untangle need their status", async () => {
  const { offeredActions } = await import("../module/helpers/combat-actions.mjs");
  assert.strictEqual(COMBAT_ACTIONS.find(a => a.id === "catchBreath").fatigue, -2);
  const ids = (statuses) => offeredActions({ statuses: new Set(statuses) }).map(a => a.id);
  assert.deepStrictEqual(ids([]), ["catchBreath"]);
  assert.deepStrictEqual(ids(["prone", "entangled"]), ["catchBreath", "standUp", "untangle"]);
});

test("Rapid fire: only a bow, by its key, whatever its name (not a crossbow, a sling or a javelin)", () => {
  const missile = (key, name = "Luk") => ({ name, flags: { scarmark: { key } } });
  assert.deepStrictEqual(["long-bow", "short-bow", "bow"].map(key => isBow(missile(key))), [true, true, true]);
  assert.deepStrictEqual(["crossbow", "light-crossbow", "sling", "javelin"].map(key => isBow(missile(key, "Kuše"))), [false, false, false, false]);
});
