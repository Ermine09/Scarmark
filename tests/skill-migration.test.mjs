// The move of the old skill items to the skill list (foundry/skill-migration.mjs): what an actor keeps, what is deleted and what is left as an item, the once-per-world guard and the conversion of the creation data of a new actor. The rule itself (rules/skills.mjs skillsFromItems) is tested in tests/skill-list.test.mjs.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { SYSTEM_ID, SETTINGS } from "../module/constants.mjs";
import { SKILLS } from "../module/config/index.mjs";
import { migrateSkills, migrateSkillsOnce, convertCreationData } from "../module/foundry/skill-migration.mjs";

const KEY = SKILLS[0].key;
const saved = { actors: globalThis.game.actors, scenes: globalThis.game.scenes, users: globalThis.game.users, user: globalThis.game.user, packs: globalThis.game.packs };
const flag = `${SYSTEM_ID}.${SETTINGS.skillsMigrated}`;

beforeEach(() => {
  resetStubState();
  stubState.settings.set(flag, false);
  Object.assign(globalThis.game, { actors: [], scenes: [], packs: [], users: [], user: { isGM: true, isActiveGM: true } });
  globalThis.game.settings.set = async (scope, key, value) => { stubState.settings.set(`${scope}.${key}`, value); };
});
afterEach(() => { Object.assign(globalThis.game, saved); });

/** An item of an old world: a skill of the list under its key, or one the list does not know. */
const skillItem = (name, level = 30) => ({ id: `i-${name}`, _id: `i-${name}`, name, type: "skill", system: { level, faithPoints: 0, notes: "" } });

/** An actor that records its updates and the items it lost. */
function actor(items, skills = {}) {
  const log = { updates: [], deleted: [] };
  return {
    name: "Mara", system: { skills }, _source: { system: { skills } }, items, log,
    update: async (data) => { log.updates.push(data); },
    deleteEmbeddedDocuments: async (type, ids) => { log.deleted.push(...ids); }
  };
}

test("migrateSkills: the skill items the list knows become stored skills and are deleted; an unknown one stays", async () => {
  const mara = actor([skillItem(KEY, 40), skillItem("Nonexistent Art")]);
  globalThis.game.actors = [mara];
  await migrateSkills();
  assert.deepStrictEqual(mara.log.deleted, [`i-${KEY}`]);
  assert.strictEqual(mara.log.updates[0]["system.skills"][KEY].level, 40);
  assert.strictEqual(stubState.settings.get(flag), true, "the world is marked as migrated");
  assert.strictEqual(stubState.chat.length, 1, "the GMs get one report");
});

test("migrateSkills: an actor with no skill items is left alone and nothing is reported", async () => {
  const mara = actor([{ id: "g", type: "gear", name: "Rope" }]);
  globalThis.game.actors = [mara];
  await migrateSkills();
  assert.deepStrictEqual(mara.log, { updates: [], deleted: [] });
  assert.strictEqual(stubState.chat.length, 0);
  assert.strictEqual(stubState.settings.get(flag), true);
});

test("migrateSkills: a player does nothing, and the world is not marked", async () => {
  globalThis.game.user = { isGM: false };
  const mara = actor([skillItem(KEY)]);
  globalThis.game.actors = [mara];
  await migrateSkills();
  assert.deepStrictEqual(mara.log.deleted, []);
  assert.strictEqual(stubState.settings.get(flag), false);
});

test("migrateSkillsOnce: only the active GM, and only until the world is marked", async () => {
  const mara = actor([skillItem(KEY)]);
  globalThis.game.actors = [mara];
  globalThis.game.user = { isGM: true, isActiveGM: false };
  await migrateSkillsOnce();
  assert.deepStrictEqual(mara.log.deleted, [], "a GM who is not the active one waits");
  globalThis.game.user = { isGM: true, isActiveGM: true };
  await migrateSkillsOnce();
  assert.strictEqual(mara.log.deleted.length, 1);
  mara.log.deleted.length = 0;
  mara.items = [skillItem(KEY)];
  await migrateSkillsOnce();
  assert.deepStrictEqual(mara.log.deleted, [], "once the setting is on, the ready step does nothing");
});

test("convertCreationData: the known skill items of a new actor become its stored skills; nothing to convert is null", () => {
  assert.strictEqual(convertCreationData({ items: [{ type: "gear", name: "Rope" }] }), null);
  assert.strictEqual(convertCreationData({}), null);
  const known = skillItem(KEY, 55);
  const other = { type: "gear", name: "Rope" };
  const result = convertCreationData({ items: [known, other], system: { skills: {} } });
  assert.deepStrictEqual(result.items, [other]);
  assert.strictEqual(result.system.skills[KEY].level, 55);
});
