/**
 * Script macro (GM): exports the characters of the players to one JSON file (with their items and effects), as a backup or to move them to another world.
 * It asks which: all characters a player owns, or only the ones that have a token on the scene you are looking at.
 * The file is downloaded by the browser: { system, systemVersion, world, exportedAt, actors: [...] }, each actor as Foundry stores it (actor.toObject()).
 * To bring them back, in another world run as a script macro:
 *   const data = JSON.parse(await foundry.utils.readTextFromFile(file));   // file: a File picked from an <input type="file">
 *   await Actor.createDocuments(data.actors, { keepId: true });
 * (keepId keeps the ids, so links between a character and its items stay; leave it out when the ids already exist in that world.)
 */
if (!game.user.isGM) return ui.notifications.warn("Only the GM can export the characters.");

const players = (actor) => actor.type === "character" && actor.hasPlayerOwner;

const mode = await foundry.applications.api.DialogV2.wait({
  window: { title: "Export player characters" },
  content: "<p>Which characters should be exported?</p>",
  buttons: [
    { action: "all", label: "All a player owns", default: true },
    { action: "scene", label: "Tokens on this scene" }
  ],
  rejectClose: false
});
if (!mode) return;

let actors;
if (mode === "scene") {
  if (!canvas.scene) return ui.notifications.warn("There is no scene to look at.");
  // baseActor: the character in the Actors directory, also when the token is not linked to it. One per character, however many tokens it has.
  const found = new Map();
  for (const token of canvas.scene.tokens) {
    const actor = token.baseActor;
    if (actor && players(actor)) found.set(actor.id, actor);
  }
  actors = [...found.values()];
} else {
  actors = game.actors.filter(players);
}

if (!actors.length) return ui.notifications.warn("No player characters found.");

actors.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
const data = {
  system: game.system.id,
  systemVersion: game.system.version,
  world: game.world.id,
  exportedAt: new Date().toISOString(),
  actors: actors.map(actor => actor.toObject())
};
const stamp = new Date().toISOString().slice(0, 10);
const filename = `${game.world.id}-characters-${stamp}.json`;
foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", filename);
ui.notifications.info(`Exported ${actors.length} characters to ${filename}: ${actors.map(actor => actor.name).join(", ")}`);
