/**
 * Scarmark - Drop a Candle (Script macro)
 * ---------------------------------------
 * Puts the selected token's light down: the container actor
 * "Odhozená svíce" / "Dropped Candle" appears at the token's position and the
 * token's Light goes out.
 * A candle leaves nothing "lit" behind, so nothing is removed from the inventory.
 *
 * A player may use it: the GM's client puts the token on the map
 * (game.scarmark.dropLight), so a GM has to be connected.
 *
 * HOW TO USE: create a Script macro, paste this in, select a token, execute.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.4.4-beta";
  if (!game.i18n.has("SCARMARK.DropLight.failed")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  const tokens = canvas.tokens?.controlled ?? [];
  if ( !tokens.length ) return ui.notifications.warn(T("SCARMARK.DropLight.selectCandle"));

  const OFF = { dim: 0, bright: 0, alpha: 0.5, color: null, animation: { type: null } };

  let done = 0;
  for ( const token of tokens ) {
    try {
      // Put it on the map first, so nothing is lost when that fails. null: no GM could, and the user was told.
      const answer = await game.scarmark.dropLight({ tokenUuid: token.document.uuid, light: "candle" });
      if ( !answer ) continue;
      if ( !answer.ok ) {
        ui.notifications.error(answer.reason === "notFound" ? T("SCARMARK.DropLight.notFound", { name: "Odhozená svíce" }) : T("SCARMARK.DropLight.failed", { name: token.name }));
        continue;
      }
      await token.document.update({ light: OFF });
      done++;
    } catch (err) {
      console.error("Scarmark | Drop a Candle error", token.name, err);
      ui.notifications.error(T("SCARMARK.Macro.tokenFailed", { name: token.name, error: err.message }));
    }
  }
  if ( done ) ui.notifications.info(T("SCARMARK.DropLight.droppedCandle", { count: done }));
})();
