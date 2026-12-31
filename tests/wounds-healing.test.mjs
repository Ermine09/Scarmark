// The wound rules of the six Wound Levels: healing by time, treatment, catching a wound on the armor and the thresholds of old armor locations.
import { test } from "node:test";
import assert from "node:assert";
import { fullHealDays, levelForDays, healingStep, healingRuns, woundEdit, activeBleedWl, requiredAids, optionalAids, treatmentBonus, treatedDays, leechedDays, isLeech, countedAids, missingAids, woundKind, catchPlan, updatedThresholds } from "../module/rules/index.mjs";

const DAY = 86400;
const wound = (o = {}) => ({ woundLevel: 5, healDays: null, healStamp: 0, vital: "", heavyBleeding: false, devastating: false, ...o });

/** Let a fresh wound heal one day at a time; the level on each day until it is gone. */
function course(level) {
  let state = wound({ woundLevel: level });
  const levels = [];
  for (let day = 1; day <= 40 && state.woundLevel > 0; day++) {
    state = { ...state, ...healingStep(state, day * DAY, true) };
    levels.push(state.woundLevel);
  }
  return levels;
}

test("healing: a fresh wound of each level is gone after 1, 3, 7, 15, 30 and 30 days", () => {
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(level => course(level).length), [1, 3, 7, 15, 30, 30]);
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(fullHealDays), [1, 3, 7, 15, 30, 30]);
});

test("healing: days on each level on the way down; a Devastating wound goes from 6 straight to 4", () => {
  const days = (levels) => levels.reduce((count, level) => ({ ...count, [level]: (count[level] ?? 0) + 1 }), {});
  // The first day is spent before the first count, so the level a wound starts with shows one day less and 0 once.
  assert.deepStrictEqual(days(course(5)), { 0: 1, 1: 1, 2: 2, 3: 4, 4: 8, 5: 14 });
  assert.deepStrictEqual(days(course(6)), { 0: 1, 1: 1, 2: 2, 3: 4, 4: 8, 6: 14 });
});

test("healing: many days at once are the same as one by one, a part of a day waits, time turned back restarts the count", () => {
  assert.deepStrictEqual(healingStep(wound({ woundLevel: 4 }), 8 * DAY + 100, true), { healStamp: 8 * DAY, healDays: 7, woundLevel: 3 });
  assert.strictEqual(healingStep(wound(), DAY - 1, true), null);
  assert.deepStrictEqual(healingStep(wound({ healStamp: 5 * DAY }), DAY, true), { healStamp: DAY });
  assert.deepStrictEqual(healingStep(wound({ healStamp: null }), 3 * DAY, true), { healStamp: 3 * DAY });
});

test("healing: it does not run while the wound bleeds or leaves the victim dying; a knock-out ends below level 5", () => {
  assert.strictEqual(healingRuns({ heavyBleeding: true, vital: "" }), false);
  assert.strictEqual(healingRuns({ heavyBleeding: false, vital: "dying" }), false);
  assert.strictEqual(healingRuns({ heavyBleeding: false, vital: "out" }), true);
  assert.deepStrictEqual(healingStep(wound(), 10 * DAY, false), { healStamp: 10 * DAY });
  assert.strictEqual(healingStep(wound({ vital: "out" }), 15 * DAY, true).vital, "");
});

test("healing: the number of days sets the level downwards only", () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 7, 8, 15, 16, 30, 99].map(days => levelForDays(days, 5)), [0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5]);
  assert.strictEqual(levelForDays(30, 2), 2, "added days never raise the level");
  assert.deepStrictEqual([30, 16, 15].map(days => levelForDays(days, 6)), [6, 6, 4]);
});

test("woundEdit: a new level starts with its days, new days set the level, a stopped bleeding drops its levels", () => {
  assert.deepStrictEqual(woundEdit(wound(), { woundLevel: 3 }, 7), { healDays: 7, healStamp: 7 });
  assert.deepStrictEqual(woundEdit(wound(), { woundLevel: 6 }, null), { healDays: 30, devastating: true });
  assert.deepStrictEqual(woundEdit(wound(), { healDays: 10 }, 7), { woundLevel: 4 });
  assert.deepStrictEqual(woundEdit(wound(), { woundLevel: 5, healDays: 30 }, 7), {}, "a sheet that sends both unchanged changes nothing");
  assert.deepStrictEqual(woundEdit(wound({ heavyBleeding: true }), { heavyBleeding: false }, 7), { bleedWl: 0, healStamp: 7 });
  assert.deepStrictEqual([activeBleedWl(true, 0), activeBleedWl(true, 2), activeBleedWl(false, 2)], [1, 3, 0]);
});

test("treatment: the days after the roll match the approved table, in one step", () => {
  const row = (days) => ["cs", "ms", "mf", "cf"].map(outcome => treatedDays(days, outcome));
  assert.deepStrictEqual([1, 3, 7, 15, 30].map(row), [[1, 1, 1, 1], [2, 2, 3, 4], [4, 5, 7, 9], [8, 10, 15, 20], [15, 20, 30, 40]]);
  assert.strictEqual(levelForDays(treatedDays(30, "cs"), 5), 4, "a fresh Dire wound drops to Severe at once");
  assert.deepStrictEqual([30, 2, 1, 0].map(leechedDays), [29, 1, 1, 0]);
});

test("treatment: which aids a wound needs and may have", () => {
  const w = (o) => ({ woundLevel: 4, aspect: "edged", bodyPart: "arm", severed: false, arrowhead: false, ...o });
  assert.deepStrictEqual(requiredAids(w()), ["bandage", "suture"]);
  assert.deepStrictEqual(requiredAids(w({ woundLevel: 3 })), ["bandage"]);
  assert.deepStrictEqual(requiredAids(w({ aspect: "blunt", woundLevel: 3 })), ["bandage", "splint"]);
  assert.deepStrictEqual(requiredAids(w({ aspect: "blunt", woundLevel: 3, bodyPart: "chest" })), ["bandage"]);
  assert.deepStrictEqual(requiredAids(w({ woundLevel: 6, severed: true })), ["bandage", "suture"]);
  assert.deepStrictEqual(requiredAids(w({ arrowhead: true })), ["bandage", "suture", "tongs"]);
  assert.deepStrictEqual(optionalAids(w({ woundLevel: 2 })), ["suture", "spirit", "healerKit", "surgeonKit"]);
  assert.deepStrictEqual(optionalAids(w({ aspect: "blunt", woundLevel: 2 })), ["healerKit", "surgeonKit"]);
});

test("treatment: +5 for an aid, helpers +10, the kits do not add up and the surgeon's kit needs skill 50", () => {
  assert.strictEqual(treatmentBonus(["bandage", "suture", "suture"]), 10);
  assert.strictEqual(treatmentBonus(["bandage", "healerKit", "surgeonKit"], { skillLevel: 50 }), 25);
  assert.strictEqual(treatmentBonus(["healerKit", "surgeonKit"], { skillLevel: 49 }), 10);
  assert.strictEqual(treatmentBonus(["bandage"], { helpers: 3 }), 35);
});

test("treatment: a leech is known by its Czech name and the English original of a translated item", () => {
  const original = (name, text) => ({ name, flags: { world: { smCsOriginal: [{ path: "name", text }] } } });
  assert.deepStrictEqual([{ name: "Volrsliebská pijavice" }, original("Pijavice", "Leech"), { name: "Chléb" }].map(isLeech), [true, true, false]);
});

test("treatment: only the ticked aids that do something for the wound count", () => {
  const w = { woundLevel: 2, aspect: "piercing", bodyPart: "shin", severed: false, arrowhead: false };
  assert.deepStrictEqual(countedAids(w, ["bandage", "splint", "tongs", "suture"]), ["bandage", "suture"]);
  assert.deepStrictEqual(countedAids(w, ["spirit"]), ["spirit"]);
  assert.deepStrictEqual(missingAids({ ...w, arrowhead: true }, ["bandage"]), ["tongs"]);
});

test("the kind of a wound comes from what is stored, else from its name and note", () => {
  const words = {
    wounds: [{ aspect: "piercing", text: "Povrchová bodná rána" }, { aspect: "blunt", text: "Modřina" }],
    aspects: [{ aspect: "piercing", text: "Bodné" }],
    parts: [{ part: "shin", text: "Pravý bérec" }, { part: "arm", text: "Paže" }]
  };
  const kind = (name, system = {}) => woundKind({ name, system }, words);
  assert.deepStrictEqual(kind("Povrchová bodná rána: Pravý bérec"), { aspect: "piercing", bodyPart: "shin", severed: false });
  assert.deepStrictEqual(kind("Šíp v zádech", { notes: "Ráz: Bodné" }), { aspect: "piercing", bodyPart: "", severed: false });
  assert.deepStrictEqual(kind("Rána od ježka"), { aspect: "", bodyPart: "", severed: false });
  assert.deepStrictEqual(kind("Zmrzačení: Paže", { aspect: "edged", bodyPart: "forearm" }), { aspect: "edged", bodyPart: "arm", severed: true });
});

test("catching a wound on the armor: from level 4, Armor I and up, an outer piece is destroyed with it", () => {
  const piece = (name, layer, quality) => ({ name, system: { layer, quality, coverage: [{ type: "chest", side: "" }] } });
  const plan = (pieces, level) => catchPlan(pieces, "chest", "", level)?.map(({ piece: p, before, after }) => `${p.name} ${before}>${after}`) ?? null;
  assert.strictEqual(plan([piece("Mail", 3, 6)], 3), null);
  assert.deepStrictEqual([4, 5, 6].map(level => plan([piece("Mail", 3, 6)], level)), [["Mail 6>2"], ["Mail 6>1"], ["Mail 6>0"]]);
  assert.deepStrictEqual([4, 5].map(level => plan([piece("Mail", 3, 2)], level)), [["Mail 2>1"], ["Mail 2>0"]]);
  assert.deepStrictEqual(plan([piece("Mail", 3, 1)], 4), ["Mail 1>0"]);
  assert.deepStrictEqual(plan([piece("Mail", 3, 5), piece("Cloak", 5, 4)], 4), ["Cloak 4>0", "Mail 5>2"]);
  assert.strictEqual(plan([piece("Cloak", 5, 4)], 4), null, "an outer piece alone does not catch");
  assert.strictEqual(plan([piece("Gambeson", 2, 5)], 4), null);
  assert.strictEqual(plan([piece("Hide", 3, -1)], 4), null, "permanent armor cannot take it");
});

test("old armor locations get the new thresholds; new ones are left alone", () => {
  assert.deepStrictEqual(updatedThresholds({ t1: 1, t5: 2, t9: 3, t13: 4, t17: 5 }), { t1: 1, t4: 2, t7: 3, t10: 4, t13: 5, t17: 6 });
  assert.deepStrictEqual(updatedThresholds({ t1: 1, t5: 1, t9: 2, t13: 3, t17: 4 }), { t1: 1, t4: 1, t7: 2, t10: 3, t13: 4, t17: 5 });
  assert.deepStrictEqual(updatedThresholds({ t1: 0, t5: 0, t9: 1, t13: 2, t17: 3 }), { t1: 0, t4: 0, t7: 0, t10: 1, t13: 2, t17: 3 });
  assert.strictEqual(updatedThresholds({ t1: 1, t4: 2, t7: 3, t10: 4, t13: 5, t17: 6 }), null);
  assert.strictEqual(updatedThresholds({}), null);
});
