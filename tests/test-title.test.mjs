// The title of a test card (helpers/dice/shared.mjs testTitle): one language key with the name in it, so each language says it its own way.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { testTitle } from "../module/helpers/dice/shared.mjs";

test("testTitle asks the language for the whole title, with the name in it", () => {
  const asked = [];
  globalThis.game.i18n.format = (key, data) => { asked.push([key, data]); return `${key}:${data.name}`; };
  assert.strictEqual(testTitle("Agility"), "SCARMARK.TestTitle:Agility");
  assert.deepStrictEqual(asked, [["SCARMARK.TestTitle", { name: "Agility" }]]);
});

test("English keeps '<name> Test', Czech says 'Prokaž <name>'", () => {
  const read = (lang) => JSON.parse(readFileSync(new URL(`../lang/${lang}.json`, import.meta.url), "utf8")).SCARMARK.TestTitle;
  assert.strictEqual(read("en").replace("{name}", "Agility"), "Agility Test");
  assert.strictEqual(read("cs").replace("{name}", "Hbitost"), "Prokaž Hbitost");
});

test("a skill test has a title of its own: English keeps '<name> Test', Czech asks '<name> - obstojíš?'; an attribute test keeps 'Prokaž <name>'", async () => {
  const { skillTestTitle } = await import("../module/helpers/dice/shared.mjs");
  const asked = [];
  globalThis.game.i18n.format = (key, data) => { asked.push(key); return `${key}:${data.name}`; };
  assert.strictEqual(skillTestTitle("Lockpicking"), "SCARMARK.TestTitleSkill:Lockpicking");
  assert.deepStrictEqual(asked, ["SCARMARK.TestTitleSkill"]);
  const read = (lang, key) => JSON.parse(readFileSync(new URL(`../lang/${lang}.json`, import.meta.url), "utf8")).SCARMARK[key];
  assert.strictEqual(read("en", "TestTitleSkill").replace("{name}", "Lockpicking"), "Lockpicking Test");
  assert.strictEqual(read("cs", "TestTitleSkill").replace("{name}", "Páčení zámků"), "Páčení zámků - obstojíš?");
  assert.strictEqual(read("cs", "TestTitle").replace("{name}", "Hbitost"), "Prokaž Hbitost");
});

test("the Czech words of the defense choice and the renamed terms", () => {
  const cs = JSON.parse(readFileSync(new URL("../lang/cs.json", import.meta.url), "utf8")).SCARMARK;
  assert.deepStrictEqual([cs.CombatAuto.chooseDefense, cs.CombatAuto.ignore, cs.CombatAuto.block, cs.CombatAuto.dodge], ["Nuž, obránče, jak se uchráníš?", "Přijmout ránu", "Kryt", "Úskok"]);
  assert.deepStrictEqual([cs.Attribute.sta, cs.Attribute.per, cs.Condition, cs.Specialization, cs.CombatAuto.addWound, cs.Action.verbConsumed], ["Pevnost těla", "Postřeh", "Čilost", "Zběhlost", "Utrpět újmu", "{actor} požívá {item}"]);
  assert.strictEqual(cs.CombatAuto.stumbleTest, "Vrávorání");
  assert.ok(!JSON.stringify(cs).includes("Dějostr"), "the Game Master is Dějestrůjce everywhere");
});

