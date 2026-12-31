/** Hooks on chat messages and combat: the buttons on the combat and maneuver cards, the initiative and fatigue of each round, and the turn a status or an effect costs. */
import { wireCombatCard, applyCombatRoundFatigue } from "../helpers/combat.mjs";
import { rollRoundInitiative, placeNewcomer, muteInitiativeCard, skipOutTurn } from "../helpers/combat/initiative.mjs";
import { announceLostTurn } from "../helpers/combat/round.mjs";
import { noteBleedingStart } from "../helpers/bleeding.mjs";
import { wireManeuverCard } from "../helpers/maneuvers.mjs";

/** Register the chat and combat hooks (called when the module loads). */
export function registerChatHooks() {
  // Wire up the interactive buttons on Scarmark combat and maneuver chat cards.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    wireCombatCard(message, html);
    wireManeuverCard(message, html);
  });

  Hooks.on("createItem", (item) => noteBleedingStart(item));
  Hooks.on("updateItem", noteBleedingStart);
  Hooks.on("createCombatant", placeNewcomer);
  Hooks.on("preCreateChatMessage", muteInitiativeCard);

  // The initiative of the round, then its card with the fatigue and bleeding, then the turn a status or an effect costs is said. One handler: several would post in whatever order they finish.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    const order = await rollRoundInitiative(combat, changed).catch(error => { console.error("Scarmark | the initiative of the round failed", error); return []; });
    await applyCombatRoundFatigue(combat, changed, order).catch(error => console.error("Scarmark | the fatigue of the round failed", error));
    if (await skipOutTurn(combat, changed, options)) return;
    await announceLostTurn(combat, changed);
  });
}
