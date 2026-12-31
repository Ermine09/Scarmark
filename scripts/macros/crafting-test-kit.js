/**
 * Scarmark - Crafting test kit (Script macro)
 * --------------------------------------------
 * Gives the selected character (or your own) everything the starter formulas need, so the workbench can be tried at once: the tagged parts and tools from the Parts and Gear compendiums, and the six handicraft formulas of the Formulas compendium (the two everyday ones are known to everybody). Items the character already has by that name are skipped, so running it twice adds nothing.
 *
 * HOW TO USE: select a token (a GM) or use your own character, create a Script macro, paste this in, execute. Then press the hammer among the token tools. The handicraft formulas need Handicraft at 10 to 40 (Beartrap 40).
 */
(async () => {
  // Pasted into a world with an older system the keys below would show raw (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.5.7-beta";
  if (!game.i18n.has("SCARMARK.Workbench.kit.done")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if (!actor) return ui.notifications.warn(game.i18n.localize("SCARMARK.Workbench.kit.noActor"));

  // [pack, English name, units]; the names are the English originals of the library.
  const WANT = [
    ["parts", "Stick", 5], ["parts", "Cord", 5], ["parts", "Cloth scrap", 2], ["parts", "Charcoal", 2], ["parts", "Leather strip", 2],
    ["parts", "Fish hook", 1], ["parts", "Needle", 1], ["parts", "Utility knife", 1], ["gear", "Hammer", 1],
    ["parts", "Arrow shaft", 3], ["parts", "Arrowhead", 3], ["parts", "Fletching", 3], ["parts", "Bolt shaft", 3], ["parts", "Bolt head", 3],
    ["parts", "Iron plate", 2], ["parts", "Spring", 1], ["parts", "Iron fittings", 1], ["parts", "Flint", 2]
  ];
  const FORMULAS = ["Snare", "Deadfall", "Beartrap", "Fishing rod", "Arrow", "Bolt"];

  const original = (entry) => entry.flags?.world?.smCsOriginal?.find(row => row.path === "name")?.text ?? entry.name;
  const find = async (packName, english) => {
    const pack = game.packs.get(`scarmark.${packName}`);
    const index = await pack.getIndex({ fields: ["flags.world.smCsOriginal"] });
    return index.find(entry => original(entry) === english);
  };
  const owned = new Set(actor.items.map(item => item.name));
  const created = [];
  const missing = [];
  const give = async (packName, english, quantity) => {
    const entry = await find(packName, english);
    if (!entry) return void missing.push(english);
    if (owned.has(entry.name)) return;
    const data = (await fromUuid(entry.uuid)).toObject();
    delete data._id;
    if (data.system && "quantity" in data.system) data.system.quantity = quantity;
    created.push(data);
  };
  for (const [packName, english, quantity] of WANT) await give(packName, english, quantity);
  for (const english of FORMULAS) await give("formulas", english, 1);
  if (created.length) await actor.createEmbeddedDocuments("Item", created);
  ui.notifications.info(game.i18n.format("SCARMARK.Workbench.kit.done", { actor: actor.name, count: created.length }) + (missing.length ? " " + game.i18n.format("SCARMARK.Workbench.kit.missing", { names: missing.join(", ") }) : ""));
})();
