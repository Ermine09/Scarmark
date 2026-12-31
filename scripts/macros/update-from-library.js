/**
 * Scarmark - Update from library (GM macro)
 * ------------------------------------------------------------------------------
 * Makes the copies of library entries identical to their parents again.
 *   - Items on characters (gear and containers) are replaced with their library item: name, icon, data, actions and effects. The copy keeps its quantity, its container and whether it is carried. The library item is the one the item remembers (it was dragged from a compendium), or else the single gear item or container of the item compendiums with the same name ("matched by name"; two matches are only listed). An item whose name differs from its library item is your own variation (a Pet Rock made into a Singing Stone) and is only listed. Weapons, missiles and armor are not replaced (they carry wear).
 *   - Actions copied from the action compendium remember their entry. Their copies on items, actors and region behaviors are overwritten with the entry's action (the copy keeps only its own id and link).
 *   - Effects that are copies of a library effect are overwritten with the library effect: the copies an action made on an item, and the effects on characters that were put there from the library (the Add menu of the Effects tab) or dragged out of an effects compendium. A copy keeps only whether it transfers, its start and the flags the system manages on it; an effect that is running a countdown also keeps its duration and expiry, so a refresh never restarts or lengthens it. Effects an item's action put on a character (they may carry a changed toxicity) are not library copies and are left alone.
 *   - A copy whose entry or library effect is gone, or whose entry no longer has that action, is only listed. Nothing is deleted.
 *   - Copies made before actions remembered their entry have no link. "Link by name" links the ones that match a single entry by name and kind. It changes nothing else about them; run the macro again to see what differs.
 *
 * Searched: world items, actors (their own effects too) and their items (an item is replaced only when it is on a character), unlinked tokens and their items, region behaviors of every scene. Not searched: the contents of compendiums.
 *
 * HOW TO USE (GM):
 *   1. New Script macro -> paste this file -> Execute. The window lists what would change: nothing is written yet.
 *   2. "Update" overwrites the copies. "Link by name" links the old ones. "Close" changes nothing.
 *   3. The same update for one document: the circular-arrows link in the header of its Actions panel or of its Effects tab.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.15-beta";
  if (!game.i18n.has("SCARMARK.Sync.updateRequired")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  if ( game.system.id !== "scarmark" ) return ui.notifications.error(T("SCARMARK.Migration.wrongSystem", { script: T("SCARMARK.Sync.title") }));
  if ( !game.user.isGM ) return ui.notifications.warn(T("SCARMARK.Sync.gmOnly"));
  if ( !game.scarmark?.updateFromLibrary ) return ui.notifications.error(T("SCARMARK.Sync.updateRequired"), { permanent: true });
  await game.scarmark.updateFromLibrary();
})();
