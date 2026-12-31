/**
 * Remove Container Notes: clears the note of every item whose note reads just "Kontejner".
 *
 * Covers: Item compendia, Actor compendia (the items embedded in the actors in them), world Items, world Actors, and the actors of unlinked tokens on all scenes.
 *
 * A note counts when, with its HTML tags and surrounding spaces taken away, it is the word "Kontejner" and nothing else (capital letters do not matter). A note that says more than that ("Kontejner na vodu") is left alone.
 *
 * It first reports what it will change (console F12) and asks before it writes. Compendia are unlocked for the write and locked again afterwards. Safe to run repeatedly.
 * HOW TO USE: as GM, create a Script macro, paste this, Execute.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.2.0-beta";
  if (!game.i18n.has("SCARMARK.RemoveNote.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  if (!game.user.isGM) return ui.notifications.warn(T("SCARMARK.RemoveNote.gmOnly"));

  /** Whether a note reads just "Kontejner": tags, non-breaking spaces and surrounding spaces do not count. */
  const isContainerNote = (note) => typeof note === "string" && note.replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " ").trim().toLowerCase() === "kontejner";

  const wanted = (item) => (isContainerNote(item.system?.notes) ? { _id: item.id, "system.notes": "" } : null);

  // 1) Collect the jobs: { label, updates, apply, pack } and a report.
  const jobs = [];
  const report = [];
  const inspect = (label, items, apply, pack = null) => {
    const updates = [];
    for (const item of items) {
      const update = wanted(item);
      if (!update) continue;
      updates.push(update);
      report.push(`${label}: ${item.name}`);
    }
    if (updates.length) jobs.push({ label, updates, apply, pack });
  };

  inspect("World items", game.items.contents, (u) => Item.updateDocuments(u));
  const actors = new Map();
  for (const actor of game.actors) actors.set(actor.uuid, actor);
  for (const scene of game.scenes) for (const token of scene.tokens) if (token.actor && !token.actorLink) actors.set(token.actor.uuid, token.actor);
  for (const actor of actors.values()) inspect(actor.token ? `${actor.name} (token)` : actor.name, actor.items.contents, (u) => actor.updateEmbeddedDocuments("Item", u));

  for (const pack of game.packs) {
    if (!["Item", "Actor"].includes(pack.documentName)) continue;
    const docs = await pack.getDocuments();
    if (pack.documentName === "Item") {
      inspect(`Compendium ${pack.metadata.label}`, docs, (u) => Item.updateDocuments(u, { pack: pack.collection }), pack);
    } else {
      for (const actor of docs) inspect(`Compendium ${pack.metadata.label}: ${actor.name}`, actor.items.contents, (u) => actor.updateEmbeddedDocuments("Item", u), pack);
    }
  }

  console.log(`Remove Container Notes: ${report.length} notes to clear.\n` + report.join("\n"));
  if (!report.length) return ui.notifications.info(T("SCARMARK.RemoveNote.nothingToChange"));

  const go = await foundry.applications.api.DialogV2.confirm({
    window: { title: T("SCARMARK.RemoveNote.dialogTitle") },
    content: `<p>${T("SCARMARK.RemoveNote.dialogContent", { count: report.length, places: jobs.length })}</p><p>${T("SCARMARK.Migration.applyQuestion")}</p>`,
    yes: { label: T("SCARMARK.Migration.apply") }, no: { label: T("SCARMARK.Macro.cancel") }
  });
  if (!go) return;

  // 2) Apply. Compendia are unlocked for the write and locked again afterwards.
  const locked = new Set();
  const unlock = async (pack) => { if (pack && pack.locked && !locked.has(pack)) { locked.add(pack); await pack.configure({ locked: false }); } };
  let done = 0, failed = 0;
  for (const job of jobs) {
    try { await unlock(job.pack); await job.apply(job.updates); done += job.updates.length; }
    catch (err) { failed += job.updates.length; console.error("Remove Container Notes failed for", job.label, err); }
  }
  for (const pack of locked) await pack.configure({ locked: true });
  ui.notifications[failed ? "warn" : "info"](failed ? T("SCARMARK.RemoveNote.doneWithFailures", { done, failed }) : T("SCARMARK.RemoveNote.doneSuccess", { done }));
})();
