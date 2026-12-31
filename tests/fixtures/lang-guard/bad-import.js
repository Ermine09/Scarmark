// A migration macro written the wrong way round: a fixture for tests/lang-guard.test.mjs.
(async () => {
  if (!game.user.isGM) return ui.notifications.warn("Migrate boots: run this as the GM.");
  const report = [];
  for (const item of game.items) if (item.type === "armor") report.push(item.name);
  console.log("Scarmark | Migrate boots: candidates", report);
  // The level is chosen at run time, the way every NPC import script of scripts/imports/ does it.
  ui.notifications[report.length ? "warn" : "info"](`Migrate boots: ${report.length} pieces checked.`);
})();
