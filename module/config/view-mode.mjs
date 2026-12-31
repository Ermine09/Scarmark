/** The view of a sheet (sheets/adaptive-view.mjs, css/base/mobile.css). Pure data. */

/** The choices of the client setting: each part of the sheet changes by itself when it stops fitting ("auto"), the sheet is always as on a computer, or always as on a phone. */
export const VIEW_MODES = ["auto", "computer", "mobile"];

/** How narrow a column may get before the sheet changes: the name of a skill is "disappearing" under this width (px), and the block of the name and species of the header needs at least this width (px) beside the stats. */
export const FIT_LIMITS = { skillName: 120, headerMain: 300, notes: 70 };
