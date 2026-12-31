// Male and female forms: the gender of a character (not chosen, a bonny lass, a strapping lad), the Personality roll-down that follows it, and an action message with two forms ("he fell|she fell").
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTION_TRIGGER_USED, ACTION_DEFAULTS, GENDERS, GENDERED_LANGUAGES, PERSONALITIES } from "../module/config/index.mjs";
import { genderForm, fillMessage } from "../module/rules/index.mjs";
import { newRun } from "../module/helpers/actions/shared.mjs";
import { messageAction } from "../module/helpers/actions/messages.mjs";
import { personalityChoices, genderChoices } from "../module/view/actor-view.mjs";
import ScarmarkCharacterData from "../module/data/actor-character.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const lang = (file) => JSON.parse(readFileSync(join(ROOT, "lang", file), "utf8")).SCARMARK;

test("genderForm: the female form for a woman, the male form for a man, for none and for anything else", () => {
  const text = "{character} upadl|{character} upadla";
  assert.strictEqual(genderForm(text, "female"), "{character} upadla");
  assert.strictEqual(genderForm(text, "male"), "{character} upadl");
  assert.strictEqual(genderForm(text, ""), "{character} upadl", "not chosen reads as male");
  assert.strictEqual(genderForm(text, undefined), "{character} upadl", "an NPC has no gender");
  assert.strictEqual(genderForm("Bez podob.", "female"), "Bez podob.", "no separator: both forms");
  assert.strictEqual(genderForm("a|b|c", "female"), "b|c", "only the first separator divides");
  assert.strictEqual(genderForm(undefined, "female"), "");
});

test("fillMessage: two forms only when the action says so; then the names go in", () => {
  const text = " {character} otevřel {item}.|{character} otevřela {item}. ";
  assert.strictEqual(fillMessage(text, { character: "Mara", item: "truhlu", gender: "female", forms: true }), "Mara otevřela truhlu.");
  assert.strictEqual(fillMessage(text, { character: "Bor", item: "truhlu", gender: "male", forms: true }), "Bor otevřel truhlu.");
  assert.strictEqual(fillMessage("A|B", { gender: "female" }), "A|B", "without the box a | is plain text");
});

test("a message action with two forms speaks of the character as she or he is", () => {
  const action = { ...ACTION_DEFAULTS, kind: "message", messageForms: true, message: "{character} otevřel {item}.|{character} otevřela {item}." };
  const say = (actor) => {
    const run = newRun(actor);
    messageAction({ trigger: ACTION_TRIGGER_USED, run, item: { name: "truhlu" } }, action, actor);
    return run.trace.find(entry => entry.type === "line").data.message;
  };
  const person = (name, gender) => ({ name, getActiveTokens: () => [], system: { gender } });
  assert.strictEqual(say(person("Mara", "female")), "Mara otevřela truhlu.");
  assert.strictEqual(say(person("Bor", "male")), "Bor otevřel truhlu.");
  assert.strictEqual(say(person("Nikdo", "")), "Nikdo otevřel truhlu.");
  assert.strictEqual(say({ name: "Vlk", getActiveTokens: () => [] }), "Vlk otevřel truhlu.", "an actor without a gender field");
  assert.strictEqual(ACTION_DEFAULTS.messageForms, false, "an older action has one form");
});

test("the Personality roll-down follows the gender; not chosen keeps the plain form", () => {
  assert.deepStrictEqual(personalityChoices(PERSONALITIES, "").map(choice => choice.label), Object.values(PERSONALITIES));
  assert.deepStrictEqual(personalityChoices(PERSONALITIES, "male")[1], { key: "practical", label: "SCARMARK.PersonalityOf.male.practical" });
  assert.deepStrictEqual(personalityChoices(PERSONALITIES, "female")[1], { key: "practical", label: "SCARMARK.PersonalityOf.female.practical" });
  assert.deepStrictEqual(personalityChoices(PERSONALITIES, "other").map(choice => choice.label), Object.values(PERSONALITIES), "an unknown gender");
  assert.deepStrictEqual(genderChoices().map(choice => choice.key), ["female", "male"], "a bonny lass first, as asked");
});

test("a character stores its gender, blank by default, one of GENDERS", () => {
  const field = ScarmarkCharacterData.defineSchema().gender;
  assert.strictEqual(field.options.initial, "");
  assert.deepStrictEqual(field.options.choices, ["", ...GENDERS]);
  assert.ok(GENDERED_LANGUAGES.includes("cs"));
});

test("the gender and personality texts are in both lang files; Czech has both forms", () => {
  for (const file of ["en.json", "cs.json"]) {
    const text = lang(file);
    assert.ok(text.Gender.label && text.Action.messageForms && text.Action.messageFormsHint && text.Action.messageFormsPlaceholder, file);
    for (const gender of GENDERS) {
      assert.ok(text.Gender[gender], `${file} ${gender}`);
      for (const key of Object.keys(PERSONALITIES)) assert.ok(text.PersonalityOf[gender][key], `${file} ${gender} ${key}`);
    }
  }
  const cs = lang("cs.json");
  assert.deepStrictEqual([cs.PersonalityOf.male.practical, cs.PersonalityOf.female.practical, cs.Gender.male, cs.Gender.female], ["Pragmatický", "Pragmatická", "kluk jak buk", "holka krev a mlíko"]);
});
