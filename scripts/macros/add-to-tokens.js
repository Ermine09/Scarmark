/**
 * Scarmark - Add an effect or an action to a group of tokens (GM macro)
 * ------------------------------------------------------------------------------
 * Puts a library effect on every selected token, or runs an entry of the action compendium as each of them.
 *
 * HOW TO USE (GM):
 *   1. Select the tokens (or tick "every token on the scene" in the dialog).
 *   2. Run this macro, pick an effect or an action entry, press Apply.
 *   An effect that is unique and already there is refused for that token (the chat says so); the notification says how many it reached.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that is not a lang key, because it is what says the lang file is too old.
  const NEEDS = "1.2.0-beta";
  if (!game.i18n.has("SCARMARK.AddToTokens.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);
  const T = (key, data) => (data ? game.i18n.format(`SCARMARK.AddToTokens.${key}`, data) : game.i18n.localize(`SCARMARK.AddToTokens.${key}`));
  if ( !game.user.isGM ) return ui.notifications.warn(T("gmOnly"));
  const effects = await game.scarmark.listEffectLibrary();
  const entries = await game.scarmark.listActionLibrary();
  const esc = foundry.utils.escapeHTML;
  const effectOptions = effects.map(group => `<optgroup label="${esc(group.label)}">${group.entries.map(entry => `<option value="${esc(entry.uuid)}">${esc(entry.name)}</option>`).join("")}</optgroup>`).join("");
  const entryOptions = entries.map(entry => `<option value="${esc(entry.uuid)}">${esc(entry.name)}</option>`).join("");
  const content = `
    <div class="form-group"><label>${esc(T("effect"))}</label><select name="effect"><option value="">-</option>${effectOptions}</select></div>
    <div class="form-group"><label>${esc(T("action"))}</label><select name="entry"><option value="">-</option>${entryOptions}</select></div>
    <div class="form-group"><label>${esc(T("everyToken"))}</label><input type="checkbox" name="all"></div>`;
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("title") },
    content,
    ok: { label: T("apply"), callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
    rejectClose: false
  });
  if ( !answer ) return;
  const tokens = answer.all ? canvas.tokens.placeables : canvas.tokens.controlled;
  if ( !tokens.length ) return ui.notifications.warn(T("selectTokens"));
  const { done, refused } = await game.scarmark.applyToTokens({ effect: answer.effect, entry: answer.entry }, tokens);
  ui.notifications.info(T("done", { done, refused }));
})();
