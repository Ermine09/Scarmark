/**
 * Scarmark - Demo: roll table action and roll modifiers (GM macro)
 * ------------------------------------------------------------------------------
 * Makes it easy to try two features in a world:
 *   - the "roll table" action (an item rolls a table when it is used),
 *   - roll modifiers (an effect adds to the target of a roll without changing a stat).
 * "Create demo" puts on a character:
 *   - the effect "Demo: DEX test +10" (on) and "Demo: every roll +5" (off: switch it on to see the bonuses add up),
 *   - the gear item "Demo potion (table + DEX test)" with two "when Used" actions: roll the table and take a DEX test,
 *   - a table "Demo: potion side effects" in a world compendium called "Tables" (made, with the table, when the world has none; an unlocked one is used as it is).
 * "Remove demo" deletes the effects, the item and the demo table again (the compendium stays).
 *
 * HOW TO USE (GM):
 *   1. Select a character's token (or have a character assigned to you) -> run this macro -> "Create demo".
 *   2. Open the character's Gear tab and click the hand (Use) button of the demo potion.
 *   3. Expected in the chat: "<character> used Demo potion.", the DEX test card with the target (DEX x 5 + 10, so DEX 12 gives 70: look at the target of the card; the DEX on the sheet stays 12), and a line of the same card with one of four results ("Demo: potion side effects: ...").
 *   4. Switch on "Demo: every roll +5" in the Effects tab and use the potion again: the target is 75. Roll the DEX test from the sheet too: the same bonus applies there.
 *   5. "Remove demo" when done.
 */
(async () => {
  const EFFECTS = [
    { name: "Demo: DEX test +10", disabled: false, key: "system.rollMods.attribute.dex", value: 10 },
    { name: "Demo: every roll +5", disabled: true, key: "system.rollMods.all", value: 5 }
  ];
  const ITEM_NAME = "Demo potion (table + DEX test)";
  const TABLE_NAME = "Demo: potion side effects";
  if ( game.system.id !== "scarmark" ) return ui.notifications.error("Demo: this world does not run the scarmark system.");
  if ( !game.user.isGM ) return ui.notifications.warn("Demo: run this as the GM.");

  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if ( !actor ) return ui.notifications.warn("Demo: select a character's token (or assign a character to your user) first.");

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Demo: roll table and roll modifiers" },
    content: `<p>Character: <b>${foundry.utils.escapeHTML(actor.name)}</b></p><p>Creates two effects and a usable potion on this character and a demo table in a world compendium, or removes them again.</p>`,
    buttons: [
      { action: "create", label: "Create demo", default: true },
      { action: "remove", label: "Remove demo" }
    ],
    rejectClose: false
  });
  if ( !choice ) return;

  // Whatever an earlier run made goes first, so a run never leaves duplicates.
  const oldEffects = actor.effects.filter(effect => EFFECTS.some(demo => demo.name === effect.name));
  const oldItems = actor.items.filter(item => item.name === ITEM_NAME);
  if ( oldEffects.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", oldEffects.map(effect => effect.id));
  if ( oldItems.length ) await actor.deleteEmbeddedDocuments("Item", oldItems.map(item => item.id));
  let pack = game.packs.get("world.tables");
  if ( pack ) {
    const old = (await pack.getDocuments()).filter(table => table.name === TABLE_NAME);
    if ( old.length ) {
      if ( pack.locked ) await pack.configure({ locked: false });
      await RollTable.deleteDocuments(old.map(table => table.id), { pack: pack.collection });
    }
  }
  if ( choice === "remove" ) return ui.notifications.info(`Demo removed (${oldEffects.length} effects, ${oldItems.length} item).`);

  // The table: in a world compendium named "tables" (the "roll table" action lists the tables of such a compendium).
  pack ??= await foundry.documents.collections.CompendiumCollection.createCompendium({ type: "RollTable", label: "Tables", name: "tables" });
  if ( pack.locked ) await pack.configure({ locked: false });
  const results = ["You feel dizzy.", "You feel stronger.", "Your voice turns squeaky.", "Nothing happens."].map((text, index) => ({
    type: CONST.TABLE_RESULT_TYPES.TEXT, name: text, description: text, text, range: [index + 1, index + 1], weight: 1
  }));
  const table = await RollTable.implementation.create({ name: TABLE_NAME, formula: "1d4", replacement: true, results }, { pack: pack.collection });

  await actor.createEmbeddedDocuments("ActiveEffect", EFFECTS.map(demo => ({
    name: demo.name,
    img: "icons/svg/aura.svg",
    disabled: demo.disabled,
    transfer: false,
    flags: { scarmark: { effectType: "character" } },
    system: { changes: [{ key: demo.key, type: "add", value: demo.value, priority: 20, phase: "initial" }] }
  })));

  const action = (fields) => ({ id: foundry.utils.randomID(), name: "", disabled: false, kind: "effect", test: "", alteration: "", message: "", effect: "", macro: "", rollTable: "", on: "", targetItem: "", when: "used", source: "", sourceId: "", ...fields });
  await actor.createEmbeddedDocuments("Item", [{
    name: ITEM_NAME,
    type: "gear",
    system: {
      quantity: 1, weight: 0, value: 0, carried: true, usable: true, uses: -1,
      actions: [
        action({ kind: "table", rollTable: table.uuid }),
        action({ kind: "test", test: "attribute:dex" })
      ]
    }
  }]);

  ui.notifications.info(`Demo created on ${actor.name}. Use "${ITEM_NAME}" from the Gear tab; see the header of this macro for what to expect.`);
})();
