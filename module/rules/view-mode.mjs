/** What a view setting means for a sheet (sheets/adaptive-view.mjs). Pure: no Foundry globals. */

/**
 * "all": every part of the sheet takes its small form; "none": none does; "measure": each part does when it no longer fits.
 *
 * @param {string} mode the setting: auto, computer or mobile
 * @returns {"all"|"none"|"measure"}
 */
export const viewKind = (mode) => (mode === "mobile" ? "all" : mode === "computer" ? "none" : "measure");

/**
 * Which stage of a part is on: the first one at which the part fits (the stages run from the full form to the smallest), or the last when none does. `fits(stage)` says whether the part fits with the stages before it on, stage 0 being the full form.
 *
 * @param {number} stages how many small forms the part has
 * @param {(stage: number) => boolean} fits
 * @returns {number} 0 = the full form, 1.. = a small form
 */
export function stageOf(stages, fits) {
  for (let stage = 0; stage < stages; stage++) if (fits(stage)) return stage;
  return stages;
}
