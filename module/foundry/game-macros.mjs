/** The games of the challenges as macros: when a GM starts the world, the games the system ships (scripts/games/<file>.js, config/challenges.mjs CHALLENGE_GAME_FILES) are made in the games folder, and the ones the system made are kept up to date. A macro somebody else made under the name of a game is put away in a folder of its own, never overwritten. */
import { SYSTEM_ID, SETTINGS, FLAGS } from "../constants.mjs";
import { CHALLENGE_GAME_FILES, CHALLENGE_BACKUP } from "../config/index.mjs";
import { gameMacroPlan } from "../rules/index.mjs";
import { nameKey } from "../rules/names.mjs";
import { isActiveGM } from "../helpers/gm-relay.mjs";
import { listChallengeGames } from "../helpers/challenges.mjs";
import { ensureFolder } from "../helpers/folders.mjs";

/** The text of a shipped game, or null when it cannot be read. */
async function sourceOf(file) {
  try {
    const response = await globalThis.fetch(foundry.utils.getRoute(`systems/${SYSTEM_ID}/scripts/games/${file}.js`));
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/** The macro of a shipped game in the world: the one the system made (found by its flag, even renamed), else a game of the folder with the name. */
function existingOf({ file, name, was = [] }) {
  const made = game.macros.find(macro => macro.getFlag(SYSTEM_ID, FLAGS.gameFile) === file);
  if (made) return made;
  const named = listChallengeGames().find(entry => [name, ...was].some(known => nameKey(entry.name) === nameKey(known)));
  return named ? game.macros.find(macro => macro.uuid === named.macroUuid) : null;
}

/** Make or update the shipped games (the active GM does it, once, when the world is ready). */
export async function installGameMacros() {
  const folderName = String(game.settings.get(SYSTEM_ID, SETTINGS.challengeFolder) ?? "").trim();
  if (!isActiveGM() || !folderName) return;
  const done = { created: 0, updated: 0, kept: 0, missing: [] };
  try {
    const folder = await ensureFolder("Macro", folderName);
    for (const entry of CHALLENGE_GAME_FILES) {
      const source = await sourceOf(entry.file);
      if (source === null) {
        done.missing.push(entry.file);
        continue;
      }
      const found = existingOf(entry);
      // A game that has got a new name (`was` lists the old ones) is renamed in the world too; any other name is the owner's and stays.
      if (found && found.name !== entry.name && (entry.was ?? []).some(known => nameKey(known) === nameKey(found.name))) await found.update({ name: entry.name });
      const plan = gameMacroPlan(found && { command: found.command, managed: Boolean(found.getFlag(SYSTEM_ID, FLAGS.gameFile)) }, source);
      // Same text: only a stale bet kind (a macro made before it was stored) is put right.
      if (plan === "none") {
        if (found.getFlag(SYSTEM_ID, FLAGS.betKind) !== (entry.bet ?? "ante")) await found.setFlag(SYSTEM_ID, FLAGS.betKind, entry.bet ?? "ante");
        continue;
      }
      if (plan === "update") {
        await found.update({ command: source, [`flags.${SYSTEM_ID}.${FLAGS.gameFile}`]: entry.file, [`flags.${SYSTEM_ID}.${FLAGS.betKind}`]: entry.bet ?? "ante" });
        done.updated++;
        continue;
      }
      if (plan === "backup") {
        const backup = await ensureFolder("Macro", `${folderName}${CHALLENGE_BACKUP.folder}`);
        await found.update({ folder: backup.id, name: `${found.name}${CHALLENGE_BACKUP.macro}` });
        done.kept++;
      }
      await foundry.documents.Macro.create({ name: entry.name, type: "script", scope: "global", command: source, folder: folder.id, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }, flags: { [SYSTEM_ID]: { [FLAGS.gameFile]: entry.file, [FLAGS.betKind]: entry.bet ?? "ante" } } });
      done.created++;
    }
  } catch (error) {
    console.error("Scarmark | the games could not be made as macros", error);
    return;
  }
  if (done.created || done.updated) ui.notifications.info(game.i18n.format("SCARMARK.Challenge.gamesInstalled", done));
  // The game files are not on the server (the scripts/games folder was not uploaded): the games in the world stay as they were, so say it.
  if (done.missing.length) {
    console.warn("Scarmark | the game files could not be read, the games were not updated:", done.missing);
    ui.notifications.warn(game.i18n.format("SCARMARK.Challenge.gamesMissing", { files: done.missing.join(", ") }));
  }
}
