/**
 * Entry point of the system: what runs when Foundry loads it. The work is in module/foundry/ (settings, documents, hooks) and the helpers; this file only calls it in order.
 */
import { registerScarmarkQueries } from "./foundry/queries.mjs";
import { artifactRuneUse, rechargeCapacity } from "./helpers/artifact-use.mjs";
import { SCARMARK } from "./config.mjs";
import { registerActivityLog } from "./foundry/activity-log.mjs";
import { registerSettings } from "./foundry/settings.mjs";
import { alignCoreCalendar } from "./foundry/calendar.mjs";
import { registerDocuments } from "./foundry/documents.mjs";
import { registerActorHooks } from "./foundry/actor-hooks.mjs";
import { registerItemHooks } from "./foundry/item-hooks.mjs";
import { toxicityEffectName } from "./foundry/toxicity-effect.mjs";
import { registerInjuryHooks } from "./foundry/injury-hooks.mjs";
import { registerActionHooks } from "./foundry/action-hooks.mjs";
import { applyToTokens } from "./helpers/group-apply.mjs";
import { listEffectLibrary } from "./helpers/effect-library.mjs";
import { listActionLibrary } from "./helpers/action-library.mjs";
import { registerDropHooks } from "./foundry/drop-hooks.mjs";
import { registerTrapHooks } from "./helpers/trap-actors.mjs";
import { registerEffectForms } from "./foundry/effect-forms.mjs";
import { registerTrapDisarm } from "./helpers/trap-trigger.mjs";
import { registerTableHooks } from "./foundry/table-hooks.mjs";
import { registerRegionConfigHooks } from "./foundry/region-config-hooks.mjs";
import { registerEffectUnique } from "./foundry/effect-unique.mjs";
import { registerEffectNames } from "./foundry/effect-names.mjs";
import { registerTurnMovement } from "./foundry/turn-movement.mjs";
import { registerGroups } from "./helpers/group.mjs";
import { registerGroupUi } from "./helpers/group-ui.mjs";
import { registerCarrying } from "./helpers/carrying.mjs";
import { registerPasteStacks } from "./helpers/paste-stacks.mjs";
import { registerForms } from "./helpers/forms.mjs";
import { registerCarryingOverlay } from "./helpers/carrying-overlay.mjs";
import { registerCarryingUi } from "./helpers/carrying-ui.mjs";
import { registerChallenges } from "./foundry/challenges.mjs";
import { installGameMacros } from "./foundry/game-macros.mjs";
import { registerWorkbench } from "./foundry/workbench.mjs";
import { challengesApi, registerChallengeQueries } from "./helpers/challenges.mjs";
import { registerCombatTracker } from "./helpers/combat/tracker.mjs";
import { registerCombatPanel } from "./sheets/combat-panel.mjs";
import { registerChatHooks } from "./foundry/chat-hooks.mjs";
import { registerEffectExpiry, startEffectExpiry } from "./foundry/effect-expiry.mjs";
import { migrateWoundsWhenActiveGM } from "./foundry/wound-migration.mjs";
import { migrateSkills, migrateSkillsOnce } from "./foundry/skill-migration.mjs";
import { startHistoryEvents } from "./foundry/history-events.mjs";
import { changeActionFromEffect, changeConversionProblem, toxicityEffectData, isToxicityEffect, isToxicityChange } from "./rules/index.mjs";
import { registerScarmarkCombatant, initiateAttack, declareMeleeAttack, initiateRangeAttack, declareRangeAttack, rollStunTest } from "./helpers/combat.mjs";
import { registerScarmarkStatusEffects } from "./helpers/statuses.mjs";
import { skillTest, attributeTest, initiatePsionicTalent } from "./helpers/dice.mjs";
import { defaultArmorLocationItems } from "./helpers/actor-setup.mjs";
import { registerHandlebarsHelpers } from "./helpers/handlebars.mjs";
import { registerCombatHelper } from "./helpers/combat-helper.mjs";
import { registerLooting } from "./helpers/loot-client.mjs";
import { registerShops } from "./helpers/shop.mjs";
import { tagCoins } from "./foundry/coin-tags.mjs";
import { convertMerchants } from "./helpers/shop-convert.mjs";
import { registerManeuvers } from "./helpers/maneuvers.mjs";
import { registerTactics } from "./helpers/tactics.mjs";
import { registerCombatActions } from "./helpers/combat-actions.mjs";
import { registerDialogKeyboard } from "./helpers/dialog-keyboard.mjs";
import { registerTokenLook } from "./helpers/token-look.mjs";
import { registerItemTooltip } from "./helpers/item-tooltip.mjs";
import { updateFromLibrary } from "./helpers/library-sync.mjs";
import { requestDropLight } from "./helpers/light-drop.mjs";
import { registerWornEffects } from "./foundry/worn-effects.mjs";
import { registerTimeHooks, startTimeKeeping } from "./foundry/time-hooks.mjs";
import { registerPatrols, patrolsApi } from "./foundry/patrols.mjs";
import { COMBAT_ROUND_SECONDS } from "./config/index.mjs";

// Init: what has to exist before the world loads - the macro API, settings, document classes, queries, status effects and Handlebars helpers. Hooks on documents and the UI do not belong here (see the block at the end of the file).
Hooks.once("init", () => {
  console.log("Scarmark | Initializing...");
  game.scarmark = { config: SCARMARK, convertMerchants, artifactRuneUse, rechargeCapacity, initiateAttack, declareMeleeAttack, initiateRangeAttack, declareRangeAttack, initiatePsionicTalent, skillTest, attributeTest, stunTest: rollStunTest, defaultArmorLocationItems, updateFromLibrary, migrateSkills, applyToTokens, listEffectLibrary, listActionLibrary, changeActionFromEffect, changeConversionProblem, dropLight: requestDropLight, challenges: challengesApi, patrols: patrolsApi, toxicity: { effectData: toxicityEffectData, effectName: toxicityEffectName, isEffect: isToxicityEffect, isChange: isToxicityChange } };
  CONFIG.SCARMARK = SCARMARK;

  registerSettings();
  alignCoreCalendar();
  CONFIG.time.roundTime = COMBAT_ROUND_SECONDS;
  registerDocuments();
  registerWornEffects();
  registerScarmarkCombatant();
  registerScarmarkQueries();
  registerChallengeQueries();
  registerScarmarkStatusEffects();
  registerHandlebarsHelpers();
});

/** Run the steps of the ready hook one after the other: a step that fails is logged and reported, and the steps after it still run (the effect expiry, the tooltips, ...). */
async function runReadySteps(steps) {
  for (const step of steps) {
    try {
      await step();
    } catch (err) {
      console.error(`Scarmark | starting ${step.name} failed`, err);
      ui.notifications?.error(game.i18n.format("SCARMARK.StartFailed", { step: step.name }));
    }
  }
}

// Ready: what needs the game data (compendiums, users, the canvas) - the one-time migrations, the timers and the features that read the world. Each step runs on its own, so a failing one does not stop the rest.
Hooks.once("ready", async () => {
  console.log("Scarmark | Ready.");
  await runReadySteps([installGameMacros, registerCombatHelper, registerLooting, registerShops, tagCoins, registerTrapDisarm, registerManeuvers, registerCombatActions, registerTactics, registerDialogKeyboard, registerItemTooltip, migrateSkillsOnce, startEffectExpiry, startHistoryEvents, startTimeKeeping, migrateWoundsWhenActiveGM]);
});

// Module load (before init): the hooks of documents, items, actors, the chat and the canvas. A hook only registers here; what it needs from the world it reads when it runs.
registerEffectExpiry();
registerTimeHooks();
registerActorHooks();
registerItemHooks();
registerInjuryHooks();
registerActionHooks();
registerDropHooks();
registerActivityLog();
registerTrapHooks();
registerTokenLook();
registerEffectForms();
registerTableHooks();
registerRegionConfigHooks();
registerEffectUnique();
registerEffectNames();
registerTurnMovement();
registerGroups();
registerGroupUi();
registerCarrying();
registerPasteStacks();
registerForms();
registerCarryingOverlay();
registerCarryingUi();
registerChatHooks();
registerCombatTracker();
registerCombatPanel();
registerChallenges();
registerWorkbench();
registerPatrols();
