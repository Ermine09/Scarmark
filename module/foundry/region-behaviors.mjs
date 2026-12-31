/**
 * The region behaviors of the system. "step": a token sets it off, and the actions of the behavior run as that token's actor (helpers/region-triggers.mjs); the behavior itself says when (the move of a token goes into the Region, a token ends up inside, passes through, or its move comes out), for whom and how often. "trap" (since 1.4.0): one behavior of a trap actor (config/traps.mjs); it stores only which behavior of the trap it is, the trap says the rest (helpers/trap-trigger.mjs).
 */
import { SYSTEM_ID } from "../constants.mjs";
import { REGION_BEHAVIOR_STEP, REGION_BEHAVIOR_TRAP, REGION_EVENTS } from "../config/index.mjs";
import { actionsField, regionTriggerFields } from "../data/shared-fields.mjs";
import { handleRegionEvent } from "../helpers/region-triggers.mjs";
import { handleTrapEvent } from "../helpers/trap-trigger.mjs";
import ScarmarkRegionBehaviorSheet from "../sheets/region-behavior-sheet.mjs";

const { RegionBehaviorType } = foundry.data.regionBehaviors;
const fields = foundry.data.fields;

/** Stored data of the "step" behavior: `events` (the region events it listens to), `when` (REGION_WHEN: stepped on, stopped on, passed through or stepped off), `who` (REGION_WHO: everyone or players), `frequency` (REGION_FREQUENCY: always or once), `pause` (pause the game), `spent` (a once behavior has been set off) and `actions` (what it does). */
class ScarmarkStepData extends RegionBehaviorType {
  static defineSchema() {
    return {
      // All the events reach the behavior; its `when` says which one counts (helpers/region-triggers.mjs).
      events: this._createEventsField({ events: REGION_EVENTS, initial: REGION_EVENTS }),
      // When, for whom, how often, and whether setting it off pauses the game.
      ...regionTriggerFields(),
      // Whether a "once" behavior has been set off (the GM can untick it on the sheet).
      spent: new fields.BooleanField({ required: true, initial: false }),
      // What it does, edited with the Actions panel of its sheet (data/shared-fields.mjs actionsField).
      actions: actionsField()
    };
  }

  /** Behaviors saved before "stepped off" and "passed through" listen to two events only: add the third. @override */
  static migrateData(source) {
    if (Array.isArray(source.events)) source.events = [...new Set([...source.events, ...REGION_EVENTS])];
    return super.migrateData ? super.migrateData(source) : source;
  }

  /** @override */
  async _handleRegionEvent(event) {
    await handleRegionEvent(this.behavior, event);
  }
}

/** Stored data of the "trap" behavior: `events` (all of them, as the step behavior: the trap's row says which one counts) and `row` (the id of the behavior of the trap actor whose token the region belongs to; the region's flag FLAGS.trapToken names the token). Made and remade by helpers/trap-actors.mjs, never edited by hand. */
class ScarmarkTrapBehaviorData extends RegionBehaviorType {
  static defineSchema() {
    return {
      events: this._createEventsField({ events: REGION_EVENTS, initial: REGION_EVENTS }),
      row: new fields.StringField({ required: true, initial: "", blank: true })
    };
  }

  /** @override */
  async _handleRegionEvent(event) {
    await handleTrapEvent(this.behavior, event);
  }
}

/** Register the behavior type and its sheet (the init hook, with the other document types). */
export function registerRegionBehaviors() {
  CONFIG.RegionBehavior.dataModels[REGION_BEHAVIOR_STEP] = ScarmarkStepData;
  CONFIG.RegionBehavior.dataModels[REGION_BEHAVIOR_TRAP] = ScarmarkTrapBehaviorData;
  if (CONFIG.RegionBehavior.typeIcons) {
    CONFIG.RegionBehavior.typeIcons[REGION_BEHAVIOR_STEP] = "fa-solid fa-shoe-prints";
    CONFIG.RegionBehavior.typeIcons[REGION_BEHAVIOR_TRAP] = "fa-solid fa-burst";
  }
  foundry.applications.apps.DocumentSheetConfig.registerSheet(foundry.documents.RegionBehavior, SYSTEM_ID, ScarmarkRegionBehaviorSheet, { types: [REGION_BEHAVIOR_STEP], makeDefault: true, label: "SCARMARK.SheetLabels.regionBehavior" });
}
