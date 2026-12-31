/** Deleting embedded documents that something else may be deleting at the same moment. */

/**
 * Delete embedded documents of a document by id, leaving out the ones that are already gone. Foundry throws when an id is not in the collection, and two workflows that both clean up the same effect (a change of form moving the effects of a sheet, the sync of the effects of carried items, the sweep of the expired ones, a second client) meet exactly there: the one that comes second asked for something that is already true. When the delete fails but every id is gone by then, that is what was asked for and nothing is thrown; any other failure is.
 *
 * @param {Document} holder the document the embedded ones are in (an actor, an item)
 * @param {string} type the embedded document name ("ActiveEffect", "Item")
 * @param {string[]} ids
 * @param {object} [options] the options of the delete
 * @returns {Promise<void>}
 */
export async function deleteEmbeddedIfThere(holder, type, ids, options = {}) {
  const collection = () => (type === "Item" ? holder.items : holder.effects);
  const there = () => ids.filter(id => collection().has(id));
  if (!there().length) return;
  try {
    await holder.deleteEmbeddedDocuments(type, there(), options);
  } catch (error) {
    if (there().length) throw error;
  }
}
