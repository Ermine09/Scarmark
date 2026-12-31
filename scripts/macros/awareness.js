/**
 * Scarmark — Awareness
 * ------------------------------------------------------------------
 * Active Awareness: the character looks, listens and searches on purpose.
 * Test: 1d100 vs effective Perception × 5 + modifier (capped at 95).
 * Effective Perception already includes fatigue and effects (a helmet −1 PER,
 * coffee +2, drunkenness −3 ...). Replaces the AWARENESS skill (Scarmark 1.0.36).
 *
 *   Critical Success — You notice everything there is to notice, and more.
 *   Success          — You notice it.
 *   Failure          — You notice nothing.
 *   Critical Failure — You notice nothing, or get it wrong.
 *
 * HOW TO USE: select exactly one token (or have a character assigned to your
 * user), paste this into a Script macro and Execute. The GM may tick "Secret"
 * to whisper the result to the GMs only.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.Awareness.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const MULTIPLIER = 5;
  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const TITLE = T("SCARMARK.Awareness.title");

  const controlled = canvas.tokens?.controlled ?? [];
  const token = controlled.length === 1 ? controlled[0] : null;
  const actor = token?.actor ?? game.user.character;
  if ( !actor ) return ui.notifications.warn(T("SCARMARK.Awareness.needToken"));
  const per = actor.system.attributes?.per?.effective;
  if ( per === undefined ) return ui.notifications.warn(T("SCARMARK.Awareness.noPerception", { name: actor.name }));

  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: TITLE },
    content: `
      <p style="margin:.25rem 0 .5rem">${T("SCARMARK.Awareness.prompt", { name: Handlebars.escapeExpression(actor.name), per, multiplier: MULTIPLIER })}</p>
      <div class="form-group">
        <label>${T("SCARMARK.TestModifier")}</label>
        <input type="number" name="modifier" value="0" step="5" autofocus />
      </div>
      <div class="form-group">
        <label>${T("SCARMARK.Macro.secret")}</label>
        <input type="checkbox" name="secret" />
      </div>`,
    ok: {
      label: T("SCARMARK.Roll"),
      callback: (event, button) => ({
        modifier: Number(button.form.elements.modifier.value) || 0,
        secret: button.form.elements.secret.checked
      })
    },
    rejectClose: false
  });
  if ( !res ) return;

  const target = Math.min(95, Math.max(0, per * MULTIPLIER + res.modifier));
  const roll = await new Roll("1d100").evaluate();
  const d = roll.total;
  const crit = (d % 5) === 0;
  const level = d <= target ? (crit ? "cs" : "ms") : (crit ? "cf" : "mf");
  const modLine = res.modifier ? ` (${per} × ${MULTIPLIER} ${res.modifier > 0 ? "+" : "−"} ${Math.abs(res.modifier)})` : "";
  let content = `<div class="scarmark-card test-card"><div class="test-block">`;
  content += `<div class="card-title">${TITLE} — ${Handlebars.escapeExpression(actor.name)}</div>`;
  content += `<div class="card-line">${T("SCARMARK.Target")}: ${target}${modLine}</div>`;
  content += `<div class="card-line">${T("SCARMARK.Roll")}: ${d}</div>`;
  content += `<hr class="card-sep">`;
  content += `<div class="test-outcome outcome-${level}">${T(`SCARMARK.CombatAuto.level.${level}`)}</div>`;
  content += `<div class="card-line">${T(`SCARMARK.Awareness.result.${level}`)}</div>`;
  content += `</div></div>`;

  const data = { speaker: ChatMessage.getSpeaker({ token: token?.document, actor }), content, rolls: [roll] };
  if ( res.secret ) data.whisper = game.users.filter(u => u.isGM).map(u => u.id);
  await ChatMessage.create(data);
})();
