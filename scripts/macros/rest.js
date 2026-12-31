/**
 * Scarmark - Rest
 * HOW TO USE: paste this entire file into a Script macro, select one or more
 * tokens you own (works for linked and unlinked tokens) and Execute.
 * Sets the stored Fatigue of every selected token to 0 and posts one chat
 * line. It does not touch Will/Spirit Capacity (use Recharge for those), wounds
 * or game time; confirm at the table that the rest actually took place.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.Rest.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const tokens = (canvas.tokens?.controlled ?? []).filter(t => t.actor?.isOwner);
  if (!tokens.length) return ui.notifications.warn(T("SCARMARK.Rest.selectOwned"));
  const lines = [];
  for (const token of tokens) {
    const actor = token.actor;
    const before = actor._source?.system?.resources?.fatigue ?? 0;
    await actor.update({ "system.resources.fatigue": 0 });
    lines.push(T("SCARMARK.Rest.line", { name: foundry.utils.escapeHTML(token.name), from: before }));
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker(),
    content: `<div class="scarmark-card"><strong>${T("SCARMARK.Rest.title")}</strong><p>${lines.join("<br>")}</p></div>`
  });
})();
