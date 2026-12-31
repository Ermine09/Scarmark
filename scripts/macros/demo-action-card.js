/**
 * Scarmark - Demo: Action Card API (GM macro)
 * ------------------------------------------------------------------------------
 * Makes it easy to try the Action Card API of macro actions (docs/MACRO_API.md) in a world.
 * "Create demo" puts on a character:
 *   - a world macro "Demo: add to the Action Card" that appends text and HTML to the card,
 *   - a gear item "Demo torch (Action Card)" with two "when Used" actions: a message and that macro,
 *   - a one-time listener for the hook scarmark.actionCardCreated (it says so in a notification when the card is posted).
 * "Remove demo" deletes the macro and the item again.
 *
 * HOW TO USE (GM):
 *   1. Select a character's token (or have a character assigned to you) -> run this macro -> "Create demo".
 *   2. Open the character's Gear tab and click the hand (Use) button of "Demo torch (Action Card)".
 *   3. Expected in the chat: ONE card. The message line "The torch flickers." comes first (the card is posted BEFORE the macro runs); then, inside the same card and in this order: an escaped line showing the tags as text, a bold HTML line, a line saying the macro ran after the card. No second chat message. A notification says the hook fired (only the first time after creating the demo; use "Create demo" again to re-arm it).
 *   4. "Remove demo" when done.
 */
(async () => {
  const MACRO_NAME = "Demo: add to the Action Card";
  const ITEM_NAME = "Demo torch (Action Card)";
  if ( game.system.id !== "scarmark" ) return ui.notifications.error("Demo: this world does not run the scarmark system.");
  if ( !game.user.isGM ) return ui.notifications.warn("Demo: run this as the GM.");

  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if ( !actor ) return ui.notifications.warn("Demo: select a character's token (or assign a character to your user) first.");

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Demo: Action Card API" },
    content: `<p>Character: <b>${foundry.utils.escapeHTML(actor.name)}</b></p><p>Creates a world macro and a usable gear item on this character, or removes them again.</p>`,
    buttons: [
      { action: "create", label: "Create demo", default: true },
      { action: "remove", label: "Remove demo" }
    ],
    rejectClose: false
  });
  if ( !choice ) return;

  const oldMacros = game.macros.filter(m => m.name === MACRO_NAME);
  const oldItems = actor.items.filter(i => i.name === ITEM_NAME);
  if ( oldMacros.length ) await Macro.deleteDocuments(oldMacros.map(m => m.id));
  if ( oldItems.length ) await actor.deleteEmbeddedDocuments("Item", oldItems.map(i => i.id));
  if ( choice === "remove" ) return ui.notifications.info(`Demo removed (${oldMacros.length} macro, ${oldItems.length} item).`);

  // The macro the action runs. `actionCard`, `actor`, `item` and `speaker` come from the action.
  const command = `
// Demo macro for the Action Card API (docs/MACRO_API.md).
// The card is already in the chat when this starts.
actionCard.appendText("Escaped text: <b>these tags show as text</b> & more.");
actionCard.appendHTML("<p><b>Bold</b> HTML line (for macros you trust).</p>"); // not awaited on purpose: the order is still kept
await actionCard.appendText(actor.name + " used " + item.name + ": this macro ran after the card was posted.");
`;
  const macro = await Macro.create({ name: MACRO_NAME, type: "script", scope: "global", command });

  const action = (fields) => ({ id: foundry.utils.randomID(), name: "", disabled: false, kind: "message", test: "", alteration: "", message: "", effect: "", macro: "", on: "", targetItem: "", when: "used", source: "", sourceId: "", ...fields });
  await actor.createEmbeddedDocuments("Item", [{
    name: ITEM_NAME,
    type: "gear",
    system: {
      quantity: 1, weight: 0, value: 0, carried: true, usable: true, uses: -1,
      actions: [
        action({ kind: "message", message: "The torch flickers." }),
        action({ kind: "macro", macro: macro.uuid })
      ]
    }
  }]);

  Hooks.once("scarmark.actionCardCreated", ({ message, item, trigger }) => {
    ui.notifications.info(`Hook scarmark.actionCardCreated fired: ${item.name} (${trigger}), message ${message.id}.`);
  });
  ui.notifications.info(`Demo created on ${actor.name}. Use "${ITEM_NAME}" from the Gear tab.`);
})();
