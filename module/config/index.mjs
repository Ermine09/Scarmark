/**
 * Authoritative game-rule VALUES: pure data, no Foundry globals. This barrel re-exports every file of module/config/, so rules/, data/, helpers/ and sheets/ import from "config/index.mjs", never from a single file. The Foundry-facing object CONFIG.SCARMARK / game.scarmark.config is assembled from these in module/config.mjs.
 */
export * from "./attributes.mjs";
export * from "./effect-tags.mjs";
export * from "./penalties.mjs";
export * from "./vocab.mjs";
export * from "./wounds.mjs";
export * from "./potions.mjs";
export * from "./treatment.mjs";
export * from "./locations.mjs";
export * from "./combat.mjs";
export * from "./esoterics.mjs";
export * from "./tests.mjs";
export * from "./statuses.mjs";
export * from "./items.mjs";
export * from "./maneuvers.mjs";
export * from "./time.mjs";
export * from "./group.mjs";
export * from "./actors.mjs";
export * from "./carrying.mjs";
export * from "./ui.mjs";
export * from "./actions.mjs";
export * from "./regions.mjs";
export * from "./loot.mjs";
export * from "./piles.mjs";
export * from "./shop.mjs";
export * from "./skills.mjs";
export * from "./traps.mjs";
export * from "./crafting.mjs";
export * from "./giving.mjs";
export * from "./activity-log.mjs";
export * from "./view-mode.mjs";
export * from "./challenges.mjs";
export * from "./forms.mjs";
export * from "./patrols.mjs";
