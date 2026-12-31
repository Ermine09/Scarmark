/** Deleting a field of a document (Foundry 14): { path: new ForcedDeletion() } replaces the old { "-=key": null }. */
import { REMOVE } from "../rules/index.mjs";

/** The deletion mark of Foundry. A new one each time, so no two updates share an object. */
export const forcedDeletion = () => new foundry.data.operators.ForcedDeletion();

/** Update data that deletes the fields at these paths. */
export const unset = (...paths) => Object.fromEntries(paths.map(path => [path, forcedDeletion()]));

/** The update of a pure rule with every REMOVE turned into a deletion of Foundry. */
export const withDeletions = (update) => Object.fromEntries(Object.entries(update).map(([path, value]) => [path, value === REMOVE ? forcedDeletion() : value]));
