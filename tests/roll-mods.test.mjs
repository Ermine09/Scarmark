// Roll modifiers: effects add to the TARGET of a roll without changing any stat (rules/roll-mods.mjs), every roll adds them, and the effect sheet offers them as additions only.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ROLL_MOD_GROUPS, ROLL_MOD_KEY_PREFIX } from "../module/config/index.mjs";
import { buildRollMods, rollBonus, actorRollBonus, attributeRoll, skillRoll, additiveRollChanges } from "../module/rules/index.mjs";
import { rollActionTest } from "../module/helpers/actions/rolls.mjs";
import { ScarmarkActorData } from "../module/data/base-actor-schema.mjs";
import { buildEffectTypes, effectKeyLabel } from "../module/view/effects-view.mjs";
import { buildEffectSheet } from "../module/view/effect-sheet-view.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const lang = JSON.parse(readFileSync(join(ROOT, "lang/en.json"), "utf8")).SCARMARK;

beforeEach(() => resetStubState());

test("buildRollMods: every named scope starts at 0, with empty groups for the attributes and the skills", () => {
  const mods = buildRollMods();
  const scopes = ROLL_MOD_GROUPS.flatMap(group => group.scopes);
  assert.ok(scopes.includes("all") && scopes.includes("attack") && scopes.includes("defense") && scopes.includes("shock") && scopes.includes("spell"));
  for (const scope of scopes) assert.strictEqual(mods[scope], 0, scope);
  assert.deepStrictEqual([mods.attribute, mods.skill], [{}, {}]);
  assert.notStrictEqual(buildRollMods().attribute, mods.attribute, "every actor has its own");
});

test("the actor models set up the accumulators before the effects apply", () => {
  const target = {};
  ScarmarkActorData.prototype.prepareBaseData.call(target);
  assert.ok(target.mods && target.rollMods, "mods and rollMods");
  assert.strictEqual(target.rollMods.all, 0);
});

test("rollBonus: the modifiers of every roll plus those of the roll's scopes, stacking, negative allowed", () => {
  const mods = { ...buildRollMods(), all: 5, allAttributes: 2, attack: 10, attribute: { dex: 10 }, skill: { Stealth: 15 } };
  assert.strictEqual(rollBonus(mods, ["attack"]), 15);
  assert.strictEqual(rollBonus(mods, attributeRoll("dex")), 5 + 2 + 10);
  assert.strictEqual(rollBonus(mods, attributeRoll("str")), 5 + 2, "another attribute only gets the broad ones");
  assert.strictEqual(rollBonus(mods, skillRoll("stealth")), 5 + 15, "a skill name is matched without regard to case");
  assert.strictEqual(rollBonus(mods, ["defense"]), 5);
  assert.strictEqual(rollBonus({ ...buildRollMods(), all: 10, defense: -15 }, ["defense"]), -5, "a penalty");
  assert.strictEqual(rollBonus(mods, ["all", "attack"]), 15, "all is never counted twice");
  assert.strictEqual(rollBonus(undefined, ["attack"]), 0);
  assert.strictEqual(rollBonus({ attack: "x", all: null }, ["attack"]), 0, "what is not a number counts for nothing");
  assert.strictEqual(actorRollBonus({ system: { rollMods: mods } }, ["attack"]), 15);
  assert.strictEqual(actorRollBonus(null, ["attack"]), 0);
});

test("a DEX test of an actor with +10 on it: DEX 12 x 5 = 60, plus 10 = 70, and the attribute stays 12", async () => {
  const actor = { id: "a", name: "Mara", items: [], system: { attributes: { dex: { effective: 12 } }, rollMods: { ...buildRollMods(), attribute: { dex: 10 } } } };
  stubState.rolls.push(33);
  await rollActionTest(actor, "attribute:dex");
  assert.match(stubState.chat[0].content, /\b70\b/, "the card shows the target 70");
  assert.strictEqual(actor.system.attributes.dex.effective, 12);
});

test("a skill test gets the skill's modifier and the broad ones; the cap still applies", async () => {
  const skill = { type: "skill", name: "Stealth", system: { esl: 40 } };
  const actor = { id: "a", name: "Mara", items: [skill], system: { attributes: {}, rollMods: { ...buildRollMods(), all: 5, skill: { STEALTH: 10 } } } };
  stubState.rolls.push(33);
  await rollActionTest(actor, "skill:Stealth");
  assert.match(stubState.chat[0].content, /\b55\b/, "40 + 5 + 10");
  actor.system.rollMods.all = 80;
  stubState.rolls.push(33);
  await rollActionTest(actor, "skill:Stealth");
  assert.match(stubState.chat[1].content, /\b95\b/, "capped at 95");
});

test("a trap's roll scales the score and has a floor: ESL 80 x 0.4 + 25 = 57, DEX 6 x 2 - 15 stops at 5", async () => {
  const skill = { type: "skill", name: "Stealth", system: { esl: 80 } };
  const actor = { id: "a", name: "Mara", items: [skill], system: { attributes: { dex: { effective: 6 } }, rollMods: buildRollMods() } };
  stubState.rolls.push(33, 33);
  await rollActionTest(actor, "skill:Stealth", 25, 0.4, 5);
  assert.match(stubState.chat[0].content, /\b57\b/);
  await rollActionTest(actor, "attribute:dex", -15, 2, 5);
  assert.match(stubState.chat[1].content, /\b5\b/);
});

test("an effect change that is a roll modifier is always an addition", () => {
  const changes = [{ key: `${ROLL_MOD_KEY_PREFIX}attack`, type: "override", value: 5 }, { key: "system.mods.defense", type: "override", value: 2 }, { key: `${ROLL_MOD_KEY_PREFIX}all`, value: 1 }];
  assert.deepStrictEqual(additiveRollChanges(changes).map(change => change.type), ["add", "override", "add"]);
  assert.deepStrictEqual(additiveRollChanges(undefined), []);
});

const picker = () => buildEffectTypes({ parent: null, transfer: false }, { skillNames: ["Stealth"], localize: key => key });

test("the effect picker offers every roll scope, one test per attribute and one per skill", () => {
  const options = picker().types.find(entry => entry.type === "character").groups.flatMap(group => group.options.map(([key]) => key));
  for (const scope of ROLL_MOD_GROUPS.flatMap(group => group.scopes)) assert.ok(options.includes(`${ROLL_MOD_KEY_PREFIX}${scope}`), scope);
  assert.ok(options.includes(`${ROLL_MOD_KEY_PREFIX}attribute.dex`));
  assert.ok(options.includes(`${ROLL_MOD_KEY_PREFIX}skill.Stealth`));
  const weapon = picker().types.find(entry => entry.type === "weapon").groups.flatMap(group => group.options.map(([key]) => key));
  assert.ok(!weapon.some(key => key.startsWith(ROLL_MOD_KEY_PREFIX)), "an effect on a weapon changes the weapon, not a roll");
});

test("every roll scope has its words in lang/en.json", () => {
  for (const scope of ROLL_MOD_GROUPS.flatMap(group => group.scopes)) assert.ok(lang.EffectPicker.roll[scope], scope);
  for (const group of ROLL_MOD_GROUPS) assert.ok(lang.EffectPicker[group.label.split(".").at(-1)], group.label);
});

test("the Changes column names a roll modifier in words, and leaves an unknown scope as it is", () => {
  const t = key => ({ "SCARMARK.EffectShort.rollPrefix": "Roll", "SCARMARK.Attribute.dex": "Dexterity", "SCARMARK.Test": "Test", "SCARMARK.EffectPicker.roll.attack": "Attack rolls" })[key] ?? key;
  assert.strictEqual(effectKeyLabel(`${ROLL_MOD_KEY_PREFIX}attribute.dex`, t), "Roll: Dexterity Test");
  assert.strictEqual(effectKeyLabel(`${ROLL_MOD_KEY_PREFIX}skill.Stealth`, t), "Roll: Stealth Test");
  assert.strictEqual(effectKeyLabel(`${ROLL_MOD_KEY_PREFIX}attack`, t), "Roll: Attack rolls");
  assert.strictEqual(effectKeyLabel(`${ROLL_MOD_KEY_PREFIX}mystery`, t), `${ROLL_MOD_KEY_PREFIX}mystery`);
});

test("the type roll-down of a roll modifier row offers only add; other rows offer more", () => {
  const rows = buildEffectSheet({ system: { changes: [{ key: `${ROLL_MOD_KEY_PREFIX}attack`, value: 5 }, { key: "system.mods.defense", value: 1 }] } }, { picker: picker(), localize: key => key, onItem: false }).rows;
  assert.deepStrictEqual(rows[0].typeOptions.map(option => option.value), ["add"]);
  assert.ok(rows[1].typeOptions.length > 1);
});

/** Every roll of the helpers adds the roll modifiers: a d100 target is never capped without them. A roll that does not is listed here, with the reason. */
const EXEMPT = [{ file: "combat/resolve.mjs", snippet: "capTarget(halve ?", why: "the defender's bonus is in `mod`, which `full` is built from" }, { file: "treatment.mjs", snippet: "capTarget(skill + treatmentBonus(", why: "the healer's skill is typed in by the player: there is no healing actor whose effects could count" }];
/** The rolls with no actor of their own (the care of a wound, see EXEMPT). */
const NO_ROLLER = ["const { roll, level, note } = await rollD100(target);"];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (name.endsWith(".mjs")) yield path;
  }
}

test("no roll of the helpers skips the roll modifiers (every capTarget( adds actorRollBonus)", () => {
  const base = join(ROOT, "module/helpers");
  const found = [];
  const skipped = [];
  for (const file of walk(base)) {
    const short = file.slice(base.length + 1).replaceAll("\\", "/");
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const code = line.trim();
      if (!code.includes("capTarget(") || code.startsWith("*") || code.startsWith("//") || code.startsWith("/**") || code.startsWith("import ")) continue;
      found.push(short);
      if (!code.includes("actorRollBonus(") && !EXEMPT.some(entry => entry.file === short && code.includes(entry.snippet))) skipped.push(`${short}: ${code}`);
    }
  }
  assert.ok(found.length >= 12, `the scan found the rolls (${found.length})`);
  assert.deepStrictEqual(skipped, []);
  for (const entry of EXEMPT) assert.ok(readFileSync(join(base, entry.file), "utf8").includes(entry.snippet), `stale exemption: ${entry.file}`);
  const resolve = readFileSync(join(base, "combat/resolve.mjs"), "utf8");
  assert.match(resolve, /defenseScopes = \["defense", defense\]/);
  assert.match(resolve, /actorRollBonus\(target, defenseScopes\)/);
  assert.match(resolve, /rollD100\(dTarget, target, defenseScopes\)/);
  assert.match(readFileSync(join(base, "maneuvers.mjs"), "utf8"), /scopes = \["defense", kind\]/);
});

test("every d100 roll of the helpers passes who rolls and what the roll is, so an effect can force its outcome", () => {
  const base = join(ROOT, "module/helpers");
  const calls = [];
  for (const file of walk(base)) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const code = line.trim();
      if (!code.includes("rollD100(") || code.startsWith("*") || code.startsWith("//") || code.startsWith("/**") || code.startsWith("import ") || code.startsWith("export async function rollD100(")) continue;
      calls.push(code);
    }
  }
  assert.ok(calls.length >= 12, `the scan found the rolls (${calls.length})`);
  assert.deepStrictEqual(calls.filter(code => !/rollD100\([^,()]+(\.[\w]+)*, [\w.]+, [^)]+\)/.test(code) && !NO_ROLLER.includes(code)), []);
});

test("every scope a roll names as a string is a scope of ROLL_MOD_GROUPS (a typo would silently add 0)", () => {
  const valid = new Set(ROLL_MOD_GROUPS.flatMap(group => group.scopes));
  const base = join(ROOT, "module");
  const named = [];
  for (const file of walk(base)) {
    // Written in the call, in a scopes list kept for the bonus and the forced outcome, or in the call of the roll.
    for (const call of readFileSync(file, "utf8").matchAll(/(?:actorRollBonus\([\w.]+, |[sS]copes = |rollD100\([\w.]+, [\w.]+, )\[([^\]]*)\]/g)) {
      for (const [, scope] of call[1].matchAll(/"([^"]+)"/g)) named.push(scope);
    }
  }
  assert.ok(named.length >= 10, `the scan found the scopes (${named.length})`);
  assert.deepStrictEqual(named.filter(scope => !valid.has(scope)), []);
});
