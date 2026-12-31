/**
 * Scarmark - Developer diagnostic: token double click (GM macro)
 * ------------------------------------------------------------------------------
 * Group: Tools
 * Not a demo: it creates and changes no world data. Use it only when a double click on a token does nothing or opens the wrong window (the combat helper, the loot window, a sheet).
 * What it does: (1) says whether Scarmark's double click patch is on, who you are, and which sheet your token's actor uses; (2) redraws that actor's sheet and lists its parts, where a part with no content is the one that failed (the red error is in the console, F12); (3) starts logging every double click on a token: the action, the token, its ownership, and whether anything took it over.
 * The logging stays on until you run the macro again or reload the page (F5).
 *
 * HOW TO USE (GM): select your own token first (steps 1 and 2 need it; the logging does not) -> run this macro. Run it again to stop the logging.
 */
const proto = foundry.canvas.interaction.MouseInteractionManager.prototype;
const log = (...args) => console.log("Scarmark diagnose |", ...args);

// Stop the logging when it is on.
if (window.__smDblOriginal) {
  proto.callback = window.__smDblOriginal;
  delete window.__smDblOriginal;
  ui.notifications.info("Double click logging is off.");
  return;
}

const token = canvas.tokens.controlled[0];
const actor = token?.actor;
log("Foundry", game.version, "| user", game.user.name, "| GM:", game.user.isGM, "| scarmark", game.system.version);
log("Scarmark's patch on can/callback:", String(proto.can).includes("takenOver"), String(proto.callback).includes("takenOver"));

if (actor) {
  log("token", token.name, "| actor", actor.name, actor.type, "| isOwner", actor.isOwner, "| sheet class", actor.sheet?.constructor?.name);
  try {
    await actor.sheet.close();
    await actor.sheet.render({ force: true });
    await new Promise(resolve => setTimeout(resolve, 800));
    const parts = [...(actor.sheet.element?.querySelectorAll("[data-application-part]") ?? [])];
    log("sheet parts:", parts.map(part => `${part.dataset.applicationPart} (${part.innerHTML.trim().length} chars)`));
    ui.notifications.info(`Sheet redrawn: ${parts.length} parts, see the console.`);
  } catch (error) {
    console.error("Scarmark diagnose | the sheet failed to draw", error);
    ui.notifications.error(`The sheet failed to draw: ${error.message}`);
  }
} else {
  ui.notifications.warn("Select your own token first to test its sheet.");
}

// Log every double click on a token from now on.
const original = proto.callback;
window.__smDblOriginal = original;
proto.callback = function (action, event, ...args) {
  const target = this.target;
  const isToken = target instanceof CONFIG.Token.objectClass;
  if (action === "clickLeft2" && isToken) log("double click on", target.name, "| owner:", target.actor?.isOwner, "| type:", target.actor?.type, "| condition:", target.actor?.system?.condition?.value);
  const result = original.call(this, action, event, ...args);
  if (action === "clickLeft2" && isToken) log("  handled:", result, "| sheet open:", target.actor?.sheet?.rendered);
  return result;
};
ui.notifications.info("Double click logging is on. Run the macro again to stop.");
