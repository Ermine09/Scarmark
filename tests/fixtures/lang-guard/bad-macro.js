// A world macro written the wrong way round: every text below belongs in lang/en.json.
// This file is a fixture for tests/lang-guard.test.mjs and is never loaded by the system.
(async () => {
  if (!game.user.isGM) return ui.notifications.warn("Only the GM can run this.");

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Mend the armour" },
    content: `
      <p>This fills in a missing original durability and keeps
      the durability from going above it.</p>
      <div class="form-group">
        <label>Repair to full</label>
        <input type="checkbox" name="repair" />
      </div>`,
    buttons: [
      { action: "apply", label: "Apply" },
      { action: "cancel", label: "Cancel", default: true }
    ]
  });
  if (choice !== "apply") return;

  await ChatMessage.create({
    content: `<div class="scarmark-card"><div class="card-title">Armour mended</div><div class="card-line">Nothing was left broken.</div></div>`
  });
  ui.notifications.info("Done.");
})();
