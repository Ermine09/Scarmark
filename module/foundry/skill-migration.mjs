/**
 * The move of the old skill items to the skill list (since 1.2.0): an actor's skill items the list knows become its stored skills (system.skills) and are deleted; the ones it does not know stay as they are and are reported to the GM. The rule is rules/skills.mjs skillsFromItems.
 * Runs once per world, on the client of the active GM, at ready (setting skillsMigrated): the world actors, the unlinked tokens of every scene and the actors of the world's own compendiums. game.scarmark.migrateSkills runs it again (an old compendium imported later). An actor created later with old skill items is converted when it is created (convertCreationData, foundry/actor-hooks.mjs).
 */
import { SYSTEM_ID, SETTINGS } from "../constants.mjs";
import { SKILLS } from "../config/index.mjs";
import { skillsFromItems, slug } from "../rules/index.mjs";
import { skillName } from "../helpers/skills.mjs";
import { speak, cardHtml, cardLine } from "../helpers/chat.mjs";
import { esc } from "../helpers/escape.mjs";
import { writeUnlocked } from "../helpers/packs.mjs";
import { gmIds } from "../helpers/gm-relay.mjs";

/** slug of the shown name of every skill of the list -> its key: an item without its English original (renamed by hand, a stripped export) is found by its name in the user's language. */
const keyByName = () => new Map(SKILLS.map(skill => [slug(skillName(skill.key)), skill.key]));

/** Whether an actor of this type has skills (a container actor has none). */
const hasSkills = (actor) => !!actor?.system && ("skills" in actor.system);

/**
 * Move the skill items of one actor. Returns what was found for the report, null when it has no skill items.
 * @param {Actor} actor a world actor, a token's actor or a compendium actor
 */
async function migrateActor(actor) {
  if (!hasSkills(actor) || !actor.items.some(item => item.type === "skill")) return null;
  const { skills, moved, unknown } = skillsFromItems(actor.items, actor._source.system.skills, keyByName());
  if (moved.length) {
    await actor.update({ "system.skills": skills });
    await actor.deleteEmbeddedDocuments("Item", moved.map(entry => entry.id));
  }
  return { name: actor.name, unknown: unknown.map(entry => entry.name), differs: moved.filter(entry => entry.differs).map(entry => entry.name), moved: moved.length };
}

/** The actors to migrate: the world's, then the actors of the unlinked tokens (after their base actors, whose items they share), then those of the world's own Actor compendiums (unlocked for the time of it). */
async function migrateAll() {
  const reports = [];
  const add = (report) => report && reports.push(report);
  for (const actor of game.actors) add(await migrateActor(actor));
  for (const scene of game.scenes) {
    for (const token of scene.tokens) if (!token.actorLink && token.actor) add(await migrateActor(token.actor));
  }
  for (const pack of game.packs.filter(p => p.documentName === "Actor" && p.metadata.packageType === "world")) {
    await writeUnlocked(pack, async () => { for (const actor of await pack.getDocuments()) add(await migrateActor(actor)); });
  }
  return reports;
}

/** Whisper the GMs what the migration could not do alone: skills the list does not know (left as items) and skills whose item said something else than the list (the list wins). */
async function report(reports) {
  const line = (key, entries) => entries.map(entry => cardLine(esc(game.i18n.format(key, entry)))).join("");
  const unknown = reports.filter(r => r.unknown.length).map(r => ({ actor: r.name, skills: r.unknown.join(", ") }));
  const differs = reports.filter(r => r.differs.length).map(r => ({ actor: r.name, skills: r.differs.join(", ") }));
  const moved = reports.reduce((sum, r) => sum + r.moved, 0);
  const body = cardLine(esc(game.i18n.format("SCARMARK.SkillMigration.moved", { skills: moved, actors: reports.filter(r => r.moved).length })))
    + (unknown.length ? cardLine(esc(game.i18n.localize("SCARMARK.SkillMigration.unknownTitle"))) + line("SCARMARK.SkillMigration.entry", unknown) : "")
    + (differs.length ? cardLine(esc(game.i18n.localize("SCARMARK.SkillMigration.differsTitle"))) + line("SCARMARK.SkillMigration.entry", differs) : "");
  await speak(null, cardHtml({ title: esc(game.i18n.localize("SCARMARK.SkillMigration.title")), body }), { whisper: gmIds(), alias: game.i18n.localize("SCARMARK.SkillMigration.title") });
}

/** Move every old skill item of the world to the skill list and report it (game.scarmark.migrateSkills). GM only. */
export async function migrateSkills() {
  if (!game.user.isGM) return;
  const reports = await migrateAll();
  if (reports.length) await report(reports);
  await game.settings.set(SYSTEM_ID, SETTINGS.skillsMigrated, true);
}

/** The ready step: the migration, once per world, on the active GM's client. */
export async function migrateSkillsOnce() {
  if (!game.user.isActiveGM || game.settings.get(SYSTEM_ID, SETTINGS.skillsMigrated)) return;
  await migrateSkills();
}

/**
 * The creation data of a new actor with old skill items (an old export, an import macro, a drag from an old compendium): the items the list knows become its stored skills. Returns the changes for updateSource, null when there is nothing to convert.
 * @param {object} data the creation data
 */
export function convertCreationData(data) {
  const items = data.items ?? [];
  if (!items.some(item => item.type === "skill")) return null;
  const { skills, moved } = skillsFromItems(items, data.system?.skills, keyByName());
  if (!moved.length) return null;
  const gone = new Set(moved.map(entry => entry.item));
  return { items: items.filter(item => !gone.has(item)), system: { skills } };
}
