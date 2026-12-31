/**
 * Sync Armor Durability: finds every armor piece in the game and makes Durability and Original durability consistent.
 * Covers world Items, the Items of world Actors and of the Actors of unlinked tokens on all scenes (compendia are the templates and are not touched).
 *
 * For each piece (Natural armor, -1, is skipped):
 *  1. Original durability: kept when set; else taken from the compendium item the piece was copied from; else from its current Durability (a unique item such as Wyvern Gloves 4/0 becomes 4/4); a destroyed piece (0) with neither is listed and left alone.
 *  2. Durability: never above the Original. With "Repair to full" ticked it is set to the Original (full) on every piece, and what single locations have lost (wear, since 1.2.3) is given back.
 *
 * It lists what it will change and asks before it writes. Safe to run repeatedly.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.15-beta";
  if (!game.i18n.has("SCARMARK.SyncDurability.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  if (!game.user.isGM) return ui.notifications.warn(T("SCARMARK.SyncDurability.gmOnly"));

  const repair = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("SCARMARK.SyncDurability.title") },
    content: `<p>${T("SCARMARK.SyncDurability.dialogContent")}</p>
      <label style="display:flex;gap:.5em;align-items:center"><input type="checkbox" name="repair" checked /> ${T("SCARMARK.SyncDurability.repairCheckbox")}</label>`,
    ok: { label: T("SCARMARK.SyncDurability.checkLabel"), callback: (event, button) => button.form.elements.repair.checked }
  });
  if (repair === null || repair === undefined) return;

  const sourceCache = new Map();
  async function sourceDurability(item) {
    const uuid = [item._stats?.compendiumSource, item.flags?.core?.sourceId].find(u => typeof u === "string" && u.startsWith("Compendium."));
    if (!uuid) return null;
    if (!sourceCache.has(uuid)) {
      let value = null;
      try {
        const source = await fromUuid(uuid);
        const q = Number(source?.type === "armor" ? (source.system.originalQuality > 0 ? source.system.originalQuality : source.system.quality) : NaN);
        value = q > 0 ? q : null;
      } catch (err) { console.warn("Sync Armor Durability: cannot read", uuid, err); }
      sourceCache.set(uuid, value);
    }
    return sourceCache.get(uuid);
  }

  const actors = new Map();
  for (const actor of game.actors) actors.set(actor.uuid, actor);
  for (const scene of game.scenes) for (const token of scene.tokens) if (token.actor && !token.actorLink) actors.set(token.actor.uuid, token.actor);

  const jobs = [];
  const report = [];
  const skipped = [];
  let checked = 0;

  async function inspect(owner, where, items) {
    const updates = [];
    for (const item of items) {
      if (item.type !== "armor") continue;
      checked++;
      const quality = item.system.quality;
      if (quality === -1) continue;
      let original = item.system.originalQuality;
      if (!(original > 0)) original = (await sourceDurability(item)) ?? (quality > 0 ? quality : 0);
      if (!(original > 0)) { skipped.push(`${where}: ${item.name} (Durability ${quality}, no Original durability and no source)`); continue; }
      const target = repair ? original : Math.min(quality, original);
      const coverage = item._source.system.coverage ?? [];
      const worn = repair && coverage.some(entry => entry.wear > 0);
      if (target === quality && original === item.system.originalQuality && !worn) continue;
      updates.push({ _id: item.id, "system.originalQuality": original, "system.quality": target, ...(worn && { "system.coverage": coverage.map(entry => ({ ...entry, wear: 0 })) }) });
      report.push(`${where}: ${item.name} ${quality}/${item.system.originalQuality} -> ${target}/${original}`);
    }
    if (updates.length) jobs.push({ owner, updates });
  }

  await inspect(null, "World items", game.items.contents);
  for (const actor of actors.values()) await inspect(actor, actor.token ? `${actor.name} (token)` : actor.name, actor.items.contents);

  console.log(`Sync Armor Durability: ${checked} armor pieces found.\n` + report.join("\n") + (skipped.length ? "\nLeft alone:\n" + skipped.join("\n") : ""));
  if (!report.length) return ui.notifications.info(skipped.length ? T("SCARMARK.SyncDurability.nothingToChangeWithSkipped", { checked, skipped: skipped.length }) : T("SCARMARK.SyncDurability.nothingToChange", { checked }));

  const apply = await foundry.applications.api.DialogV2.confirm({
    window: { title: T("SCARMARK.SyncDurability.confirmTitle") },
    content: `<p>${skipped.length ? T("SCARMARK.SyncDurability.confirmContentWithSkipped", { checked, count: report.length, skipped: skipped.length }) : T("SCARMARK.SyncDurability.confirmContent", { checked, count: report.length })}</p><p>${T("SCARMARK.Migration.applyQuestion")}</p>`,
    yes: { label: T("SCARMARK.Migration.apply") }, no: { label: T("SCARMARK.Macro.cancel") }
  });
  if (!apply) return;

  for (const job of jobs) {
    if (job.owner) await job.owner.updateEmbeddedDocuments("Item", job.updates);
    else await Item.updateDocuments(job.updates);
  }
  ui.notifications.info(T("SCARMARK.SyncDurability.done", { count: report.length }));
})();
