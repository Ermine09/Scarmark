/**
 * Scarmark - Drop a Lantern (Script macro)
 * ---------------------------------------
 * Puts the selected token's light down: the container actor
 * "Odhozená lucerna" / "Dropped Lantern" appears at the token's position and the
 * token's Light goes out.
 * Needs a lantern ("Lucerna" / "Lantern") and takes one from the inventory.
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
  if ( !tokens.length ) return ui.notifications.warn(T("SCARMARK.DropLight.selectLantern"));

  // An item is found by its rules key (flags.scarmark.key), the English original of a renamed item, or its name: the Czech or the English one.
  const slug = (value) => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const isItem = (entry, names) => {
    const wanted = names.map(slug);
    return [entry.flags?.scarmark?.key, entry.flags?.world?.smCsOriginal?.find(o => o.path === "name")?.text, entry.name].some(value => value && wanted.includes(slug(value)));
  };
  const CARRIED = ["Lucerna", "Lantern"];

  const OFF = { dim: 0, bright: 0, alpha: 0.5, color: null, animation: { type: null } };

  let done = 0;
  for ( const token of tokens ) {
    try {
      const carried = token.actor?.items.find(i => isItem(i, CARRIED));
      if ( !carried ) { ui.notifications.warn(T("SCARMARK.LightPicker.noLantern", { name: token.name })); continue; }
      // Put it on the map first, so nothing is lost when that fails. null: no GM could, and the user was told.
      const answer = await game.scarmark.dropLight({ tokenUuid: token.document.uuid, light: "lantern" });
      if ( !answer ) continue;
      if ( !answer.ok ) {
        ui.notifications.error(answer.reason === "notFound" ? T("SCARMARK.DropLight.notFound", { name: "Odhozená lucerna" }) : T("SCARMARK.DropLight.failed", { name: token.name }));
        continue;
      }
      await token.document.update({ light: OFF });
      const left = (carried.system.quantity ?? 1) - 1;
      if ( left <= 0 ) await carried.delete();
      else await carried.update({ "system.quantity": left });
      done++;
    } catch (err) {
      console.error("Scarmark | Drop a Lantern error", token.name, err);
      ui.notifications.error(T("SCARMARK.Macro.tokenFailed", { name: token.name, error: err.message }));
    }
  }
  if ( done ) ui.notifications.info(T("SCARMARK.DropLight.droppedLantern", { count: done }));
})();
