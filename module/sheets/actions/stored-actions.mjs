/** The list of actions a document stores, shared by the Actions panel and the trap form. */
import { getPath } from "../../rules/index.mjs";

/** A copy to change of the actions stored at `path` (the stored data, not the prepared one). */
export const storedActions = (document, path) => structuredClone(getPath(document._source ?? document, path) ?? []);
