/**
 * Scarmark — Light Picker (Script macro)
 * --------------------------------------
 * Opens a small dialog and lights / extinguishes a portable light source on the
 * selected token(s). Works on the token's actor (handles unlinked NPC tokens).
 *
 * Items are found by their Czech or English name (Svíce / Candle, Pochodeň / Torch,
 * Pochodeň (hořící) / Torch (Lit), Lucerna / Lantern, Lampový olej / Lamp Oil).
 * A burning torch leaves the inventory when it is put out or another light is taken.
 *
 *   Light a candle  — needs a "Candle" item; consumes 1; token Light dim 2 m / bright 1 m.
 *   Light a torch   — needs a "Torch" item AND the "Torch (Lit)" weapon in a compendium;
 *                     consumes 1 Torch, adds the "Torch (Lit)" weapon; token Light dim 4 m / bright 2 m.
 *   Light a lantern — needs a "Lantern" (kept) AND "Lamp Oil"; consumes 1 Lamp Oil;
 *                     token Light dim 6 m / bright 3 m.
 *   Extinguish      — clears the token Light and removes any "Torch (Lit)" weapon.
 *   Cancel          — closes the dialog.
 *
 * Distances in metres (scene units; one grid square = 1 m, formerly 5 ft).
 * All lights: color #deac3f, Color Intensity (alpha) 0.25, animation intensity 2
 * (candle = Flickering Light, torch & lantern = Torch). Consumables are deleted at qty 0.
 *
 * HOW TO USE: create a Script macro, paste this in, select a token, execute.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.LightPicker.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  const tokens = canvas.tokens?.controlled ?? [];
  if ( !tokens.length ) return ui.notifications.warn(T("SCARMARK.LightPicker.selectToken"));

  // Resolve a light-animation type key from its (localized) label, with a fallback.
  const animType = (label, fallback) => {
    const anims = CONFIG.Canvas?.lightAnimations ?? {};
    for ( const [key, cfg] of Object.entries(anims) ) {
      const l = cfg?.label ? game.i18n.localize(cfg.label) : "";
      if ( key.toLowerCase() === label.toLowerCase() ) return key;
      if ( l && l.toLowerCase() === label.toLowerCase() ) return key;
    }
    return fallback;
  };
  const TORCH_ANIM = animType("Torch", "torch");
  const FLICKER_ANIM = animType("Flickering Light", TORCH_ANIM);

  const COLOR = "#deac3f", ALPHA = 0.25, SPEED = 5;
  const PROFILES = {
    candle:  { dim: 2,  bright: 1,  color: COLOR, alpha: ALPHA, animation: { type: FLICKER_ANIM, speed: SPEED, intensity: 2 } },
    torch:   { dim: 4,  bright: 2,  color: COLOR, alpha: ALPHA, animation: { type: TORCH_ANIM,   speed: SPEED, intensity: 2 } },
    lantern: { dim: 6,  bright: 3,  color: COLOR, alpha: ALPHA, animation: { type: TORCH_ANIM,   speed: SPEED, intensity: 2 } }
  };
  const OFF = { dim: 0, bright: 0, alpha: 0.5, color: null, animation: { type: null } };

  // An item is found by its rules key (flags.scarmark.key), the English original of a renamed item, or its name: the Czech or the English one.
  const slug = (value) => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const isItem = (entry, names) => {
    const wanted = names.map(slug);
    return [entry.flags?.scarmark?.key, entry.flags?.world?.smCsOriginal?.find(o => o.path === "name")?.text, entry.name].some(value => value && wanted.includes(slug(value)));
  };
  const CANDLE = ["Svíce", "Candle"], TORCH = ["Pochodeň", "Torch"], LIT_TORCH = ["Pochodeň (hořící)", "Torch (Lit)"], LANTERN = ["Lucerna", "Lantern"], OIL = ["Lampový olej", "Lamp Oil"];
  const findItem = (actor, names) => actor.items.find(i => isItem(i, names));
  const consumeOne = async (item) => {
    const q = (item.system.quantity ?? 1) - 1;
    if ( q <= 0 ) await item.delete();
    else await item.update({ "system.quantity": q });
  };
  // A burning torch is in the inventory only while it gives the light: putting it out, or taking another light, removes it.
  const removeLitTorches = async (actor) => {
    const ids = actor.items.filter(i => isItem(i, LIT_TORCH)).map(i => i.id);
    if ( ids.length ) await actor.deleteEmbeddedDocuments("Item", ids);
  };
  const findCompendiumItem = async (names) => {
    for ( const pack of game.packs.filter(p => p.documentName === "Item") ) {
      const index = await pack.getIndex({ fields: ["flags.scarmark.key", "flags.world.smCsOriginal"] });
      const entry = index.find(e => isItem(e, names));
      if ( entry ) return pack.getDocument(entry._id);
    }
    return null;
  };

  const DialogV2 = foundry.applications.api.DialogV2;
  const choice = await DialogV2.wait({
    window: { title: T("SCARMARK.LightPicker.title") },
    content: `<p style="margin:.25rem 0 .5rem;">${T("SCARMARK.LightPicker.choose")}</p>`,
    buttons: [
      { action: "candle",     label: T("SCARMARK.LightPicker.candle") },
      { action: "torch",      label: T("SCARMARK.LightPicker.torch") },
      { action: "lantern",    label: T("SCARMARK.LightPicker.lantern") },
      { action: "extinguish", label: T("SCARMARK.LightPicker.extinguish") },
      { action: "cancel",     label: T("SCARMARK.Macro.cancel"), default: true }
    ],
    rejectClose: false
  });
  if ( !choice || choice === "cancel" ) return;

  let done = 0;
  for ( const token of tokens ) {
    const actor = token.actor;
    if ( !actor ) { ui.notifications.warn(T("SCARMARK.LightPicker.noActor", { name: token.name })); continue; }
    try {
      if ( choice === "candle" ) {
        const candle = findItem(actor, CANDLE);
        if ( !candle || (candle.system.quantity ?? 0) < 1 ) { ui.notifications.warn(T("SCARMARK.LightPicker.noCandle", { name: token.name })); continue; }
        await consumeOne(candle);
        await removeLitTorches(actor);
        await token.document.update({ light: PROFILES.candle });
        done++;
      }
      else if ( choice === "torch" ) {
        const torch = findItem(actor, TORCH);
        if ( !torch || (torch.system.quantity ?? 0) < 1 ) { ui.notifications.warn(T("SCARMARK.LightPicker.noTorch", { name: token.name })); continue; }
        const lit = await findCompendiumItem(LIT_TORCH);
        if ( !lit ) { ui.notifications.error(T("SCARMARK.LightPicker.noLitTorch")); continue; }
        await consumeOne(torch);
        await removeLitTorches(actor);
        await actor.createEmbeddedDocuments("Item", [lit.toObject()]);
        await token.document.update({ light: PROFILES.torch });
        done++;
      }
      else if ( choice === "lantern" ) {
        const lantern = findItem(actor, LANTERN);
        if ( !lantern ) { ui.notifications.warn(T("SCARMARK.LightPicker.noLantern", { name: token.name })); continue; }
        const oil = findItem(actor, OIL);
        if ( !oil || (oil.system.quantity ?? 0) < 1 ) { ui.notifications.warn(T("SCARMARK.LightPicker.noOil", { name: token.name })); continue; }
        await consumeOne(oil);
        await removeLitTorches(actor);
        await token.document.update({ light: PROFILES.lantern });
        done++;
      }
      else if ( choice === "extinguish" ) {
        await token.document.update({ light: OFF });
        await removeLitTorches(actor);
        done++;
      }
    } catch (err) {
      console.error("Scarmark | Light Picker error", token.name, err);
      ui.notifications.error(T("SCARMARK.Macro.tokenFailed", { name: token.name, error: err.message }));
    }
  }

  if ( done ) {
    // One whole sentence per light source: a Czech translation declines "a candle" and "a torch" differently, so they cannot be pieced together from fragments.
    const DONE = { candle: "doneCandle", torch: "doneTorch", lantern: "doneLantern", extinguish: "doneExtinguished" };
    ui.notifications.info(T(`SCARMARK.LightPicker.${DONE[choice]}`, { count: done }));
  }
})();
