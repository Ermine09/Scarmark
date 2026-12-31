// Potions (docs/POTIONS.md): the pure rules of rules/potions.mjs.
import { test } from "node:test";
import assert from "node:assert";
import { potionKey, enabledTargets, lineTarget, linesFor, followerOf, followerIds, woundFits, heldFrom, appliedKeys, isRepeatDose, delaySeconds, lineEffectData, followerData, keptFollowers, startedFollower, startUpdate, toxicityEffectData, withinReach, nearbyCreatures, canResistPotion, resistWinner, kindAllowsTarget, coatableWeapon, coatWithToxicity, isPoisonTestLine, doseTests } from "../module/rules/index.mjs";
import { INJURY_CAUSES } from "../module/config/index.mjs";
import { FLAGS } from "../module/constants.mjs";

const scope = (flags) => ({ [FLAGS.scope]: flags });
const line = (id, target, extra = {}, flags = {}) => ({ id, name: id, disabled: false, duration: { value: 2, units: "minutes" }, system: { changes: [] }, flags: scope({ [FLAGS.potionTarget]: target, ...flags }), ...extra });

test("potionKey: the name without accents or case, so two doses of one potion are the same potion", () => {
  assert.strictEqual(potionKey({ name: " Kočkodan " }), "kockodan");
  assert.strictEqual(potionKey({ name: "KOCKODAN" }), "kockodan");
  assert.strictEqual(potionKey(null), "");
});

test("enabledTargets: the ticked targets in the order of the targets", () => {
  assert.deepStrictEqual(enabledTargets({ targets: { wound: true, creature: true, weapon: false } }), ["creature", "wound"]);
  assert.deepStrictEqual(enabledTargets({}), []);
});

test("lineTarget: the target of a line; the toxicity effect and a plain effect are no line", () => {
  assert.strictEqual(lineTarget(line("a", "armor")), "armor");
  assert.strictEqual(lineTarget({ flags: scope({}) }), "");
  const toxic = toxicityEffectData({ name: "x", toxicity: 10 });
  toxic.flags[FLAGS.scope][FLAGS.potionTarget] = "creature";
  assert.strictEqual(lineTarget(toxic), "");
});

test("linesFor: the lines of one target that are on and are not the follower of another line", () => {
  const effects = [line("fly", "creature", {}, { [FLAGS.followedBy]: "crash" }), line("crash", "creature"), line("off", "creature", { disabled: true }), line("paint", "armor")];
  assert.deepStrictEqual(linesFor(effects, "creature").map(e => e.id), ["fly"]);
  assert.deepStrictEqual(linesFor(effects, "armor").map(e => e.id), ["paint"]);
  assert.deepStrictEqual([...followerIds(effects)], ["crash"]);
  assert.strictEqual(followerOf(effects, effects[0]).id, "crash");
  assert.strictEqual(followerOf(effects, effects[3]), null);
});

test("woundFits: a wound of one of the causes and within the levels; no cause ticked means every cause", () => {
  const wound = (aspect, woundLevel) => ({ system: { aspect, woundLevel } });
  assert.ok(woundFits({ woundCauses: [], woundMinLevel: 1, woundMaxLevel: 6 }, wound("edged", 3)));
  assert.ok(woundFits({ woundCauses: ["edged", "piercing"] }, wound("piercing", 2)));
  assert.ok(!woundFits({ woundCauses: ["edged", "piercing"] }, wound("blunt", 2)));
  assert.ok(!woundFits({ woundCauses: ["poison"] }, wound("", 2)));
  assert.ok(woundFits({ woundCauses: ["poison"], woundMinLevel: 4, woundMaxLevel: 5 }, wound("poison", 5)));
  assert.ok(!woundFits({ woundCauses: ["poison"], woundMinLevel: 4, woundMaxLevel: 5 }, wound("poison", 3)));
  assert.ok(Object.keys(INJURY_CAUSES).includes("disease"));
});

test("isRepeatDose: an effect of an earlier dose, or a wound the potion already changed at once; the mark counts only on a wound", () => {
  const marked = { flags: scope({ [FLAGS.potionsApplied]: ["mast"] }) };
  assert.deepStrictEqual(appliedKeys(marked), ["mast"]);
  assert.deepStrictEqual(appliedKeys({}), []);
  assert.strictEqual(isRepeatDose({ target: "wound", holder: marked, effects: [], key: "mast" }), true);
  assert.strictEqual(isRepeatDose({ target: "wound", holder: marked, effects: [], key: "jiny" }), false);
  assert.strictEqual(isRepeatDose({ target: "creature", holder: marked, effects: [], key: "mast" }), false, "a creature is asked only while an effect of the dose is on it");
  assert.strictEqual(isRepeatDose({ target: "creature", holder: {}, effects: [{ flags: scope({ [FLAGS.potionSource]: "mast" }) }], key: "mast" }), true);
});

test("heldFrom: the effect an earlier dose of the same potion left", () => {
  const effects = [{ name: "a", flags: scope({}) }, { name: "b", flags: scope({ [FLAGS.potionSource]: "kockodan" }) }];
  assert.strictEqual(heldFrom(effects, "kockodan").name, "b");
  assert.strictEqual(heldFrom(effects, "other"), null);
});

test("delaySeconds: minutes to seconds; nothing or nonsense is no wait", () => {
  assert.strictEqual(delaySeconds(line("a", "creature", {}, { [FLAGS.delayMinutes]: 360 })), 21600);
  assert.strictEqual(delaySeconds(line("a", "creature", {}, { [FLAGS.delayMinutes]: "" })), 0);
  assert.strictEqual(delaySeconds(line("a", "creature")), 0);
  assert.strictEqual(delaySeconds(line("a", "creature", {}, { [FLAGS.delayMinutes]: -5 })), 0);
});

test("lineEffectData: a line without a wait starts its countdown now, about the kind of its target, marked with the potion", () => {
  const data = lineEffectData(line("fly", "weapon", { id: "x", _id: "y" }, { [FLAGS.delayMinutes]: "" }), { target: "weapon", key: "kockodan", origin: "Item.p", now: 1000 });
  assert.strictEqual(data.id, undefined);
  assert.strictEqual(data._id, undefined);
  assert.strictEqual(data.disabled, false);
  assert.strictEqual(data.transfer, false);
  assert.strictEqual(data.origin, "Item.p");
  assert.strictEqual(data.start.time, 1000);
  const flags = data.flags[FLAGS.scope];
  assert.strictEqual(flags[FLAGS.effectType], "weapon");
  assert.strictEqual(flags[FLAGS.potionSource], "kockodan");
  assert.strictEqual(flags[FLAGS.expireWorldTime], 1000 + 120);
  assert.strictEqual(flags[FLAGS.potionTarget], undefined);
  assert.strictEqual(flags[FLAGS.startsAt], undefined);
});

test("lineEffectData: a line with a wait starts switched off and says when it starts", () => {
  const data = lineEffectData(line("bleed", "creature", {}, { [FLAGS.delayMinutes]: 360 }), { target: "creature", key: "p", now: 1000 });
  assert.strictEqual(data.disabled, true);
  assert.strictEqual(data.flags[FLAGS.scope][FLAGS.startsAt], 1000 + 21600);
  assert.strictEqual(data.flags[FLAGS.scope][FLAGS.expireWorldTime], undefined);
  assert.strictEqual(data.flags[FLAGS.scope][FLAGS.delayMinutes], undefined);
});

test("lineEffectData: the follower is kept inside the line, as an ordinary effect marked with the potion", () => {
  const follower = line("crash", "creature", { id: "c" }, { [FLAGS.followedBy]: "z", [FLAGS.delayMinutes]: 5 });
  const data = lineEffectData(line("fly", "creature", {}, { [FLAGS.followedBy]: "crash", [FLAGS.endMessage]: "You land." }), { target: "creature", key: "p", now: 0, follower });
  const kept = data.flags[FLAGS.scope][FLAGS.follower];
  assert.strictEqual(kept.id, undefined);
  assert.strictEqual(kept.flags[FLAGS.scope][FLAGS.potionTarget], undefined);
  assert.strictEqual(kept.flags[FLAGS.scope][FLAGS.followedBy], undefined);
  assert.strictEqual(kept.flags[FLAGS.scope][FLAGS.potionSource], "p");
  assert.strictEqual(data.flags[FLAGS.scope][FLAGS.endMessage], "You land.");
});

test("startedFollower: the kept follower gets its countdown from the moment it comes", () => {
  const kept = followerData(line("crash", "creature"), { target: "creature", key: "p" });
  const started = startedFollower(kept, 5000);
  assert.strictEqual(started.start.time, 5000);
  assert.strictEqual(started.flags[FLAGS.scope][FLAGS.expireWorldTime], 5000 + 120);
});

test("startUpdate: a waiting line that is due is switched on with its countdown from the moment it was due", () => {
  const waiting = { disabled: true, duration: { value: 1, units: "hours" }, flags: scope({ [FLAGS.startsAt]: 500 }) };
  const update = startUpdate(waiting, 800);
  assert.strictEqual(update.disabled, false);
  assert.strictEqual(update["start.time"], 500);
  assert.strictEqual(update[`flags.${FLAGS.scope}.${FLAGS.expireWorldTime}`], 500 + 3600);
  assert.strictEqual(startUpdate(waiting, 400), null);
  assert.strictEqual(startUpdate({ disabled: false, flags: scope({ [FLAGS.startsAt]: 500 }) }, 800), null);
  assert.strictEqual(startUpdate({ disabled: true, flags: scope({}) }, 800), null);
});

test("keptFollowers: one follower, a list of them, or none", () => {
  const one = { name: "Smradlavá" }, two = { name: "Páchne", transfer: true };
  assert.deepStrictEqual(keptFollowers({ flags: { scarmark: { follower: one } } }), [one]);
  assert.deepStrictEqual(keptFollowers({ flags: { scarmark: { follower: [one, two] } } }), [one, two]);
  assert.deepStrictEqual(keptFollowers({ flags: { scarmark: {} } }), []);
  assert.deepStrictEqual(keptFollowers({}), []);
});

test("canResistPotion: not when unconscious, asleep or dead", () => {
  assert.strictEqual(canResistPotion(new Set()), true);
  assert.strictEqual(canResistPotion(new Set(["stun"])), true);
  assert.strictEqual(canResistPotion(new Set(["prone", "unconscious"])), false);
  assert.strictEqual(canResistPotion(["sleeping"]), false);
  assert.strictEqual(canResistPotion(undefined), true);
});

test("resistWinner: the rule of every attack, so the giver needs a success strictly better than the other's result", () => {
  assert.strictEqual(resistWinner({ level: "ms" }, { level: "mf" }), "giver");
  assert.strictEqual(resistWinner({ level: "cs" }, { level: "ms" }), "giver");
  assert.strictEqual(resistWinner({ level: "ms" }, { level: "cf" }), "giver");
  assert.strictEqual(resistWinner({ level: "ms" }, { level: "ms" }), "victim");
  assert.strictEqual(resistWinner({ level: "cs" }, { level: "cs" }), "victim");
  assert.strictEqual(resistWinner({ level: "ms" }, { level: "cs" }), "victim");
  assert.strictEqual(resistWinner({ level: "mf" }, { level: "cf" }), "victim");
  assert.strictEqual(resistWinner({ level: "cf" }, { level: "cf" }), "victim");
  assert.strictEqual(resistWinner({ level: "ms" }, null), "giver");
  assert.strictEqual(resistWinner({ level: "mf" }, null), "victim");
  assert.strictEqual(resistWinner(null, { level: "mf" }), "victim");
});

test("kindAllowsTarget: each kind has its targets, a kind not listed has all", () => {
  assert.strictEqual(kindAllowsTarget("potion", "wound"), true);
  assert.strictEqual(kindAllowsTarget("potion", "weapon"), false);
  assert.strictEqual(kindAllowsTarget("poison", "weapon"), true);
  assert.strictEqual(kindAllowsTarget("poison", "armor"), false);
  assert.strictEqual(kindAllowsTarget("narcotic", "creature"), true);
  assert.strictEqual(kindAllowsTarget("narcotic", "wound"), false);
  assert.strictEqual(kindAllowsTarget("pyrotechnic", "armor"), true);
});

test("enabledTargets: a tick the kind does not allow is no target (a weapon tick left on a potion, armor on a poison)", () => {
  const targets = { creature: true, weapon: true, armor: true, wound: true };
  assert.deepStrictEqual(enabledTargets({ kind: "potion", targets }), ["creature", "armor", "wound"]);
  assert.deepStrictEqual(enabledTargets({ kind: "poison", targets }), ["creature", "weapon"]);
  assert.deepStrictEqual(enabledTargets({ kind: "narcotic", targets }), ["creature"]);
  assert.deepStrictEqual(enabledTargets({ kind: "pyrotechnic", targets }), ["creature", "weapon", "armor", "wound"]);
});

test("coatWithToxicity: the on-hit lines carry the poison's toxicity and name; other lines and no toxicity are left alone", () => {
  const made = () => [
    { name: "nese jed: Ochlasta", flags: { [FLAGS.scope]: { [FLAGS.onHit]: true } } },
    { name: "Sharp", flags: { [FLAGS.scope]: {} } },
    { name: "No flags" }
  ];
  const coated = coatWithToxicity(made(), 50, "Ochlasta");
  assert.deepStrictEqual(coated[0].flags[FLAGS.scope][FLAGS.onHitToxicity], { value: 50, name: "Ochlasta" });
  assert.strictEqual(coated[1].flags[FLAGS.scope][FLAGS.onHitToxicity], undefined);
  assert.deepStrictEqual(coated[2], { name: "No flags" });
  for (const toxicity of [0, -5, "", undefined]) assert.strictEqual(coatWithToxicity(made(), toxicity, "X")[0].flags[FLAGS.scope][FLAGS.onHitToxicity], undefined, String(toxicity));
});

test("isPoisonTestLine: a creature line carrying an on-hit injury is a swallowed poison; a weapon line or a plain creature line is not", () => {
  assert.strictEqual(isPoisonTestLine(line("a", "creature", {}, { [FLAGS.onHitEffect]: "Compendium.scarmark.otravy.Item.x" })), true);
  assert.strictEqual(isPoisonTestLine(line("b", "weapon", {}, { [FLAGS.onHitEffect]: "Compendium.scarmark.otravy.Item.x" })), false);
  assert.strictEqual(isPoisonTestLine(line("c", "creature")), false);
});

test("doseTests: a poison's own tests and injuries; any other potion with toxicity one Vitality test against it; none without toxicity", () => {
  const poison = line("a", "creature", {}, { [FLAGS.onHitEffect]: "uuid-injury", [FLAGS.onHitTest]: "skill:Vitality" });
  const plain = line("b", "creature");
  assert.deepStrictEqual(doseTests([poison, plain], { victim: "Actor.v", potionName: "Čaropal I", toxicity: 50 }), [{ victim: "Actor.v", name: "Čaropal I", test: "skill:Vitality", effect: "uuid-injury", potion: false }]);
  assert.deepStrictEqual(doseTests([plain], { victim: "Actor.v", potionName: "Opium", toxicity: 30 }), [{ victim: "Actor.v", name: "Opium", test: "skill:Vitality", effect: "", potion: true }]);
  assert.deepStrictEqual(doseTests([plain], { victim: "Actor.v", potionName: "Snížek", toxicity: 0 }), []);
  assert.deepStrictEqual(doseTests([], { victim: "Actor.v", potionName: "Hořeruš", toxicity: 20 }).map(entry => entry.potion), [true]);
  // A poison line with no test of its own asks the default one.
  assert.ok(doseTests([line("c", "creature", {}, { [FLAGS.onHitEffect]: "x" })], { victim: "v", potionName: "Jed", toxicity: 0 })[0].test);
});

test("withinReach: tokens that touch, diagonals too, are within one square; one square between them is not; size counts", () => {
  const at = (col, row, size = 1) => ({ x: col * 100, y: row * 100, w: size * 100, h: size * 100 });
  assert.strictEqual(withinReach(at(5, 5), at(6, 5), 100), true);
  assert.strictEqual(withinReach(at(5, 5), at(6, 6), 100), true);
  assert.strictEqual(withinReach(at(5, 5), at(7, 5), 100), false);
  assert.strictEqual(withinReach(at(5, 5), at(7, 5), 100, 2), true);
  // A creature of 2x2 squares at 6,6 covers 6-7: one standing at 8,7 touches it.
  assert.strictEqual(withinReach(at(6, 6, 2), at(8, 7), 100), true);
  assert.strictEqual(withinReach(at(6, 6, 2), at(9, 7), 100), false);
});

test("nearbyCreatures: the tokens next to the own one, one per creature, never the own character; none without an own token", () => {
  const token = (actorUuid, col, row) => ({ actorUuid, x: col * 100, y: row * 100, w: 100, h: 100 });
  const me = token("Actor.me", 5, 5);
  const tokens = [me, token("Actor.me", 6, 5), token("Actor.guard", 4, 5), token("Actor.guard", 5, 4), token("Actor.maid", 6, 6), token("Actor.noble", 9, 9), token(null, 5, 6)];
  assert.deepStrictEqual(nearbyCreatures(me, tokens, 100).map(entry => entry.actorUuid), ["Actor.guard", "Actor.maid"]);
  assert.deepStrictEqual(nearbyCreatures(null, tokens, 100), []);
  assert.deepStrictEqual(nearbyCreatures(me, [me], 100), []);
});

test("coatableWeapon: a weapon at the ready that cuts or stabs and is not a part of the body", () => {
  const impact = (edged, piercing) => ({ blunt: 3, edged, piercing, fire: -1 });
  const weapon = (system) => ({ type: "weapon", system: { carried: true, equipped: true, quality: 5, natural: false, impact: impact(4, -1), ...system } });
  assert.strictEqual(coatableWeapon(weapon({}), false), true);
  assert.strictEqual(coatableWeapon(weapon({ impact: impact(-1, 2) }), false), true);
  assert.strictEqual(coatableWeapon(weapon({ impact: impact(-1, -1) }), false), false, "a club");
  assert.strictEqual(coatableWeapon(weapon({ natural: true }), false), false, "a fist");
  assert.strictEqual(coatableWeapon(weapon({ quality: 0 }), false), false, "a body part");
  assert.strictEqual(coatableWeapon(weapon({ equipped: false }), false), false);
  assert.strictEqual(coatableWeapon(weapon({ carried: false }), false), false);
  assert.strictEqual(coatableWeapon(weapon({}), true), false, "packed");
  assert.strictEqual(coatableWeapon({ type: "missile", system: { carried: true, equipped: true, impact: impact(4, 4) } }, false), false);
});
