/**
 * Scarmark — Passive Awareness
 * ------------------------------------------------------------------
 * Passive Awareness: does the character notice something without looking for
 * it (an ambush, a pickpocket, a smell of smoke)? Weaker than an active search.
 * Test: 1d100 vs effective Perception × 3 + modifier (capped at 95).
 * Effective Perception already includes fatigue and effects (a helmet −1 PER,
 * coffee +2, drunkenness −3 ...). Replaces the AWARENESS - PASSIVE skill
 * (Scarmark 1.0.36).
 *
 * The result is whispered to the GMs by default (the player should not learn
 * that there was something to notice); untick "Secret" to post it openly.
 *
 * HOW TO USE: select one or more tokens (or have a character assigned to your
 * user), paste this into a Script macro and Execute. With several tokens
 * selected, each rolls once with the same modifier.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.PassiveAwareness.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const MULTIPLIER = 3;
  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const TITLE = T("SCARMARK.PassiveAwareness.title");

  const controlled = canvas.tokens?.controlled ?? [];
  const pairs = controlled.length
    ? controlled.filter(t => t.actor).map(t => ({ token: t, actor: t.actor }))
    : (game.user.character ? [{ token: null, actor: game.user.character }] : []);
  if ( !pairs.length ) return ui.notifications.warn(T("SCARMARK.PassiveAwareness.needToken"));

  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: TITLE },
    content: `
      <p style="margin:.25rem 0 .5rem">${T("SCARMARK.PassiveAwareness.prompt", { names: pairs.map(p => Handlebars.escapeExpression(p.actor.name)).join(", "), multiplier: MULTIPLIER })}</p>
      <div class="form-group">
        <label>${T("SCARMARK.TestModifier")}</label>
        <input type="number" name="modifier" value="0" step="5" autofocus />
      </div>
      <div class="form-group">
        <label>${T("SCARMARK.Macro.secret")}</label>
        <input type="checkbox" name="secret" checked />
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

  const gms = game.users.filter(u => u.isGM).map(u => u.id);

  for ( const { token, actor } of pairs ) {
    const per = actor.system.attributes?.per?.effective;
    if ( per === undefined ) {
      ui.notifications.warn(T("SCARMARK.PassiveAwareness.noPerception", { name: actor.name }));
      continue;
    }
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
    content += `<div class="card-line">${T(`SCARMARK.PassiveAwareness.result.${level}`)}</div>`;
    content += `</div></div>`;

    const data = { speaker: ChatMessage.getSpeaker({ token: token?.document, actor }), content, rolls: [roll] };
    if ( res.secret ) data.whisper = gms;
    await ChatMessage.create(data);
  }
})();
