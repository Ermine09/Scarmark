/**
 * Scarmark — Artifact/Rune Use (requires Scarmark 1.0.42-beta or later)
 * HOW TO USE: reload the updated world, paste this entire file into a Script
 * macro, select one owned token (or use your assigned character), and Execute.
 * Choose a carried, attuned artifact/rune and confirm with OK.
 * Spends the Class from Spirit Capacity, for artifacts and runes alike.
 * Insufficient capacity blocks use. This records a use only; resolve attacks and magical effects separately.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.Macro.updateSystem")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  if (!game.scarmark?.artifactRuneUse) return ui.notifications.warn(game.i18n.format("SCARMARK.Macro.updateSystem", { version: "1.0.42-beta" }));
  await game.scarmark.artifactRuneUse();
})();
