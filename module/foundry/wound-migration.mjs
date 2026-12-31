import { SYSTEM_ID, SETTINGS } from "../constants.mjs";

/** Whether this client has started the migration: one try per session, a failed run is tried again at the next start. */
let started = false;

/**
 * Runs the wound-system migration (scripts/imports/migrate-wounds-1-5-0.js) once per world, on the active GM's client, without the dialog (it applies and downloads its backup file).
 * Done when the setting woundsMigrated is true; the macro sets it only after a run without errors, otherwise it is tried again at the next start.
 */
function migrateWoundsOnce() {
  if (started || !game.user.isActiveGM || game.settings.get(SYSTEM_ID, SETTINGS.woundsMigrated)) return Promise.resolve();
  started = true;
  return runMigration();
}

/**
 * Migrate the wounds when this client is, or becomes, the active GM: now (the ready hook), and again whenever a user connects or leaves, since that can hand the active GM role to this client (the GM who held it left, or this GM was not yet known as active).
 */
export function migrateWoundsWhenActiveGM() {
  Hooks.on("userConnected", () => void migrateWoundsOnce());
  return migrateWoundsOnce();
}

async function runMigration() {
  try {
    const source = await (await globalThis.fetch(`systems/${SYSTEM_ID}/scripts/imports/migrate-wounds-1-5-0.js`)).text();
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    globalThis.SCARMARK_AUTO_MIGRATE = true;
    await new AsyncFunction(source)();
  } catch (error) {
    console.error("Scarmark | wound migration failed", error);
  } finally {
    delete globalThis.SCARMARK_AUTO_MIGRATE;
  }
}
