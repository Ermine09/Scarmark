/** The mark a pure rule puts on a field it wants gone from a document: { "flags.scarmark.key": REMOVE }. Rules may not touch Foundry, so the code that writes the update turns every REMOVE into Foundry's own deletion (helpers/forced-deletion.mjs withDeletions). */
export const REMOVE = Object.freeze({ remove: true });
