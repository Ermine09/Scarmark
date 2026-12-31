/**
 * Scarmark - Toggle hidden description (Script macro)
 * ---------------------------------------------------
 * A gear item stores a description that its sheet does not show. This macro switches it on or off for you (a client setting, so other players are not affected): while it is on, the Description editor of every gear item sheet appears under the Note. Off by default; run the macro again to hide it.
 *
 * HOW TO USE: create a Script macro, paste this in, execute. Open sheets update at once.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.15-beta";
  if (!game.i18n.has("SCARMARK.HiddenDescription.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  const SCOPE = "scarmark";
  const KEY = "showHiddenDescription";
  if ( !game.settings.settings.has(`${SCOPE}.${KEY}`) ) return ui.notifications.warn(T("SCARMARK.HiddenDescription.updateRequired"));
  const show = !game.settings.get(SCOPE, KEY);
  await game.settings.set(SCOPE, KEY, show);
  ui.notifications.info(show ? T("SCARMARK.HiddenDescription.shown") : T("SCARMARK.HiddenDescription.hidden"));
})();
