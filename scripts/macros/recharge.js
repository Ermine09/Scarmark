/**
 * Scarmark — Recharge (requires Scarmark 1.0.42-beta or later)
 * HOW TO USE: reload the updated world, paste this entire file into a Script
 * macro, select one owned token (or use your assigned character), and Execute.
 * OK restores the stored Spirit Capacity to effective Spirit, including current
 * effects and penalties. It comes back once in 24 hours, in sleep (Arcane 2.0):
 * confirm that at the table. This macro does not advance time or remove Fatigue.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.Macro.updateSystem")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  if (!game.scarmark?.rechargeCapacity) return ui.notifications.warn(game.i18n.format("SCARMARK.Macro.updateSystem", { version: "1.0.42-beta" }));
  await game.scarmark.rechargeCapacity();
})();
