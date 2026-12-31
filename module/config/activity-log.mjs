/** The activity log in the browser console (foundry/activity-log.mjs). Pure data. */

/** The prefix of every line, so the console can be filtered by it. */
export const ACTIVITY_PREFIX = "Scarmark |";

/** The longest a value, a chat text and a list of changes may be before they are cut. */
export const ACTIVITY_LIMITS = { value: 80, text: 240, changes: 14 };

/** Changed keys that are bookkeeping of Foundry, not something that happened (prefixes of the flat key). */
export const ACTIVITY_SKIPPED_KEYS = ["_stats", "sort", "_id"];
