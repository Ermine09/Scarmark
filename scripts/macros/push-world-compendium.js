/**
 * Scarmark - Push a world compendium into its matching system one (maintenance macro)
 * ------------------------------------------------------------------------------
 * A world compendium of the same name as a system one (actions, effects, armor-alterations, weapon-alterations, tables, skills, ...) adds to it at runtime (helpers/packs.mjs): the system shows both together, but the world one only exists in THIS world. This macro copies what is in the world compendium into the SYSTEM compendium (the one in the repository, under packs/), so it ships with the system for every world and every other GM who gets the system from you.
 *
 * It only copies what is NOT already in the system compendium under the SAME name: run it again after adding more to the world one and it only pushes the new entries, never a duplicate. It never removes or changes anything already in the system compendium, and it never touches the world compendium.
 *
 * HOW TO USE (GM): paste this into a Script macro and run it. Pick a world compendium from the list (only those with a matching system compendium are offered); it unlocks the system compendium if needed (and locks it again when it was locked before), copies every entry whose name is not already there, and reports what was copied and what was left alone.
 *
 * Note: this only writes the pack's data files on YOUR machine (docs/AGENTS.md, "Packs": close the world so Foundry writes packs/<name>/*.ldb, then commit them). Copying the system folder to another computer (or to Foundry's FTP) after that brings the new entries with it; the world compendium itself does not need to travel.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that is not a lang key, because it is what says the lang file is too old.
  const NEEDS = "1.2.0-beta";
  if (!game.i18n.has("SCARMARK.PushCompendium.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);
  const T = (key, data) => (data ? game.i18n.format(`SCARMARK.PushCompendium.${key}`, data) : game.i18n.localize(`SCARMARK.PushCompendium.${key}`));
  if ( !game.user.isGM ) return ui.notifications.warn(T("gmOnly"));

  const unlocked = async (pack) => { if ( pack.locked ) await pack.configure({ locked: false }); return pack; };

  const pairs = [...game.packs]
    .filter(pack => pack.metadata.packageType === "world")
    .map(worldPack => ({ worldPack, systemPack: game.packs.get(`${game.system.id}.${worldPack.metadata.name}`) }))
    .filter(pair => pair.systemPack);
  if ( !pairs.length ) return ui.notifications.warn(T("noPairs"));

  const choice = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("dialogTitle") },
    content: `<div class="form-group"><label>${foundry.utils.escapeHTML(T("which"))}</label><select name="pick">${pairs.map(({ worldPack }) => `<option value="${foundry.utils.escapeHTML(worldPack.metadata.name)}">${foundry.utils.escapeHTML(worldPack.title)}</option>`).join("")}</select></div>`,
    ok: { label: T("push"), callback: (event, button) => button.form.elements.namedItem("pick").value },
    rejectClose: false
  });
  if ( !choice ) return;

  const { worldPack, systemPack } = pairs.find(pair => pair.worldPack.metadata.name === choice);
  const wasLocked = systemPack.locked;
  await unlocked(systemPack);
  try {
    const already = new Set((await systemPack.getDocuments()).map(doc => doc.name));
    const incoming = await worldPack.getDocuments();
    const copied = [];
    const skipped = [];
    for ( const document of incoming ) {
      if ( already.has(document.name) ) { skipped.push(document.name); continue; }
      await systemPack.importDocument(document);
      copied.push(document.name);
    }
    const list = (title, names) => (names.length ? `<p><b>${title}</b></p><ul>${names.map(name => `<li>${foundry.utils.escapeHTML(name)}</li>`).join("")}</ul>` : "");
    await ChatMessage.create({
      whisper: [game.user.id],
      speaker: { alias: T("title") },
      content: `<p><b>${foundry.utils.escapeHTML(worldPack.title)} -> ${foundry.utils.escapeHTML(systemPack.title)}</b>: ${foundry.utils.escapeHTML(T("summary", { copied: copied.length, skipped: skipped.length }))}</p>${list(T("copiedList"), copied)}${list(T("skippedList"), skipped)}`
    });
    ui.notifications.info(T("done", { copied: copied.length, skipped: skipped.length }));
  } finally {
    if ( wasLocked ) await systemPack.configure({ locked: true });
  }
})();
