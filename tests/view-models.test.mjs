// The view models of the time panel, the calendar, the Esoterics tab and the effects list (view/time-view.mjs, calendar-view.mjs, esoterics-stats.mjs, effects-view.mjs, actor-view.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { stepLabel, moonGlyph, skyView } from "../module/view/time-view.mjs";
import { monthCells } from "../module/view/calendar-view.mjs";
import { esotericsStatistics } from "../module/view/esoterics-stats.mjs";
import { categorizeEffects } from "../module/view/effects-view.mjs";
import { esotericSplit, headerSkill, conditionBarPct, SKILL_TABS } from "../module/view/actor-view.mjs";
import { option, optionsOf } from "../module/view/format.mjs";
import { isReligionSkill } from "../module/rules/index.mjs";
import { getPath } from "../module/rules/path.mjs";

test("stepLabel: the largest unit that divides the step, with its sign", () => {
  assert.deepStrictEqual(stepLabel(60), { key: "SCARMARK.Time.step.minutes", amount: "+1" });
  assert.deepStrictEqual(stepLabel(-3600), { key: "SCARMARK.Time.step.hours", amount: "-1" });
  assert.deepStrictEqual(stepLabel(172800), { key: "SCARMARK.Time.step.days", amount: "+2" });
  assert.deepStrictEqual(stepLabel(90), { key: "SCARMARK.Time.step.minutes", amount: "+1.5" }, "a step no unit divides is told in minutes");
});

test("moonGlyph and skyView: the picture of the phase, the clock and the season of the day", () => {
  assert.strictEqual(moonGlyph({ id: "full" }), "🌕");
  assert.strictEqual(moonGlyph({ id: "new" }), "🌑");
  assert.deepStrictEqual(skyView({ hour: 7, minute: 5, season: { id: "spring", sunrise: 6, sunset: 19 }, moon: { id: "full" } }), {
    clock: "7:05", seasonKey: "SCARMARK.Time.season.spring", sunrise: "6:00", sunset: "19:00", moonGlyph: "🌕", moonKey: "SCARMARK.Time.moon.full"
  });
});

test("monthCells: weeks of cells, null outside the month, the selected and the present day marked, the moon drawn on the days of a phase only", () => {
  const days = Array.from({ length: 10 }, (_, index) => ({ day: index + 1, moon: { id: index === 3 ? "full" : "waxingCrescent", days: index === 3 ? 1 : 2 }, season: index === 0 ? { id: "winter" } : null }));
  const info = { weekLength: 7, firstWeekday: 2, days };
  const events = [{ name: "A", year: 3, month: 2, day: 2, yearly: false }, { name: "B", year: 3, month: 2, day: 2, yearly: false }, { name: "C", year: 3, month: 2, day: 2, yearly: false }];
  const weeks = monthCells({ year: 3, month: 2, info, events, today: { year: 3, month: 2, day: 5 }, selected: 2 });
  assert.deepStrictEqual(weeks[0].slice(0, 3), [null, null, weeks[0][2]]);
  const cells = weeks.flat().filter(Boolean);
  assert.strictEqual(cells.length, 10);
  const first = cells[0];
  assert.deepStrictEqual([first.day, first.seasonId, first.moonGlyph, first.today, first.selected], [1, "winter", "", false, false]);
  const second = cells[1];
  assert.deepStrictEqual([second.selected, second.names, second.more, second.tooltip], [true, ["A", "B", "C"], 0, ["A", "B", "C"]]);
  assert.strictEqual(cells[3].moonGlyph, "🌕");
  assert.strictEqual(cells[4].today, true);
  const other = monthCells({ year: 3, month: 3, info, events: [], today: { year: 3, month: 2, day: 5 }, selected: 0 }).flat().filter(Boolean);
  assert.ok(other.every(cell => !cell.today && !cell.selected), "today is only marked in its own month");
});

test("isReligionSkill: an Esoterics skill of the kind Religion, nothing else", () => {
  assert.strictEqual(isReligionSkill({ system: { category: "esoterics", esotericKind: "religion" } }), true);
  assert.strictEqual(isReligionSkill({ system: { category: "esoterics", esotericKind: "arcane" } }), false);
  assert.strictEqual(isReligionSkill({ system: { category: "skill", esotericKind: "religion" } }), false);
  assert.strictEqual(isReligionSkill(undefined), false);
});

test("esotericsStatistics: the religions by name with their Faith Points, the stored Spirit Capacity, the effective Spirit", () => {
  const skills = [
    { id: "b", name: "Zeta", system: { category: "esoterics", esotericKind: "religion", faithPoints: 4 } },
    { id: "a", name: "Alfa", system: { category: "esoterics", esotericKind: "religion" } },
    { id: "c", name: "Fire", system: { category: "esoterics", esotericKind: "arcane" } }
  ];
  const system = { resources: { spiritCapacity: 9 }, attributes: { spi: { effective: 13 } } };
  const result = esotericsStatistics({ system, sourceSystem: { resources: { spiritCapacity: 7 } } }, skills);
  assert.deepStrictEqual(result, { spiritCapacity: 7, spirit: 13, religions: [{ id: "a", name: "Alfa", fp: 0 }, { id: "b", name: "Zeta", fp: 4 }], manyReligions: true });
  assert.strictEqual(esotericsStatistics({ system, _source: { system: { resources: { spiritCapacity: 5 } } } }, skills).spiritCapacity, 5, "an actor gives its stored data");
  const bare = esotericsStatistics({ system: {} }, []);
  assert.deepStrictEqual(bare, { spiritCapacity: 0, spirit: null, religions: [], manyReligions: false });
  assert.strictEqual(esotericsStatistics({ system }, []).spiritCapacity, 9, "no stored data: the prepared value");
});

test("categorizeEffects: disabled first, then temporary, the rest passive", () => {
  const off = { id: 1, disabled: true, isTemporary: true };
  const timed = { id: 2, disabled: false, isTemporary: true };
  const plain = { id: 3, disabled: false, isTemporary: false };
  assert.deepStrictEqual(categorizeEffects([off, timed, plain]), { temporary: [timed], passive: [plain], inactive: [off] });
  assert.deepStrictEqual(categorizeEffects([]), { temporary: [], passive: [], inactive: [] });
});

test("esotericSplit: sorcery is every skill that is no religion, faith the religions; nothing without a group", () => {
  const arcane = { system: { category: "esoterics", esotericKind: "arcane" } };
  const faith = { system: { category: "esoterics", esotericKind: "religion" } };
  const { sorcery, faith: religions } = esotericSplit({ key: "esoterics", skills: [arcane, faith] });
  assert.deepStrictEqual(sorcery.skills, [arcane]);
  assert.strictEqual(sorcery.noAdd, true);
  assert.deepStrictEqual(religions.skills, [faith]);
  assert.deepStrictEqual(esotericSplit(undefined), { sorcery: null, faith: null });
  assert.ok(SKILL_TABS.some(tab => tab.key === "esoterics"));
});

test("headerSkill and conditionBarPct: the share of the level that is left, the bar kept between 0 and 100", () => {
  assert.deepStrictEqual(headerSkill([{ derived: false }, { id: "v", name: "Vitality", derived: true, system: { esl: 30, level: 40 } }]), { id: "v", name: "Vitality", esl: 30, level: 40, pct: 75, barPct: 75 });
  assert.strictEqual(headerSkill([{ derived: false }]), null);
  assert.strictEqual(headerSkill([{ derived: true, system: { esl: 5, level: 0 } }]).pct, 0);
  assert.deepStrictEqual([conditionBarPct(150), conditionBarPct(-5), conditionBarPct("x"), conditionBarPct(40)], [100, 0, 0, 40]);
});

test("option and optionsOf: the roll-down options of a table of config, the current one selected", () => {
  assert.deepStrictEqual(option("a", "A", "a"), { value: "a", label: "A", selected: true });
  assert.deepStrictEqual(optionsOf({ x: { label: "k.x" }, y: { label: "k.y" } }, "y", key => key.toUpperCase()), [
    { value: "x", label: "K.X", selected: false }, { value: "y", label: "K.Y", selected: true }
  ]);
});

test("getPath: a value by its dotted path, undefined on the way", () => {
  assert.strictEqual(getPath({ a: { b: 3 } }, "a.b"), 3);
  assert.strictEqual(getPath({ a: null }, "a.b"), undefined);
  assert.strictEqual(getPath(undefined, "a.b"), undefined);
  assert.deepStrictEqual(getPath({ a: [1, 2] }, "a.1"), 2);
});
