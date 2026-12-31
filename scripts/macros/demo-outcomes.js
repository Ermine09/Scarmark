/**
 * Scarmark - Demo: Outcomes, actions that wait for the outcome of a test (GM macro)
 * ------------------------------------------------------------------------------
 * "Create demo" puts on a character:
 *   - the gear item "Demo poppy draught (Outcomes)", usable without limit, with this chain:
 *       when Used: roll test "Resist the poppy" (STA)
 *         critical success -> message "Clear as a bell"
 *         success          -> message "A pleasant haze"
 *         failure          -> add effect "Demo: drowsy" (its own effect)
 *         critical failure -> roll test "Grit" (WIL)
 *             any success      -> message "fights the sleep off"
 *             any failure      -> add effect "Demo: deep sleep" (its own effect)
 *             critical failure -> message "will not wake without help"
 *       and one action that waits for a test that is gone (the Actions tab says it never runs)
 *   - two effects on the character, both off: "Demo: groggy (every roll -50)" makes failures likely, "Demo: alert (every roll +50)" successes.
 * "Remove demo" deletes the item and every "Demo: ..." effect of this demo on the character again.
 *
 * HOW TO USE (GM):
 *   1. Select a character's token (or have a character assigned to you) -> run this macro -> "Create demo". A whispered chat message repeats what to try.
 *   2. Open the draught (Gear tab): its Actions tab shows the chain as a tree, with "After Resist the poppy: critical failure" and so on in the When column; open an indented action to see "test:" and "is:".
 *   3. Click the hand (Use) button of the draught a few times. Each use is ONE chat card: the roll, then, indented under it, only what waits for the outcome rolled. Hover a card with a chain: a tooltip lists each action and what came of it.
 *   4. Switch on "Demo: groggy" in the Effects tab and use it again: mostly failures, and about one use in five a critical failure with the Grit roll indented under it. "Demo: alert" shows the successes.
 *   5. "Remove demo" when done.
 */
(async () => {
  const ITEM_NAME = "Demo poppy draught (Outcomes)";
  const OWN_EFFECTS = [
    { name: "Demo: drowsy", key: "system.rollMods.all", value: -10 },
    { name: "Demo: deep sleep", key: "system.rollMods.all", value: -30 }
  ];
  const SWITCHES = [
    { name: "Demo: groggy (every roll -50)", key: "system.rollMods.all", value: -50 },
    { name: "Demo: alert (every roll +50)", key: "system.rollMods.all", value: 50 }
  ];
  const DEMO_EFFECTS = [...OWN_EFFECTS, ...SWITCHES].map(demo => demo.name);
  if ( game.system.id !== "scarmark" ) return ui.notifications.error("Demo: this world does not run the scarmark system.");
  if ( !game.user.isGM ) return ui.notifications.warn("Demo: run this as the GM.");

  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if ( !actor ) return ui.notifications.warn("Demo: select a character's token (or assign a character to your user) first.");

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Demo: Outcomes" },
    content: `<p>Character: <b>${foundry.utils.escapeHTML(actor.name)}</b></p><p>Creates a usable poppy draught with a chain of actions that wait for test outcomes, and two switchable roll effects, or removes them again.</p>`,
    buttons: [
      { action: "create", label: "Create demo", default: true },
      { action: "remove", label: "Remove demo" }
    ],
    rejectClose: false
  });
  if ( !choice ) return;

  // Whatever an earlier run made goes first, so a run never leaves duplicates (the effects the draught put on the character too).
  const oldEffects = actor.effects.filter(effect => DEMO_EFFECTS.includes(effect.name));
  const oldItems = actor.items.filter(item => item.name === ITEM_NAME);
  if ( oldEffects.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", oldEffects.map(effect => effect.id));
  if ( oldItems.length ) await actor.deleteEmbeddedDocuments("Item", oldItems.map(item => item.id));
  if ( choice === "remove" ) return ui.notifications.info(`Demo removed (${oldEffects.length} effects, ${oldItems.length} item).`);

  const effectData = (demo, disabled = false) => ({
    name: demo.name,
    img: "icons/svg/sleep.svg",
    disabled,
    transfer: false,
    flags: { scarmark: { effectType: "character" } },
    system: { changes: [{ key: demo.key, type: "add", value: demo.value, priority: 20, phase: "initial" }] }
  });
  await actor.createEmbeddedDocuments("ActiveEffect", SWITCHES.map(demo => effectData(demo, true)));

  // The draught with its own two effects first: an add-effect action names an effect of the item by its id, known only once the item exists.
  const [item] = await actor.createEmbeddedDocuments("Item", [{
    name: ITEM_NAME,
    type: "gear",
    system: { quantity: 1, weight: 0, value: 0, carried: true, usable: true, uses: -1 },
    effects: OWN_EFFECTS.map(demo => effectData(demo))
  }]);
  const effectId = (name) => item.effects.find(effect => effect.name === name)?.id ?? "";

  const action = (fields) => ({ id: foundry.utils.randomID(), name: "", disabled: false, kind: "message", test: "", alteration: "", message: "", effect: "", macro: "", rollTable: "", on: "", targetItem: "", when: "outcome", source: "", sourceId: "", outcomeOf: "", outcome: "", ...fields });
  const resist = action({ name: "Resist the poppy", kind: "test", test: "attribute:sta", when: "used" });
  const grit = action({ name: "Grit", kind: "test", test: "attribute:wil", outcomeOf: resist.id, outcome: "cf" });
  const actions = [
    resist,
    action({ name: "Clear as a bell", message: "Clear as a bell, {character}: the poppy does nothing to you.", outcomeOf: resist.id, outcome: "cs" }),
    action({ name: "A pleasant haze", message: "A pleasant haze, nothing more.", outcomeOf: resist.id, outcome: "ms" }),
    action({ name: "Drowsy", kind: "effect", effect: effectId("Demo: drowsy"), on: "self", outcomeOf: resist.id, outcome: "mf" }),
    grit,
    action({ name: "Fights it off", message: "{character} fights the sleep off, barely.", outcomeOf: grit.id, outcome: "success" }),
    action({ name: "Deep sleep", kind: "effect", effect: effectId("Demo: deep sleep"), on: "self", outcomeOf: grit.id, outcome: "failure" }),
    action({ name: "No waking", message: "{character} will not wake without help.", outcomeOf: grit.id, outcome: "cf" }),
    action({ name: "Waits for a test that is gone", message: "This never shows.", outcomeOf: "noSuchTest", outcome: "success" })
  ];
  await item.update({ "system.actions": actions });

  const steps = [
    `Open <b>${ITEM_NAME}</b> (Gear tab) and look at its Actions tab: the chain is a tree, the When column says which outcome each action waits for, and the last one says it never runs.`,
    "Use the draught a few times (the hand button). Each use is one card: the roll, then, indented, only what waits for that outcome. Hover a card with a chain for the tooltip.",
    "Switch on <b>Demo: groggy</b> in the Effects tab: mostly failures (Drowsy), about one in five a critical failure with the Grit roll indented under it. <b>Demo: alert</b> shows the successes.",
    "Run the macro again and pick Remove demo when done."
  ];
  await ChatMessage.create({ whisper: [game.user.id], speaker: { alias: "Demo: Outcomes" }, content: `<div class="scarmark-card"><div class="card-title">Demo: Outcomes on ${foundry.utils.escapeHTML(actor.name)}</div>${steps.map((step, index) => `<div class="card-line">${index + 1}. ${step}</div>`).join("")}</div>` });
  ui.notifications.info(`Demo created on ${actor.name}: use "${ITEM_NAME}" from the Gear tab.`);
})();
