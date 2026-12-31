// The one chat card of a potion use (view/potion-card.mjs): its lines in order, for each target and each turn of the use.
import { test } from "node:test";
import assert from "node:assert";
import { potionCardLines, doseTestPrompt } from "../module/view/potion-card.mjs";

// The key and the values, so a test sees which line came and with what.
const format = (key, data = {}) => `${key.replace("SCARMARK.Potion.card.", "")}${Object.keys(data).length ? ` ${JSON.stringify(data)}` : ""}`;
const keys = (lines) => lines.map(line => line.split(" ")[0]);

test("potion card: drunk by the user's own character, each line that took hold with what it changes and how long, then the toxicity", () => {
  const lines = potionCardLines(format, { actor: "Mara", item: "Nesmrtelník", target: "creature", on: null, effects: [{ name: "Nesmrtelník", changes: "Injury -3", length: "30 min" }], toxicity: { value: 20, on: "Mara", skill: "Tuhý kořínek" } });
  assert.deepStrictEqual(keys(lines), ["self", "effect", "toxicity"]);
  assert.match(lines[1], /"name":"Nesmrtelník","details":"Injury -3; 30 min"/);
  assert.match(lines[2], /"value":20,"skill":"Tuhý kořínek"/);
});

test("potion card: a line that acts at once says so, one that waits says when it starts, one with nothing to show only its name", () => {
  const lines = potionCardLines(format, { actor: "Mara", item: "X", target: "creature", on: null, effects: [{ name: "Hned", changes: "Condition +2", immediate: true }, { name: "Potom", changes: "STR -1", delay: "10 min", length: "1 h" }, { name: "Spánek" }] });
  assert.deepStrictEqual(keys(lines), ["self", "effect", "effect", "effectPlain"]);
  assert.match(lines[1], /"details":"Condition \+2; now"/);
  assert.match(lines[2], /"details":"STR -1; startsIn {\\"length\\":\\"10 min\\"}"/);
});

test("potion card: poured into another creature, after a fight won; the note for a person comes last", () => {
  const lines = potionCardLines(format, { actor: "Mara", item: "Štěně", target: "creature", on: "Gobr", fight: "won", effects: [{ name: "Spánek" }], note: "Usne." });
  assert.deepStrictEqual(keys(lines), ["other", "fightWon", "effectPlain", "Usne."]);
});

test("potion card: a fight lost spills the dose and the card says nothing else", () => {
  const lines = potionCardLines(format, { actor: "Mara", item: "Štěně", target: "creature", on: "Gobr", fight: "lost", effects: [{ name: "Spánek" }], toxicity: { value: 20, on: "Gobr", skill: "x" }, note: "Usne." });
  assert.deepStrictEqual(keys(lines), ["other", "fightLost"]);
});

test("potion card: a repeat dose says only the toxicity took hold, or nothing when there is none", () => {
  assert.deepStrictEqual(keys(potionCardLines(format, { actor: "Mara", item: "Opium", target: "creature", on: null, repeat: true, toxicity: { value: 30, on: "Mara", skill: "x" } })), ["self", "repeat", "toxicity"]);
  assert.deepStrictEqual(keys(potionCardLines(format, { actor: "Mara", item: "Snížek", target: "creature", on: null, repeat: true })), ["self", "repeatNothing"]);
});

test("potion card: a blade says what it carries instead of its line names; a wound and an armor name the item", () => {
  assert.deepStrictEqual(keys(potionCardLines(format, { actor: "Mara", item: "Čaropal I", target: "weapon", on: "Dýka", effects: [{ name: "nese jed: Čaropal I" }], coat: 50 })), ["weapon", "coatToxic"]);
  assert.deepStrictEqual(keys(potionCardLines(format, { actor: "Mara", item: "Jed", target: "weapon", on: "Dýka" })), ["weapon", "coat"]);
  const wound = potionCardLines(format, { actor: "Mara", item: "Hořeruš", target: "wound", on: "Horečka", effects: [{ name: "Hořeruš", changes: "Wound Level -1", immediate: true }], toxicity: { value: 20, on: "Mara", skill: "x" } });
  assert.deepStrictEqual(keys(wound), ["wound", "effect", "toxicity"]);
  assert.match(wound[0], /"target":"Horečka"/);
  assert.deepStrictEqual(keys(potionCardLines(format, { actor: "Mara", item: "Ohňolam", target: "armor", on: "Kyrys" })), ["armor"]);
});

test("doseTestPrompt: who rolls what, against a poison or against the toxicity of a potion", () => {
  assert.strictEqual(keys([doseTestPrompt(format, { target: "Gobr", test: "Tuhý kořínek", name: "Čaropal I" })])[0], "poisonTest");
  assert.strictEqual(keys([doseTestPrompt(format, { target: "Mara", test: "Tuhý kořínek", name: "Opium", potion: true })])[0], "toxicityTest");
});

test("potion card: a line that changes no stat says what it does from its description; a change wins over the description", () => {
  const lines = potionCardLines(format, { actor: "Mara", item: "Vetměkuk", target: "creature", on: null, effects: [{ name: "Vetměkuk", text: "Vidění ve tmě (6 m)", length: "1 h" }, { name: "B", changes: "STR +1", text: "ignored" }] });
  assert.match(lines[1], /"details":"Vidění ve tmě \(6 m\); 1 h"/);
  assert.match(lines[2], /"details":"STR \+1"/);
});
