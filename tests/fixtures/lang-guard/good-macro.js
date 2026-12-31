// A macro written the right way round: a fixture for tests/lang-guard.test.mjs.
// Everything a user reads comes from a lang key. The English words below are comments, identifiers, document data, lookup names, CSS classes and console diagnostics, and the check must leave every one of them alone.
// Imported game data in a top-level constant, the shape every NPC import script of scripts/imports/ uses. The markup and the prose below are written INTO documents, so the check must not read them as interface text.
const IMPORTED = [
  {
    name: "Nosferatu (Vampire Form)",
    abilities: "<p><b>Regeneration.</b> At the end of every round, reduce each of his wounds by 1 WL.</p>",
    lore: `<p><b>Vampire Form.</b> The first sign of the change is that he stops stooping.</p>`
  }
];

(async () => {
  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  // A name the rules look an item up by: never translated anywhere (module/rules/names.mjs).
  const LIGHT_SOURCES = ["Candle", "Torch", "Lamp Oil", "Torch (Lit)"];
  const SKILL_PACK = "scarmark.skills";
  const FLAG_SCOPE = "world";
  const fieldPath = "system.resources.fatigue";

  if (!game.user.isGM) return ui.notifications.warn(T("SCARMARK.Migration.gmOnly", { script: T("SCARMARK.Rest.title") }));

  // Imported game data: the name and the description written onto a document.
  const importedNpc = {
    name: "Midland Villager",
    type: "npc",
    system: { race: "Human", notes: "A weathered farmhand who has never left the valley." }
  };
  const created = await Actor.create(importedNpc);

  // A console diagnostic: whoever opens F12 reads it, and the repository keeps those in English.
  console.log("Scarmark | demo fixture: created the villager", created?.name, fieldPath, SKILL_PACK, FLAG_SCOPE, IMPORTED.length);
  console.warn("Scarmark | demo fixture: this is a developer warning, not a toast");

  // A thrown error is for a developer too.
  if (!LIGHT_SOURCES.length) throw new Error("A light picker must name at least one light source.");

  const rows = game.items.map(item => `<div class="card-line gear-row sm-box">${foundry.utils.escapeHTML(item.name)}</div>`).join("");
  await ChatMessage.create({ content: `<div class="scarmark-card"><div class="card-title">${T("SCARMARK.Rest.title")}</div>${rows}</div>` });
  ui.notifications.info(T("SCARMARK.Rest.line", { name: created?.name, from: 0 }));
})();
