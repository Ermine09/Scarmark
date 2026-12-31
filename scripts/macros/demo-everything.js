/**
 * Scarmark - Demo kit for every new feature at once (GM macro)
 * ------------------------------------------------------------------------------
 * Puts a test kit on one character so each feature can be tried in a minute: items to click, effects to switch on, a macro, a table and a library entry. "Remove demo" deletes all of it again (the world compendiums "Tables" and "Actions" stay).
 *
 * HOW TO USE (GM): select a character's token (or have a character assigned to you) -> run this macro -> "Create demo kit". A whispered chat message lists what was made and what to check for each item.
 *
 * What the kit covers (docs/SMOKE_TEST.md items 13 to 19 have the details):
 *   zero quantity    "Demo purse": set its Quantity to 0 -> the item disappears.
 *   uses left        "Demo wand" (5 uses), "Demo beer" (5 pieces, 2 uses each), "Demo whetstone" (unlimited, shows the infinity sign).
 *   Action Card API  "Demo torch": its macro adds lines to the one chat card; a notification says the hook fired (once).
 *   roll table       "Demo potion": rolls the demo table and takes a DEX test.
 *   roll modifiers   effects "Demo: DEX test +10" (on), "Demo: every roll +5" and "Demo: attack rolls +10" (off: switch them on in the Effects tab).
 *   apply injury     "Demo caltrops" (Wound Level 1) and "Demo bear trap" (Wound Level 3, Heavy Bleeding).
 *   update library   "Demo library item" is linked to the entry "Demo: library message": edit the entry's text, then click the circular-arrows link in the item's Actions tab.
 */
(async () => {
  const PREFIX = "Demo";
  const MACRO_NAME = "Demo: add to the Action Card";
  const TABLE_NAME = "Demo: potion side effects";
  const ENTRY_NAME = "Demo: library message";
  const EFFECTS = [
    { name: "Demo: DEX test +10", disabled: false, key: "system.rollMods.attribute.dex", value: 10 },
    { name: "Demo: every roll +5", disabled: true, key: "system.rollMods.all", value: 5 },
    { name: "Demo: attack rolls +10", disabled: true, key: "system.rollMods.attack", value: 10 }
  ];
  if ( game.system.id !== "scarmark" ) return ui.notifications.error("Demo kit: this world does not run the scarmark system.");
  if ( !game.user.isGM ) return ui.notifications.warn("Demo kit: run this as the GM.");

  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if ( !actor ) return ui.notifications.warn("Demo kit: select a character's token (or assign a character to your user) first.");

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Demo kit: every new feature" },
    content: `<p>Character: <b>${foundry.utils.escapeHTML(actor.name)}</b></p><p>Creates demo items and effects on this character, a world macro, a table and a library entry, or removes them again.</p>`,
    buttons: [
      { action: "create", label: "Create demo kit", default: true },
      { action: "remove", label: "Remove demo" }
    ],
    rejectClose: false
  });
  if ( !choice ) return;

  const problems = [];
  const step = async (label, fn) => {
    try { return await fn(); } catch ( error ) { console.error(`Demo kit | ${label}`, error); problems.push(`${label}: ${error.message}`); return null; }
  };
  const unlocked = async (pack) => { if ( pack.locked ) await pack.configure({ locked: false }); return pack; };
  const worldPack = async (name, label, type) => unlocked(game.packs.get(`world.${name}`) ?? await foundry.documents.collections.CompendiumCollection.createCompendium({ type, label, name }));

  // ---- remove what an earlier run made, so a run never leaves duplicates
  await step("remove items", async () => {
    const ids = actor.items.filter(item => item.name.startsWith(PREFIX)).map(item => item.id);
    if ( ids.length ) await actor.deleteEmbeddedDocuments("Item", ids);
  });
  await step("remove effects", async () => {
    const ids = actor.effects.filter(effect => EFFECTS.some(demo => demo.name === effect.name)).map(effect => effect.id);
    if ( ids.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  });
  await step("remove macro", async () => {
    const ids = game.macros.filter(macro => macro.name === MACRO_NAME).map(macro => macro.id);
    if ( ids.length ) await Macro.deleteDocuments(ids);
  });
  for ( const [packName, docName, name, type] of [["tables", TABLE_NAME, TABLE_NAME, "RollTable"], ["actions", ENTRY_NAME, ENTRY_NAME, "Item"]] ) {
    await step(`remove ${name}`, async () => {
      const pack = game.packs.get(`world.${packName}`);
      if ( !pack ) return;
      const old = (await pack.getDocuments()).filter(doc => doc.name === docName);
      if ( !old.length ) return;
      await unlocked(pack);
      await (type === "RollTable" ? RollTable : Item).deleteDocuments(old.map(doc => doc.id), { pack: pack.collection });
    });
  }
  if ( choice === "remove" ) return ui.notifications.info(problems.length ? `Demo removed, with problems: ${problems.join("; ")}` : "Demo kit removed.");

  // ---- the world macro of the Action Card demo
  const macro = await step("macro", () => Macro.create({ name: MACRO_NAME, type: "script", scope: "global", command: `
// Demo macro for the Action Card API (docs/MACRO_API.md). The card is already in the chat when this starts.
actionCard.appendText("Escaped text: <b>these tags show as text</b> & more.");
actionCard.appendHTML("<p><b>Bold</b> HTML line (for macros you trust).</p>"); // not awaited on purpose: the order is kept
await actionCard.appendText(actor.name + " used " + item.name + ": this macro ran after the card was posted.");
` }));

  // ---- the table of the roll table demo (in a world compendium named "tables")
  const table = await step("table", async () => {
    const pack = await worldPack("tables", "Tables", "RollTable");
    const results = ["You feel dizzy.", "You feel stronger.", "Your voice turns squeaky.", "Nothing happens."].map((text, index) => ({
      type: CONST.TABLE_RESULT_TYPES.TEXT, name: text, description: text, text, range: [index + 1, index + 1], weight: 1
    }));
    return RollTable.implementation.create({ name: TABLE_NAME, formula: "1d4", replacement: true, results }, { pack: pack.collection });
  });

  // ---- the library entry of the update demo (in a world compendium named "actions")
  const action = (fields) => ({ id: foundry.utils.randomID(), name: "", disabled: false, kind: "message", test: "", alteration: "", message: "", effect: "", macro: "", rollTable: "", injuryName: "", woundLevel: 1, heavyBleeding: false, vital: "", injuryNotes: "", on: "", targetItem: "", when: "used", source: "", sourceId: "", ...fields });
  const libraryAction = action({ message: "Library message, version 1." });
  const entry = await step("library entry", async () => {
    const pack = await worldPack("actions", "Actions", "Item");
    return Item.implementation.create({ name: ENTRY_NAME, type: "action", system: { actions: [libraryAction] } }, { pack: pack.collection });
  });

  // ---- the effects (roll modifiers)
  await step("effects", () => actor.createEmbeddedDocuments("ActiveEffect", EFFECTS.map(demo => ({
    name: demo.name, img: "icons/svg/aura.svg", disabled: demo.disabled, transfer: false,
    flags: { scarmark: { effectType: "character" } },
    system: { changes: [{ key: demo.key, type: "add", value: demo.value, priority: 20, phase: "initial" }] }
  }))));

  // ---- the items
  const gear = (name, system, actions = []) => ({ name, type: "gear", system: { quantity: 1, weight: 0, value: 0, carried: true, usable: actions.length > 0, uses: -1, ...system, actions } });
  const items = [
    gear("Demo purse (set Quantity to 0)", { quantity: 3 }),
    gear("Demo wand (5 uses)", { uses: 5 }, [action({ message: "The wand zaps." })]),
    gear("Demo beer (5 pieces, 2 uses each)", { quantity: 5, uses: 2 }, [action({ message: "You take a sip." })]),
    gear("Demo whetstone (unlimited)", {}, [action({ message: "You hone the blade." })]),
    gear("Demo torch (Action Card API)", {}, [action({ message: "The torch flickers." }), ...(macro ? [action({ kind: "macro", macro: macro.uuid })] : [])]),
    gear("Demo potion (table + DEX test)", {}, [...(table ? [action({ kind: "table", rollTable: table.uuid })] : []), action({ kind: "test", test: "attribute:dex" })]),
    gear("Demo caltrops (injury, Wound Level 1)", {}, [action({ kind: "injury", injuryName: "Caltrop wound", woundLevel: 1, injuryNotes: "Stepped on caltrops." })]),
    gear("Demo bear trap (injury, Wound Level 3, bleeding)", {}, [action({ kind: "injury", injuryName: "Crushed leg", woundLevel: 3, heavyBleeding: true, injuryNotes: "Caught in a bear trap." })]),
    gear("Demo library item (update from library)", {}, entry ? [action({ message: libraryAction.message, source: entry.uuid, sourceId: libraryAction.id })] : [])
  ];
  await step("items", () => actor.createEmbeddedDocuments("Item", items));

  // ---- the hook of the Action Card API, once
  Hooks.once("scarmark.actionCardCreated", ({ message, item, trigger }) => ui.notifications.info(`Hook scarmark.actionCardCreated fired: ${item.name} (${trigger}), message ${message.id}.`));

  const todo = [
    ["Demo purse", "Open it and set Quantity to 0: it disappears when you save."],
    ["Demo wand", "Use it five times: Uses left goes 5, 4, 3, 2, 1, then 0 and Usable is unticked (the item stays). Type 0 into Uses left on another item: same."],
    ["Demo beer", "Use it: the stack becomes 4 beers of 2 uses and 1 beer of 1 use (hover them: the tooltip shows Uses left)."],
    ["Demo whetstone", "Open it: Uses left shows the infinity sign, and any edit saves without an error. Use it: nothing changes."],
    ["Demo torch", "Use it: ONE chat card, 'The torch flickers.' first, then three lines added by the macro. A notification says the hook fired."],
    ["Demo potion", "Use it: one card with the table result and the DEX test (target DEX x 5 + 10). Switch on 'Demo: every roll +5' and use it again: +5 more."],
    ["Demo caltrops / bear trap", "Use them: an Injury item appears on the character, the card says who suffers what; the bear trap bleeds. Try 'on: selected token' in the action with another token selected."],
    ["Demo library item", "Open the compendium 'Actions' (world), unlock it, edit the text of 'Demo: library message' to version 2, then click the circular-arrows link in the item's Actions tab (or run update-from-library.js): the action becomes version 2."],
    ["Effects", "Roll the DEX test from the sheet with the effects on; switch on 'Demo: attack rolls +10' and declare an attack: the ASL is 10 higher."]
  ];
  await ChatMessage.create({ whisper: [game.user.id], speaker: { alias: "Demo kit" }, content: `<p><b>Demo kit on ${foundry.utils.escapeHTML(actor.name)}</b></p><ul>${todo.map(([name, text]) => `<li><b>${name}</b>: ${text}</li>`).join("")}</ul>${problems.length ? `<p><b>Problems:</b> ${foundry.utils.escapeHTML(problems.join("; "))}</p>` : ""}` });
  ui.notifications[problems.length ? "warn" : "info"](problems.length ? `Demo kit made with problems (see the chat and the console): ${problems.join("; ")}` : `Demo kit made on ${actor.name}. See the whispered chat message for what to try.`);
})();
